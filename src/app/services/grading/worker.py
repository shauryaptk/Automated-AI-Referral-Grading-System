import asyncio
from app.common.bus import Bus, settings
from app.common.schemas import ExtractedPayload
from app.common.base_worker import BaseWorker

tag = "[Grading]"

async def handle_referral(worker: BaseWorker, data: ExtractedPayload):
    print(f"{tag} Got referral: {data}", flush=True)
    print(f"{tag} Sending referral to {settings.q_structured}", flush=True)
    await worker.bus.publish(settings.q_structured, data.model_dump())
    # print(f"{tag} Referral sent to {settings.q_structured}", flush=True)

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
