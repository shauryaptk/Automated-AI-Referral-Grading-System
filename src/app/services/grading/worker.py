import asyncio
import json
import csv
from pathlib import Path
from typing import Any, Dict
from datetime import datetime
from app.common.bus import Bus, settings
from app.common.schemas import ExtractedPayload, GradedPayload, MissingFieldsPayload
from app.common.base_worker import BaseWorker
from app.rulesets.prompt_enhancer import get_enhanced_prompt
from app.prompts.manager import load_prompt_template
from app.logger.db import SupabaseDB
from app.common.llm_service import get_llm_service, LLMProvider

tag = "[Grading]"


def _flatten(d: Dict[str, Any], parent: str = "", sep: str = "_") -> Dict[str, Any]:
    out: Dict[str, Any] = {}
    for k, v in (d or {}).items():
        key = f"{parent}{sep}{k}" if parent else k
        if isinstance(v, dict):
            out.update(_flatten(v, key, sep))
        else:
            out[key] = v
    return out


class CsvSink:
    def __init__(self, path: str):
        self.path = Path(path)
        self.path.parent.mkdir(parents=True, exist_ok=True)
        self.path.touch(exist_ok=True)
        self.path.resolve()
        print(f"{tag} CSV output path: {self.path}", flush=True)

    def _read_header(self) -> list[str] | None:
        if not self.path.exists() or self.path.stat().st_size == 0:
            return None
        with self.path.open("r", encoding="utf-8", newline="") as f:
            reader = csv.reader(f)
            return next(reader, None)

    def write(self, record: Dict[str, Any]) -> None:
        flat = _flatten(record)
        existing_header = self._read_header()

        if existing_header is None:
            fieldnames = sorted(flat.keys())
            with self.path.open("w", encoding="utf-8", newline="") as f:
                writer = csv.DictWriter(f, fieldnames=fieldnames)
                writer.writeheader()
                writer.writerow({k: flat.get(k, "") for k in fieldnames})
            print(f"{tag} Created CSV and wrote first row: {self.path}", flush=True)
            return

        # Use existing header; ignore unknown keys to keep schema stable
        row = {k: flat.get(k, "") for k in existing_header}
        with self.path.open("a", encoding="utf-8", newline="") as f:
            writer = csv.DictWriter(f, fieldnames=existing_header)
            writer.writerow(row)


sink = CsvSink(settings.output_dir)

db = SupabaseDB()


