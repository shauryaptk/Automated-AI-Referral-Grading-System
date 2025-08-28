import asyncio, uuid
import json
import os
import requests

from app.common.bus import Bus, settings
from app.common.schemas import ReferralPayload

async def main():
    print("hi")
    bus = Bus()
    await bus.start()
    payload = ReferralPayload(ref_id=str(uuid.uuid4()))

    await bus.publish(settings.q_referral, payload.model_dump())

    print(f"Sent {payload.ref_id} to {settings.q_referral}")

    await bus.close()

    # model = os.getenv("DEEPSEEK_MODEL")
    #
    # OLLAMA_URL = "http://ollama:11434/api/generate"
    #
    # payload = {
    #     "model": model,
    #     "prompt": "Give me a small poem"
    # }
    #
    # response = requests.post(OLLAMA_URL, json=payload, stream=True)
    #
    # output = ""
    # for line in response.iter_lines():
    #     if line:
    #         data = json.loads(line.decode("utf-8"))
    #
    #         # Stop when generation is done
    #         if data.get("done", False):
    #             break
    #
    #         # Collect only the model's response text
    #         if "response" in data:
    #             output += data["response"]
    #
    # print(output.strip())

if __name__ == "__main__":
    asyncio.run(main())