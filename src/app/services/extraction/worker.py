import asyncio
from app.common.bus import Bus, settings
from app.common.schemas import ReferralPayload, ExtractedPayload
from app.common.base_worker import BaseWorker
from app.logger.db import SupabaseDB
from app.services.extraction.llm_service import (
    get_llm_service,
    LLMProvider,
    split_think,
    strip_leading_commentary,
)

from app.services.extraction.extraction_pipeline import ExtractionPipeline
from app.services.extraction.extractors.regex_extractor import RegexExtractor
from app.services.extraction.sanitizers.llm_sanitizer import OllamaSanitizer
from app.services.extraction.sanitizers.nlp_sanitizer import NLPSanitizer

tag = "[Extraction]"
# Global extractor instance
extractor_pipeline = ExtractionPipeline(
    extractors=[
        RegexExtractor(),
    ],
    sanitizers=[
        #NLPSanitizer(),
        OllamaSanitizer(),
    ],
)

db = SupabaseDB()


async def handle_referral(worker: BaseWorker, data: ReferralPayload):
    print(f"{tag} Got referral: {data.ref_id}", flush=True)

    # Log entry and emit received event
    try:
        db.enter_service(tag, data.ref_id)
    except Exception:
        pass
    try:
        await worker.bus.publish(
            settings.q_events,
            {"ref_id": data.ref_id, "step": "received", "service": "extraction"},
        )
    except Exception:
        pass
    # Initialize variables
    sanitized_content = ""
    metadata = {}

    # Step 1 Extract and sanitize sensitive data if content exists
    if data.content and data.content.strip():
        try:
            print(f"{tag} Processing raw text for referral {data.ref_id}", flush=True)
            await worker.bus.publish(
                settings.q_events,
                {"ref_id": data.ref_id, "step": "sanitizing", "service": "extraction"},
            )
            sanitized_content, metadata = await extractor_pipeline.run(
                data.content
            )
            print(
                f"{tag} Successfully sanitized referral {data.ref_id}. Sanitized content length: {len(sanitized_content)}",
                flush=True,
            )
            await worker.bus.publish(
                settings.q_events,
                {
                    "ref_id": data.ref_id,
                    "step": "sanitized",
                    "service": "extraction",
                    "sanitized_content": sanitized_content,
                    "extracted_metadata": metadata,
                },
            )
        except Exception as e:
            print(f"{tag} Error sanitizing referral {data.ref_id}: {e}", flush=True)
            sanitized_content = (
                data.content
            )  # Use original content if sanitization fails
            metadata = {"sanitization_error": str(e)}
    else:
        print(f"{tag} No raw content to process for referral {data.ref_id}", flush=True)

    # Step 2: Create extracted payload for LLM processing
    extracted_payload = ExtractedPayload(
        ref_id=data.ref_id,
        sanitized_content=sanitized_content,
        extracted_metadata=metadata,
        ruleset_id=data.ruleset_id,
        validation_status="ready_for_grading",
    )

    # Step 3: Send to grading service - LLM will handle missing field detection intelligently
    print(f"{tag} Sending referral {data.ref_id} to grading service", flush=True)

    # Record extraction in database
    db.record_extraction(data.ref_id, extracted_payload.sanitized_content)

    # Send to grading service where intelligent missing field detection occurs
    await worker.bus.publish(settings.q_data, extracted_payload.model_dump())

    db.leaving_service(tag, data.ref_id)


async def main():
    # Extractor pipeline is already initialized as a global instance

    worker = BaseWorker(
        bus_class=Bus,
        queue_name=settings.q_referral,
        input_schema=ReferralPayload,
        handler=handle_referral,
        tag=tag,
    )
    await worker.run()


if __name__ == "__main__":
    asyncio.run(main())
