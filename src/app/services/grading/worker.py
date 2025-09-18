import asyncio
import json
import os
import concurrent.futures
import requests
from datetime import datetime
from app.common.bus import Bus, settings
from app.common.schemas import ExtractedPayload, GradedPayload, MissingFieldsPayload
from app.common.base_worker import BaseWorker
from app.rulesets.prompt_enhancer import get_enhanced_prompt
from app.prompts.manager import load_prompt_template
from app.logger.db import SupabaseDB

tag = "[Grading]"

db = SupabaseDB()

async def handle_referral(worker: BaseWorker, data: ExtractedPayload):
    print(f"{tag} Got referral: {data.ref_id}", flush=True)

    db.enter_service(tag,data.ref_id)

    try:
        # Get ruleset ID from payload
        ruleset_id = data.ruleset_id
        
        if ruleset_id:
            print(f"{tag} Using enhanced prompt with ruleset: {ruleset_id}", flush=True)
        else:
            print(f"{tag} Using standard LLM processing (no ruleset)", flush=True)

        # Run LLM processing with optional ruleset enhancement
        loop = asyncio.get_event_loop()
        with concurrent.futures.ThreadPoolExecutor() as executor:
            llm_output = await loop.run_in_executor(
                executor, 
                process_with_enhanced_llm, 
                data, 
                ruleset_id or ""
            )

        print(f"{tag} LLM processing complete for {data.ref_id}:", flush=True)
        print(llm_output, flush=True)

        # Parse LLM response and create graded payload
        graded_payload = parse_llm_response(data.ref_id, llm_output)
        
        # Route based on eligibility decision
        if graded_payload.eligibility_grade == "Decline" and graded_payload.missing_information:
            # Create missing fields report for declined referrals with missing info
            await send_missing_fields_report(worker, data, graded_payload)
        else:
            # Send to next stage for accepted or manual review cases
            print(f"{tag} Sending graded referral {data.ref_id} to {settings.q_structured}", flush=True)
            await worker.bus.publish(settings.q_structured, graded_payload.model_dump())

    except Exception as e:
        print(f"{tag} Error during processing {data.ref_id}: {e}", flush=True)
        # Send to manual review on error
        error_payload = GradedPayload(
            ref_id=data.ref_id,
            llm_response=f"Error: {str(e)}",
            eligibility_grade="Manual Review",
            reasoning="Error occurred during LLM processing"
        )
        await worker.bus.publish(settings.q_structured, error_payload.model_dump())


def parse_llm_response(ref_id: str, llm_output: str) -> GradedPayload:
    """Parse LLM JSON response into structured GradedPayload."""
    try:
        # Try to extract JSON from the response
        json_start = llm_output.find('{')
        json_end = llm_output.rfind('}') + 1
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
                missing_information=parsed.get("missing_information")
            )
        else:
            raise ValueError("No valid JSON found in LLM response")
            
    except (json.JSONDecodeError, ValueError, KeyError) as e:
        print(f"{tag} Error parsing LLM response: {e}", flush=True)
        return GradedPayload(
            ref_id=ref_id,
            llm_response=llm_output,
            eligibility_grade="Manual Review",
            reasoning=f"Failed to parse LLM response: {str(e)}"
        )


async def send_missing_fields_report(worker: BaseWorker, data: ExtractedPayload, graded_payload: GradedPayload):
    """Send missing fields report to reporting queue."""
    print(f"{tag} Referral {data.ref_id} declined due to missing information", flush=True)
    print(f"{tag} Missing: {graded_payload.missing_information}", flush=True)
    
    # Create missing fields report directly from available data - no need for original payload
    missing_fields_report = MissingFieldsPayload(
        ref_id=data.ref_id,
        missing_information=graded_payload.missing_information,
        validation_status="incomplete",
        flagged_at=datetime.now().isoformat(),
        requires_manual_review=True,
        decline_reason=graded_payload.reasoning,
        
        #Include sanitized content if needed by reporting
        sanitized_content=data.sanitized_content,
    )
    
    print(f"{tag} Sending missing fields report for {data.ref_id} to {settings.q_reports}", flush=True)
    await worker.bus.publish(settings.q_reports, missing_fields_report.model_dump())


def process_with_enhanced_llm(data: ExtractedPayload, ruleset_id: str = ""):
    """Process referral with LLM, optionally enhanced with ruleset guidance."""
    model = os.getenv("DEEPSEEK_MODEL")
    OLLAMA_URL = "http://ollama:11434/api/generate"

    # Load base prompt from template
    base_prompt = load_prompt_template("medical_evaluation_base")

    # Get enhanced prompt with optional ruleset
    final_ruleset_id = ruleset_id if ruleset_id else None
    enhanced_prompt = get_enhanced_prompt(
        base_prompt=base_prompt,
        referral_text=data.sanitized_content,
        ruleset_id=final_ruleset_id
    )

    payload = {
        "model": model,
        "prompt": enhanced_prompt,
    }

    try:
        response = requests.post(OLLAMA_URL, json=payload, stream=True)
        output = ""
        for line in response.iter_lines():
            if line:
                json_data = json.loads(line.decode("utf-8"))
                if json_data.get("done", False):
                    break
                if "response" in json_data:
                    output += json_data["response"]
        return output.strip()
        
    except Exception as e:
        return f"Error during LLM processing: {e}"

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
