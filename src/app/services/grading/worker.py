"""
Grading service worker for LLM-based referral assessment and eligibility determination.

This module implements the grading service worker that receives sanitized referral documents,
processes them through LLM-based evaluation (with optional ruleset enhancement), determines
eligibility and priority grades, and routes results to appropriate downstream services.

The worker supports:
- Multi-provider LLM processing (cloud and local) with automatic fallback
- Ruleset-enhanced prompts for customized assessment criteria
- CSV output for backward compatibility
- Database persistence for audit trails
- Intelligent routing based on eligibility decisions
- Missing fields detection and reporting

All processing is done asynchronously with comprehensive error handling and event tracking.
"""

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
    """Recursively flatten nested dictionary into single-level dictionary with compound keys."""
    out: Dict[str, Any] = {}
    for k, v in (d or {}).items():
        # Build compound key from parent path
        key = f"{parent}{sep}{k}" if parent else k
        # Recursively flatten nested dictionaries
        if isinstance(v, dict):
            out.update(_flatten(v, key, sep))
        else:
            out[key] = v
    return out


class CsvSink:
    """
    CSV writer for persisting grading results to disk.
    
    Handles dynamic schema updates by reading existing headers and appending rows
    that match the established column structure. Creates new CSV files with headers
    on first write.
    """
    def __init__(self, path: str):
        """Initialize CSV sink with output file path, creating parent directories if needed."""
        
        self.path = Path(path)
        # Create parent directories if they don't exist
        self.path.parent.mkdir(parents=True, exist_ok=True)
        self.path.touch(exist_ok=True)
        self.path.resolve()
        print(f"{tag} CSV output path: {self.path}", flush=True)

    def _read_header(self) -> list[str] | None:
        """Read existing CSV header to maintain consistent column structure."""
        
        # Return None if file doesn't exist or is empty
        if not self.path.exists() or self.path.stat().st_size == 0:
            return None
        with self.path.open("r", encoding="utf-8", newline="") as f:
            reader = csv.reader(f)
            return next(reader, None)

    def write(self, record: Dict[str, Any]) -> None:
        """Write a grading record to CSV, creating file with headers if needed."""
        
        # Flatten nested dictionaries for CSV compatibility
        flat = _flatten(record)
        existing_header = self._read_header()

        # Create new CSV file with headers if this is the first write
        if existing_header is None:
            fieldnames = sorted(flat.keys())
            with self.path.open("w", encoding="utf-8", newline="") as f:
                writer = csv.DictWriter(f, fieldnames=fieldnames)
                writer.writeheader()
                writer.writerow({k: flat.get(k, "") for k in fieldnames})
            print(f"{tag} Created CSV and wrote first row: {self.path}", flush=True)
            return

        # Append row using existing header schema (ignore new fields)
        row = {k: flat.get(k, "") for k in existing_header}
        with self.path.open("a", encoding="utf-8", newline="") as f:
            writer = csv.DictWriter(f, fieldnames=existing_header)
            writer.writerow(row)


sink = CsvSink(settings.output_dir)

db = SupabaseDB()


