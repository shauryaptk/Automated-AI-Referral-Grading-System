import asyncio
import json
import os
import concurrent.futures
import requests
from app.common.bus import Bus, settings
from app.common.schemas import ExtractedPayload
from app.common.base_worker import BaseWorker
from app.rulesets.prompt_enhancer import get_enhanced_prompt

tag = "[Grading]"

async def handle_referral(worker: BaseWorker, data: ExtractedPayload):
    print(f"{tag} Got referral: {data.ref_id}", flush=True)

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
            output = await loop.run_in_executor(
                executor, 
                process_with_enhanced_llm, 
                data, 
                ruleset_id
            )

        print(f"{tag} LLM processing complete:", flush=True)
        print(output, flush=True)

    except Exception as e:
        print(f"{tag} Error during processing: {e}", flush=True)

    print(f"{tag} Sending referral to {settings.q_structured}", flush=True)
    await worker.bus.publish(settings.q_structured, data.model_dump())


def process_with_enhanced_llm(data: ExtractedPayload, ruleset_id: str = None):
    """Process referral with LLM, optionally enhanced with ruleset guidance."""
    model = os.getenv("DEEPSEEK_MODEL")
    OLLAMA_URL = "http://ollama:11434/api/generate"

    # Base prompt for clinical evaluation
    base_prompt = """You are an expert clinical assistant AI specializing in medical referral evaluation.

Your task is to assess the provided medical referral and determine:
1. Eligibility for the requested service (Accept/Decline/Manual Review)
2. Priority level if accepted (P1-Urgent, P2-Semi-urgent, P3-Routine)
3. Clear reasoning for your decision

Consider factors such as:
- Patient age and medical history
- Severity of condition and symptoms  
- Presence of comorbidities
- Urgency indicators
- Clinical appropriateness"""

    # Get enhanced prompt with optional ruleset
    enhanced_prompt = get_enhanced_prompt(
        base_prompt=base_prompt,
        referral_text=data.sanitized_content,
        ruleset_id=ruleset_id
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
