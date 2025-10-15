import asyncio
from app.common.bus import Bus, settings
from app.common.schemas import GradedPayload, MissingFieldsPayload
from app.common.base_worker import BaseWorker
from app.logger.db import SupabaseDB

tag = "[Reporting]"

db = SupabaseDB()


async def handle_referral(worker: BaseWorker, data: GradedPayload):
    """Main handler that determines payload type and processes accordingly."""
    # Initialize variables with defaults
    ref_data = None
    report_type = "unknown"

    try:
        # Determine payload type by checking for specific fields
        if "missing_information" in data and "flagged_at" in data:
            ref_data = MissingFieldsPayload(**data)
            report_type = "missing_fields_report"
            print(
                f"{tag} Got DECLINED referral with missing fields: {ref_data.ref_id}",
                flush=True,
            )
            print(f"{tag} Missing info: {ref_data.missing_information}", flush=True)
            print(f"{tag} Decline reason: {ref_data.decline_reason}", flush=True)
        else:
            ref_data = GradedPayload(**data)
            report_type = "graded_referral"
            print(
                f"{tag} Got GRADED referral: {ref_data.ref_id} - {ref_data.eligibility_grade}",
                flush=True,
            )
            if hasattr(ref_data, "priority_grade") and ref_data.priority_grade:
                print(f"{tag} Priority: {ref_data.priority_grade}", flush=True)

    except Exception as e:
        print(f"{tag} Error parsing payload: {e}", flush=True)
        print(f"{tag} Raw data: {data}", flush=True)
        # Create a fallback payload to prevent crashes
        ref_data = GradedPayload(
            ref_id=data.get("ref_id", "unknown"),
            llm_response="Error parsing payload",
            eligibility_grade="Manual Review",
            reasoning=f"Error parsing payload: {str(e)}",
        )
        report_type = "error_report"

    if ref_data is None:
        print(f"{tag} Failed to parse payload, skipping processing", flush=True)
        return

    print(f"{tag} Sending referral to {settings.q_reports}", flush=True)

    # Publish reporting started event
    try:
        await worker.bus.publish(
            settings.q_events,
            {
                "ref_id": ref_data.ref_id,
                "step": "reporting_started",
                "service": "reporting",
                "report_type": report_type,
            },
        )
    except Exception:
        pass

    db.enter_service(tag, ref_data.ref_id)

    # Send to final reporting queue
    print(
        f"{tag} Sending {report_type} for {ref_data.ref_id} to {settings.q_reports}",
        flush=True,
    )
    await worker.bus.publish(settings.q_reports, ref_data.model_dump())

    # Publish reporting completed event
    try:
        await worker.bus.publish(
            settings.q_events,
            {
                "ref_id": ref_data.ref_id,
                "step": "reporting_completed",
                "service": "reporting",
                "report_type": report_type,
            },
        )
    except Exception:
        pass

    try:
        db.leaving_service(tag, ref_data.ref_id)
    except Exception:
        pass

    except Exception as e:
        print(f"{tag} Error processing payload: {e}", flush=True)
        print(f"{tag} Raw data: {data}", flush=True)
        ref_id = data.get("ref_id", "unknown")
        print(f"{tag} Failed to process referral {ref_id}", flush=True)


def main():
    worker = BaseWorker(
        bus_class=Bus,
        input_schema=dict,
        queue_name=settings.q_structured,
        handler=handle_referral,
        tag=tag,
    )
    asyncio.run(worker.run())


if __name__ == "__main__":
    main()
