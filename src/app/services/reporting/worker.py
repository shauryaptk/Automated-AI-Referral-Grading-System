import asyncio
from app.common.bus import Bus, settings
from app.common.schemas import GradedPayload
from app.common.base_worker import BaseWorker
from app.logger.db import SupabaseDB

tag = "[Reporting]"

db = SupabaseDB()

tag = "[Reporting]"


async def handle_referral(worker: BaseWorker, data: GradedPayload):
    print(f"{tag} Got referral: {data}", flush=True)
    try:
        await worker.bus.publish(
            settings.q_events,
            {
                "ref_id": data.ref_id,
                "step": "reporting_started",
                "service": "reporting",
            },
        )
    except Exception:
        pass
    print(f"{tag} Sending referral to {settings.q_reports}", flush=True)

    db.enter_service(tag, data.ref_id)

    await worker.bus.publish(settings.q_reports, data.model_dump())
    try:
        await worker.bus.publish(
            settings.q_events,
            {
                "ref_id": data.ref_id,
                "step": "reporting_completed",
                "service": "reporting",
            },
        )
    except Exception:
        pass
    try:
        db.leaving_service(tag, data.ref_id)
    except Exception:
        pass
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