async def handle_referral(worker: BaseWorker, data: ExtractedPayload):
    """
    Process sanitized referral through LLM-based grading and route based on eligibility decision.
    
    This handler receives sanitized referral documents, applies LLM evaluation (optionally
    enhanced with ruleset criteria), determines eligibility and priority grades, persists
    results, and routes to appropriate downstream services based on the decision.
    """
    print(f"{tag} Got referral: {data.ref_id}", flush=True)
    # Publish grading started event for progress tracking
    try:
        await worker.bus.publish(
            settings.q_events,
            {"ref_id": data.ref_id, "step": "grading_started", "service": "grading"},
        )
    except Exception:
        pass

    # Log service entry to database
    db.enter_service(tag, data.ref_id)

    print(f"{tag} Got referral: {data.ref_id}", flush=True)

    try:
        # Extract ruleset ID for prompt enhancement
        ruleset_id = data.ruleset_id

        if ruleset_id:
            print(f"{tag} Using enhanced prompt with ruleset: {ruleset_id}", flush=True)
        else:
            print(f"{tag} Using standard LLM processing (no ruleset)", flush=True)

        # Process referral through LLM with optional ruleset-enhanced criteria
        llm_output = await process_with_enhanced_llm(data, ruleset_id or "")

        print(f"{tag} LLM processing complete for {data.ref_id}:", flush=True)
        print(llm_output, flush=True)

        # Persist grading result to CSV for backward compatibility
        sink.write({"ref_id": data.ref_id, "graded_content": llm_output})
        print(
            f"{tag} Appended grading result to CSV: {settings.output_dir}", flush=True
        )

        # Retrieve model name for audit trail
        llm_service = await get_llm_service()
        provider_str = settings.grading_llm_provider.lower()
        provider = LLMProvider.CLOUD if provider_str == "cloud" else LLMProvider.LOCAL
        model_name = await llm_service.get_model_name(provider) or "unknown"

        # Record grading results in database with model and ruleset info
        db.record_grading(
            data.ref_id,
            model_name,
            ruleset_id or "",
            llm_output,
        )

        # Parse LLM JSON response into structured payload
        graded_payload = parse_llm_response(data.ref_id, llm_output)

        # Route based on eligibility decision and missing information status
        if (
            graded_payload.eligibility_grade == "Decline"
            and graded_payload.missing_information
            and graded_payload.missing_information.strip()
        ):
            # Send declined referrals with missing info to reporting queue
            await send_missing_fields_report(worker, data, graded_payload)
        else:
            # Forward accepted or manual review cases to structured queue
            print(
                f"{tag} Sending graded referral {data.ref_id} to {settings.q_structured}",
                flush=True,
            )
            await worker.bus.publish(settings.q_structured, graded_payload.model_dump())

        # Publish completion events for progress tracking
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
        # Handle processing errors by routing to manual review
        print(f"{tag} Error during processing {data.ref_id}: {e}", flush=True)
        # Create error payload for manual review queue
        error_payload = GradedPayload(
            ref_id=data.ref_id,
            llm_response=f"Error: {str(e)}",
            eligibility_grade="Manual Review",
            reasoning="Error occurred during LLM processing",
        )
        print(f"{tag} Sending referral to {settings.q_structured}", flush=True)

        # Attempt to retrieve model name for error logging
        try:
            llm_service = await get_llm_service()
            provider_str = settings.grading_llm_provider.lower()
            provider = (
                LLMProvider.CLOUD if provider_str == "cloud" else LLMProvider.LOCAL
            )
            model_name = await llm_service.get_model_name(provider) or "unknown"
        except:
            model_name = "unknown"

        # Record error in database for audit trail
        db.record_grading(
            data.ref_id,
            model_name,
            ruleset_id or "",
            f"Error: {str(e)}",
        )

        # Send error payload to structured queue for manual review
        await worker.bus.publish(settings.q_structured, error_payload.model_dump())

    # Log service exit
    db.leaving_service(tag, data.ref_id)


def parse_llm_response(ref_id: str, llm_output: str) -> GradedPayload:
    """
    Parse LLM JSON response into structured GradedPayload.
    
    Extracts JSON from LLM output and maps fields to GradedPayload schema.
    Falls back to manual review status if parsing fails.
    """
    try:
        # Locate JSON object boundaries in LLM response
        json_start = llm_output.find("{")
        json_end = llm_output.rfind("}") + 1
        if json_start >= 0 and json_end > json_start:
            # Extract and parse JSON substring
            json_str = llm_output[json_start:json_end]
            parsed = json.loads(json_str)

            # Create structured payload from parsed JSON fields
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
        # Fall back to manual review on any parsing error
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
    """
    Create and send missing fields report for declined referrals to reporting queue.
    
    Constructs a MissingFieldsPayload with information about missing data that caused
    the referral to be declined, and publishes it to the reporting queue for follow-up.
    """
    print(
        f"{tag} Referral {data.ref_id} declined due to missing information", flush=True
    )
    print(f"{tag} Missing: {graded_payload.missing_information}", flush=True)

    # Build missing fields report with decline details
    missing_fields_report = MissingFieldsPayload(
        ref_id=data.ref_id,
        missing_information=graded_payload.missing_information,
        validation_status="incomplete",
        flagged_at=datetime.now().isoformat(),
        requires_manual_review=True,
        decline_reason=graded_payload.reasoning,
        sanitized_content=data.sanitized_content,
    )

    # Publish to reporting queue for follow-up action
    print(
        f"{tag} Sending missing fields report for {data.ref_id} to {settings.q_reports}",
        flush=True,
    )
    await worker.bus.publish(settings.q_reports, missing_fields_report.model_dump())


