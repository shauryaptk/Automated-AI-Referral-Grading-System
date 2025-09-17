import asyncio
import json
import os
import asyncio
import concurrent.futures
import requests
from app.common.bus import Bus, settings
from app.common.schemas import ExtractedPayload
from app.common.base_worker import BaseWorker

tag = "[Grading]"

grading_ruleset = """
Bariatric Surgery Referral Grading Checklist

PATIENT DETAILS

Patient Name: _________________________
NHI Number: _________________________
Age: ______
BMI: ______

SECTION A: INITIAL ELIGIBILITY (EXCLUSION CRITERIA)

If any exclusion criteria are met, the referral is an automatic DECLINE.
Age Criteria (18-65 years): PASS FAIL (Decline)
Smoking Status (Non-smoker): PASS FAIL (Decline)

SECTION B: CLINICAL CANDIDACY (INCLUSION CRITERIA)

Patient must meet at least ONE of the following to be ACCEPTED.
Severe Obesity (BMI >= 40.0): YES (Accept)
Obesity with Comorbidities (BMI >= 35.0 AND has Diabetes/Hypertension/Sleep Apnea): YES (Accept)

SECTION C: PRIORITY ASSESSMENT (For ACCEPTED Referrals Only)

Assess the severity to determine the priority level. Add points for each factor met.
[+10 pts] BMI is very high (e.g., >= 50).
[+10 pts] Presence of uncontrolled or severe Type 2 Diabetes.
[+5 pts] Presence of multiple (2 or more) significant comorbidities.
[+5 pts] Rapidly worsening symptoms mentioned in referral text.
Total Priority Score: _______

SECTION D: FINAL ASSESSMENT & OUTCOME

1. ELIGIBILITY OUTCOME: (Circle one)
ACCEPT
DECLINE
MANUAL REVIEW
2. PRIORITY LEVEL (if Accepted): (Circle one based on score)
P1 - Urgent (e.g., >15 pts)
P2 - Semi-urgent (e.g., 5-15 pts)
P3 - Routine (e.g., <5 pts)
Clinician's Notes / Justification:"""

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
    The referral is for Bariatric Services. The grading criteria include two stages:
    Eligibility: Determine if the patient meets the basic requirements ('Accept', 'Decline', 'Manual Review').
    Priority: If and only if the eligibility is 'Accept', determine the urgency ('P1 - Urgent', 'P2 - Semi-urgent', 'P3 - Routine').

    [GRADING CRITERIA]
    ---
    {grading_ruleset}
    ---

    [REFERRAL TEXT]
    ---
    {data.sanitized_content}
    ---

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
