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

    # Log referral version after reporting with detailed audit information
    try:
        # Extract eligibility and priority from the payload
        if report_type == "missing_fields_report":
            eligibility = "Decline"
            priority = None
            reasoning = ref_data.decline_reason or "Declined due to missing information"

            # Build detailed change message for missing fields report
            missing_info = (
                ref_data.missing_information[:200]
                if ref_data.missing_information
                else "Not specified"
            )
            change_msg = (
                f"MISSING FIELDS REPORT generated. Referral declined due to insufficient information. "
                f"Missing: {missing_info}. Requires manual review and re-submission with complete information."
            )
        else:
            eligibility = (
                ref_data.eligibility_grade
                if hasattr(ref_data, "eligibility_grade")
                else None
            )
            priority = (
                ref_data.priority_grade if hasattr(ref_data, "priority_grade") else None
            )
            reasoning = ref_data.reasoning if hasattr(ref_data, "reasoning") else ""

            # Build detailed change message for graded report
            change_msg = (
                f"FINAL REPORT generated and ready for clinical review. "
                f"Decision: Eligibility [{eligibility}], Priority [{priority or 'N/A'}]. "
            )

            # Add total score if available
            if hasattr(ref_data, "total_score") and ref_data.total_score:
                change_msg += f"Score [{ref_data.total_score}]. "

            # Add status based on eligibility
            if eligibility == "Accept":
                change_msg += "Referral ACCEPTED - ready for scheduling."
            elif eligibility == "Decline":
                change_msg += "Referral DECLINED - clinician notification required."
            elif eligibility == "Manual Review":
                change_msg += "Referral requires MANUAL REVIEW by senior clinician."
            else:
                change_msg += "Status pending clinical decision."

        db.record_referral_version(
            request_id=ref_data.ref_id,
            priority=priority,
            eligibility=eligibility,
            reasoning=reasoning or "",
            change_message=change_msg,
            is_active=True,
        )
        print(f"{tag} Logged reporting completion for {ref_data.ref_id}", flush=True)
    except Exception as e:
        print(
            f"{tag} Error logging reporting version for {ref_data.ref_id}: {e}",
            flush=True,
        )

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
