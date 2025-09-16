import asyncio
import json
import os
import concurrent.futures
import requests
from app.common.bus import Bus, settings
from app.common.schemas import ExtractedPayload
from app.common.base_worker import BaseWorker
from app.common.specialty_rules import SPECIALTY_GRADING_RULESET, SPECIALTY_NAME

tag = "[Grading]"

async def handle_referral(worker: BaseWorker, data: ExtractedPayload):
    print(f"{tag} Got referral: {data}", flush=True)

    # Run LLM processing in executor to avoid blocking
    loop = asyncio.get_event_loop()
    with concurrent.futures.ThreadPoolExecutor() as executor:
        output = await loop.run_in_executor(executor, process_with_llm, data)

    print(output, flush=True)
    print(f"{tag} Sending referral to {settings.q_structured}", flush=True)
    await worker.bus.publish(settings.q_structured, data.model_dump())


def process_with_llm(data: ExtractedPayload):
    """Blocking LLM processing moved to separate function"""
    model = os.getenv("DEEPSEEK_MODEL")
    OLLAMA_URL = "http://ollama:11434/api/generate"

    general_prompt = f"""You are an expert clinical assistant AI. Your task is to evaluate the provided clinical referral against the given grading criteria to determine both an eligibility grade and a priority grade.

    [CONTEXT]
    The referral is for {SPECIALTY_NAME}. The grading criteria include two stages:
    Eligibility: Determine if the patient meets the basic requirements ('Accept', 'Decline', 'Manual Review').
    Priority: If and only if the eligibility is 'Accept', determine the urgency ('P1 - Urgent', 'P2 - Semi-urgent', 'P3 - Routine').

    [GRADING CRITERIA]:
    {SPECIALTY_GRADING_RULESET}

    [REFERRAL TEXT]:
    {data.sanitized_content}

    [TASK]
    Based on the referral text and the grading criteria, provide your evaluation. Your response must be a single, valid JSON object with three keys:
    "eligibility_grade": Your final eligibility decision.
    "priority_grade": Your priority decision (provide "N/A" if eligibility is not 'Accept').
    "reason": Your justification for the decision in 50 words or less.

    Do not include any other text or explanation outside of the JSON object.

    JSON Response:
    """

    payload = {
        "model": model,
        "prompt": general_prompt,
    }

    response = requests.post(OLLAMA_URL, json=payload, stream=True)
    response.raise_for_status()
    
    output = ""
    for line in response.iter_lines():
        if line:
            json_data = json.loads(line.decode("utf-8"))
            if json_data.get("done", False):
                break
            if "response" in json_data:
                output += json_data["response"]
    return output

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