async def handle_referral(worker: BaseWorker, data: ExtractedPayload):
    print(f"{tag} Got referral: {data.ref_id}", flush=True)
    try:
        await worker.bus.publish(
            settings.q_events,
            {"ref_id": data.ref_id, "step": "grading_started", "service": "grading"},
        )
    except Exception:
        pass

    db.enter_service(tag, data.ref_id)

    print(f"{tag} Got referral: {data.ref_id}", flush=True)

    try:
        # Get ruleset ID from payload
        ruleset_id = data.ruleset_id

        if ruleset_id:
            print(f"{tag} Using enhanced prompt with ruleset: {ruleset_id}", flush=True)
        else:
            print(f"{tag} Using standard LLM processing (no ruleset)", flush=True)

        # Run LLM processing with optional ruleset enhancement
        llm_output = await process_with_enhanced_llm(data, ruleset_id or "")

        print(f"{tag} LLM processing complete for {data.ref_id}:", flush=True)
        print(llm_output, flush=True)

        # Write to CSV for backward compatibility
        sink.write({"ref_id": data.ref_id, "graded_content": llm_output})
        print(
            f"{tag} Appended grading result to CSV: {settings.output_dir}", flush=True
        )

        # Get model name from LLM service
        llm_service = await get_llm_service()
        provider_str = settings.grading_llm_provider.lower()
        provider = LLMProvider.CLOUD if provider_str == "cloud" else LLMProvider.LOCAL
        model_name = await llm_service.get_model_name(provider) or "unknown"

        # Record in database
        db.record_grading(
            data.ref_id,
            model_name,
            ruleset_id or "",
            llm_output,
        )

        # Parse LLM response and create graded payload
        graded_payload = parse_llm_response(data.ref_id, llm_output)

        # Store referral version in database with detailed audit information
        try:
            # Build detailed change message with LLM, ruleset, and output info
            llm_provider = settings.grading_llm_provider.upper()
            prompt_template = (
                "enhanced_evaluation_v1.0" if ruleset_id else "standard_evaluation_v1.0"
            )

            # Base message with LLM and prompt info
            change_message = f"Referral graded using [{llm_provider} LLM] with model [{model_name}] using prompt version [{prompt_template}]"

            # Add ruleset information if used
            if ruleset_id:
                change_message += f" with [{ruleset_id}] ruleset"

            # Add grading results summary
            change_message += (
                f". Result: Eligibility [{graded_payload.eligibility_grade}], "
                f"Priority [{graded_payload.priority_grade or 'N/A'}]"
            )

            if graded_payload.total_score:
                change_message += f", Score [{graded_payload.total_score}]"

            # Store the version with full LLM output in reasoning field
            db.record_referral_version(
                request_id=data.ref_id,
                priority=graded_payload.priority_grade,
                eligibility=graded_payload.eligibility_grade,
                reasoning=graded_payload.reasoning or llm_output[:1000],
                change_message=change_message,
                is_active=True,
            )
            print(f"{tag} Logged grading completion for {data.ref_id}", flush=True)
        except Exception as e:
            print(
                f"{tag} Error logging grading version for {data.ref_id}: {e}",
                flush=True,
            )

        # Route based on eligibility decision
        if (
            graded_payload.eligibility_grade == "Decline"
            and graded_payload.missing_information
            and graded_payload.missing_information.strip()
        ):
            # Create missing fields report for declined referrals with missing info
            await send_missing_fields_report(worker, data, graded_payload)
        else:
            # Send to next stage for accepted or manual review cases
            print(
                f"{tag} Sending graded referral {data.ref_id} to {settings.q_structured}",
                flush=True,
            )
            await worker.bus.publish(settings.q_structured, graded_payload.model_dump())

        # Publish events
        try:
            await worker.bus.publish(
                settings.q_events,
                {
                    "ref_id": data.ref_id,
                    "step": "grading_completed",
                    "service": "grading",
                    "llm_output": llm_output,
                },
            )
        except Exception:
            pass

        try:
            await worker.bus.publish(
                settings.q_events,
                {"ref_id": data.ref_id, "step": "to_reporting", "service": "grading"},
            )
        except Exception:
            pass

    except Exception as e:
        print(f"{tag} Error during processing {data.ref_id}: {e}", flush=True)
        # Send to manual review on error
        error_payload = GradedPayload(
            ref_id=data.ref_id,
            llm_response=f"Error: {str(e)}",
            eligibility_grade="Manual Review",
            reasoning="Error occurred during LLM processing",
        )
        print(f"{tag} Sending referral to {settings.q_structured}", flush=True)

        # Get model name from LLM service (even in error case)
        try:
            llm_service = await get_llm_service()
            provider_str = settings.grading_llm_provider.lower()
            provider = (
                LLMProvider.CLOUD if provider_str == "cloud" else LLMProvider.LOCAL
            )
            model_name = await llm_service.get_model_name(provider) or "unknown"
        except:
            model_name = "unknown"

        db.record_grading(
            data.ref_id,
            model_name,
            ruleset_id or "",
            f"Error: {str(e)}",
        )

        # Store referral version for error case with detailed error information
        try:
            llm_provider = settings.grading_llm_provider.upper()
            error_message = str(e)[:200]  # Truncate long error messages

            change_message = (
                f"Referral grading FAILED using [{llm_provider} LLM] with model [{model_name}]. "
                f"Error: {error_message}. Flagged for manual review."
            )

            db.record_referral_version(
                request_id=data.ref_id,
                priority=None,
                eligibility="Manual Review",
                reasoning=f"Error occurred during LLM processing: {str(e)}",
                change_message=change_message,
                is_active=True,
            )
            print(f"{tag} Logged grading error for {data.ref_id}", flush=True)
        except Exception as version_error:
            print(
                f"{tag} Error logging grading error version for {data.ref_id}: {version_error}",
                flush=True,
            )

        await worker.bus.publish(settings.q_structured, error_payload.model_dump())

    db.leaving_service(tag, data.ref_id)


def parse_llm_response(ref_id: str, llm_output: str) -> GradedPayload:
    """Parse LLM JSON response into structured GradedPayload."""
    try:
        # Try to extract JSON from the response
        json_start = llm_output.find("{")
        json_end = llm_output.rfind("}") + 1
        if json_start >= 0 and json_end > json_start:
            json_str = llm_output[json_start:json_end]
            parsed = json.loads(json_str)

            return GradedPayload(
                ref_id=ref_id,
                llm_response=llm_output,
                eligibility_grade=parsed.get("eligibility_grade", "Manual Review"),
                priority_grade=parsed.get("priority_grade"),
                total_score=parsed.get("total_score"),
                reasoning=parsed.get("reasoning"),
                criteria_analysis=parsed.get("criteria_analysis"),
                missing_information=parsed.get("missing_information"),
            )
        else:
            raise ValueError("No valid JSON found in LLM response")

    except (json.JSONDecodeError, ValueError, KeyError) as e:
        print(f"{tag} Error parsing LLM response: {e}", flush=True)
        return GradedPayload(
            ref_id=ref_id,
            llm_response=llm_output,
            eligibility_grade="Manual Review",
            reasoning=f"Failed to parse LLM response: {str(e)}",
        )


