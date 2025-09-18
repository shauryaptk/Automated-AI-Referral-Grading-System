import asyncio
from app.common.bus import Bus, settings
from app.common.schemas import GradedPayload
from app.common.base_worker import BaseWorker
from app.logger.db import SupabaseDB

tag = "[Reporting]"

db = SupabaseDB()

async def handle_referral(worker: BaseWorker, data: GradedPayload):
    print(f"{tag} Got referral: {data}", flush=True)
    print(f"{tag} Sending referral to {settings.q_reports}", flush=True)

    db.enter_service(tag,data.ref_id)

    await worker.bus.publish(settings.q_reports, data.model_dump())

    db.leaving_service(tag, data.ref_id)
    # print(f"{tag} Referral sent to {settings.q_reports}", flush=True)

def main():
    worker = BaseWorker(
        bus_class=Bus,
        input_schema=GradedPayload,
        queue_name=settings.q_structured,
        handler=handle_referral,
        tag=tag,
    )
    asyncio.run(worker.run())

if __name__ == "__main__":
    main()
