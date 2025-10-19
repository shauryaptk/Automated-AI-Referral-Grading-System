"""
Reporting service worker for routing graded referrals and missing fields reports.

This module implements the reporting service worker that receives graded referral results
and missing fields reports from the grading service, determines the payload type, and routes
them to the final reporting queue for output generation and delivery.

The worker handles:
- Type detection for different payload formats (graded vs. missing fields)
- Event publishing for progress tracking
- Database logging for audit trails
- Error handling with graceful fallback
- Routing to final reporting queue

All processing is done asynchronously with comprehensive error handling and logging.
"""

import asyncio
from app.common.bus import Bus, settings
from app.common.schemas import GradedPayload, MissingFieldsPayload
from app.common.base_worker import BaseWorker
from app.logger.db import SupabaseDB

tag = "[Reporting]"

db = SupabaseDB()


async def handle_referral(worker: BaseWorker, data: GradedPayload):
    """
    Process graded or declined referrals and route to final reporting queue.
    
    This handler receives either graded referrals or missing fields reports from the
    grading service, determines the payload type, logs the processing, publishes events,
    and forwards the data to the reporting queue for final output generation.
    """
    
    # Initialize variables with defaults
    ref_data = None
    report_type = "unknown"

    try:
        # Detect payload type by checking for missing fields report indicators
        if "missing_information" in data and "flagged_at" in data:
            # Parse as missing fields report for declined referrals
            ref_data = MissingFieldsPayload(**data)
            report_type = "missing_fields_report"
            print(
                f"{tag} Got DECLINED referral with missing fields: {ref_data.ref_id}",
                flush=True,
            )
            print(f"{tag} Missing info: {ref_data.missing_information}", flush=True)
            print(f"{tag} Decline reason: {ref_data.decline_reason}", flush=True)
        else:
            # Parse as standard graded referral
            ref_data = GradedPayload(**data)
            report_type = "graded_referral"
            print(
                f"{tag} Got GRADED referral: {ref_data.ref_id} - {ref_data.eligibility_grade}",
                flush=True,
            )
            if hasattr(ref_data, "priority_grade") and ref_data.priority_grade:
                print(f"{tag} Priority: {ref_data.priority_grade}", flush=True)

    except Exception as e:
        # Handle parsing errors with fallback payload
        print(f"{tag} Error parsing payload: {e}", flush=True)
        print(f"{tag} Raw data: {data}", flush=True)
        # Create fallback payload to prevent processing failure
        ref_data = GradedPayload(
            ref_id=data.get("ref_id", "unknown"),
            llm_response="Error parsing payload",
            eligibility_grade="Manual Review",
            reasoning=f"Error parsing payload: {str(e)}",
        )
        report_type = "error_report"

    # Validate that payload was successfully parsed
    if ref_data is None:
        print(f"{tag} Failed to parse payload, skipping processing", flush=True)
        return

    print(f"{tag} Sending referral to {settings.q_reports}", flush=True)

    # Publish event to track reporting start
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

    # Log service entry to database
    db.enter_service(tag, ref_data.ref_id)

    # Forward to final reporting queue for output generation
    print(
        f"{tag} Sending {report_type} for {ref_data.ref_id} to {settings.q_reports}",
        flush=True,
    )
    await worker.bus.publish(settings.q_reports, ref_data.model_dump())

    # Publish event to track reporting completion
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

    # Log service exit
    try:
        db.leaving_service(tag, ref_data.ref_id)
    except Exception:
        pass

    except Exception as e:
        # Handle any unexpected processing errors
        print(f"{tag} Error processing payload: {e}", flush=True)
        print(f"{tag} Raw data: {data}", flush=True)
        ref_id = data.get("ref_id", "unknown")
        print(f"{tag} Failed to process referral {ref_id}", flush=True)


def main():
    """
    Initialize and start the reporting service worker.
    
    Sets up the worker to listen for graded referrals and missing fields reports,
    determine their type, and route them to the final reporting queue for output.
    """
    # Create worker instance with message bus configuration
    worker = BaseWorker(
        bus_class=Bus,
        input_schema=dict,
        queue_name=settings.q_structured,
        handler=handle_referral,
        tag=tag,
    )
    # Start worker to begin processing reporting requests
    asyncio.run(worker.run())


if __name__ == "__main__":
    main()