async def send_missing_fields_report(
    worker: BaseWorker, data: ExtractedPayload, graded_payload: GradedPayload
):
    """Send missing fields report to reporting queue."""
    print(
        f"{tag} Referral {data.ref_id} declined due to missing information", flush=True
    )
    print(f"{tag} Missing: {graded_payload.missing_information}", flush=True)

    # Create missing fields report directly from available data - no need for original payload
    missing_fields_report = MissingFieldsPayload(
        ref_id=data.ref_id,
        missing_information=graded_payload.missing_information,
        validation_status="incomplete",
        flagged_at=datetime.now().isoformat(),
        requires_manual_review=True,
        decline_reason=graded_payload.reasoning,
        # Include sanitized content if needed by reporting
        sanitized_content=data.sanitized_content,
    )

    print(
        f"{tag} Sending missing fields report for {data.ref_id} to {settings.q_reports}",
        flush=True,
    )
    await worker.bus.publish(settings.q_reports, missing_fields_report.model_dump())


async def process_with_enhanced_llm(data: ExtractedPayload, ruleset_id: str = ""):
    """Process referral with LLM, optionally enhanced with ruleset guidance."""
    try:
        # Get LLM service instance
        llm_service = await get_llm_service()

        # Determine which provider to use based on settings
        provider_str = settings.grading_llm_provider.lower()
        provider = LLMProvider.CLOUD if provider_str == "cloud" else LLMProvider.LOCAL

        # Load base prompt from template
        base_prompt = load_prompt_template("medical_evaluation_base")

        # Trim very long inputs to reduce latency on CPU-only inference
        trimmed_text = data.sanitized_content or ""
        if trimmed_text and len(trimmed_text) > 6000:
            trimmed_text = trimmed_text[:6000]

        # Get enhanced prompt with optional ruleset
        final_ruleset_id = ruleset_id if ruleset_id else None
        enhanced_prompt = get_enhanced_prompt(
            base_prompt=base_prompt,
            referral_text=trimmed_text,
            ruleset_id=final_ruleset_id,
        )

        print(
            f"{tag} Processing with {provider.value} LLM using model: {settings.gemini_model if provider == LLMProvider.CLOUD else settings.ollama_model}",
            flush=True,
        )
        print(
            f"{tag} Enhanced prompt length: {len(enhanced_prompt)} characters",
            flush=True,
        )

        # Debug: Log the first part of the prompt
        prompt_preview = enhanced_prompt[:500].replace("\n", "\\n")
        print(
            f"{tag} Prompt preview (first 500 chars): {prompt_preview}...", flush=True
        )

        import time

        start_time = time.time()

        # Generate response using the appropriate provider
        try:
            response = await llm_service.generate_response(
                messages=[{"role": "user", "content": enhanced_prompt}],
                provider=provider,
                options={
                    "num_predict": 1024,
                    "temperature": 0.2,
                    "repeat_penalty": 1.1,
                    "top_p": 0.8,
                    "num_ctx": settings.ollama_context_length,
                },
            )

            total_time = time.time() - start_time
            print(f"{tag} LLM grading took: {total_time:.2f} seconds", flush=True)

            return response.strip()

        except Exception as e:
            error_msg = str(e)
            total_time = time.time() - start_time

            # Check if this is a safety rejection from cloud LLM
            if (
                "safety filters" in error_msg.lower()
                or "finish_reason" in error_msg.lower()
            ) and provider == LLMProvider.CLOUD:
                print(
                    f"{tag} Cloud LLM rejected request due to safety filters. Trying local LLM fallback...",
                    flush=True,
                )

                # Try local LLM as fallback
                try:
                    print(
                        f"{tag} Attempting grading with local LLM as fallback...",
                        flush=True,
                    )
                    response = await llm_service.generate_response(
                        messages=[{"role": "user", "content": enhanced_prompt}],
                        provider=LLMProvider.LOCAL,
                        options={
                            "num_predict": 1024,
                            "temperature": 0.2,
                            "repeat_penalty": 1.1,
                            "top_p": 0.8,
                            "num_ctx": settings.ollama_context_length,
                        },
                    )

                    print(f"{tag} Local LLM fallback successful", flush=True)
                    return response.strip()

                except Exception as fallback_e:
                    print(
                        f"{tag} Local LLM fallback also failed: {fallback_e}.",
                        flush=True,
                    )
                    return f"Error during {provider.value} LLM processing: {e}. Fallback also failed: {fallback_e}"

            return f"Error during {provider.value} LLM processing: {e}"

    except Exception as e:
        return f"Error during {provider.value} LLM processing: {e}"


def main():
    worker = BaseWorker(
        bus_class=Bus,
        input_schema=ExtractedPayload,
        queue_name=settings.q_data,
        handler=handle_referral,
        tag=tag,
    )
    asyncio.run(worker.run())


if __name__ == "__main__":
    main()