async def process_with_enhanced_llm(data: ExtractedPayload, ruleset_id: str = ""):
    """
    Process referral through LLM with optional ruleset-enhanced prompts.
    
    Sends sanitized referral content to configured LLM provider (cloud or local) with
    prompts optionally enhanced by ruleset criteria. Implements automatic fallback to
    local LLM if cloud provider rejects due to safety filters.

    """
    try:
        # Initialize LLM service for multi-provider support
        llm_service = await get_llm_service()

        # Select LLM provider based on configuration (cloud or local)
        provider_str = settings.grading_llm_provider.lower()
        provider = LLMProvider.CLOUD if provider_str == "cloud" else LLMProvider.LOCAL

        # Load base evaluation prompt from template system
        base_prompt = load_prompt_template("medical_evaluation_base")

        # Trim long content to optimize processing time
        trimmed_text = data.sanitized_content or ""
        if trimmed_text and len(trimmed_text) > 6000:
            trimmed_text = trimmed_text[:6000]

        # Enhance prompt with ruleset criteria if provided
        final_ruleset_id = ruleset_id if ruleset_id else None
        enhanced_prompt = get_enhanced_prompt(
            base_prompt=base_prompt,
            referral_text=trimmed_text,
            ruleset_id=final_ruleset_id,
        )

        print(
            f"{tag} Processing with {provider.value} LLM using model: {settings.openai_model if provider == LLMProvider.CLOUD else settings.ollama_model}",
            flush=True,
        )
        print(
            f"{tag} Enhanced prompt length: {len(enhanced_prompt)} characters",
            flush=True,
        )

        # Log prompt preview for debugging
        prompt_preview = enhanced_prompt[:500].replace("\n", "\\n")
        print(
            f"{tag} Prompt preview (first 500 chars): {prompt_preview}...", flush=True
        )

        import time

        start_time = time.time()

        # Send grading request to selected LLM provider with optimized parameters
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

            # Detect cloud LLM safety filter rejections and attempt local fallback
            if (
                "safety filters" in error_msg.lower()
                or "finish_reason" in error_msg.lower()
            ) and provider == LLMProvider.CLOUD:
                print(
                    f"{tag} Cloud LLM rejected request due to safety filters. Trying local LLM fallback...",
                    flush=True,
                )

                # Retry grading with local LLM as fallback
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
                    # Return error message if both providers fail
                    print(
                        f"{tag} Local LLM fallback also failed: {fallback_e}.",
                        flush=True,
                    )
                    return f"Error during {provider.value} LLM processing: {e}. Fallback also failed: {fallback_e}"

            # Return error message for non-safety-related failures
            return f"Error during {provider.value} LLM processing: {e}"

    except Exception as e:
        # Catch-all error handler for unexpected exceptions
        return f"Error during {provider.value} LLM processing: {e}"


def main():
    """
    Initialize and start the grading service worker.
    
    Sets up the worker to listen for extracted referral documents, process them through
    LLM-based grading, and route results to appropriate downstream services.
    """
    # Create worker instance with message bus configuration
    worker = BaseWorker(
        bus_class=Bus,
        input_schema=ExtractedPayload,
        queue_name=settings.q_data,
        handler=handle_referral,
        tag=tag,
    )
    # Start worker to begin processing grading requests
    asyncio.run(worker.run())


if __name__ == "__main__":
    main()
