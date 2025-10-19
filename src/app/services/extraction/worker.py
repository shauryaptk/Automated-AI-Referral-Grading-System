"""
Extraction service worker for processing and sanitizing referral documents.

This module implements the extraction service worker that listens for incoming referral
documents, applies multi-stage sanitization to remove PII and sensitive information, and
forwards the sanitized content to the grading service for assessment.
"""

import asyncio
from app.common.bus import Bus, settings
from app.common.schemas import ReferralPayload, ExtractedPayload
from app.common.base_worker import BaseWorker
from app.logger.db import SupabaseDB

from app.services.extraction.extraction_pipeline import ExtractionPipeline
from app.services.extraction.extractors.regex_extractor import RegexExtractor
from app.services.extraction.sanitizers.new_llm_sanitizer import LLMSanitizer

tag = "[Extraction]"

# Initialize global extraction pipeline with configured extractors and sanitizers
extractor_pipeline = ExtractionPipeline(
    extractors=[
        RegexExtractor(),
    ],
    sanitizers=[
        # NLPSanitizer(),
        # OllamaSanitizer(),
        LLMSanitizer(),
    ],
)

db = SupabaseDB()


async def handle_referral(worker: BaseWorker, data: ReferralPayload):
    """
    Process incoming referral documents through the extraction and sanitization pipeline.
    
    This handler receives referral documents, applies multi-stage sanitization to remove
    PII and sensitive information, logs the process, emits status events, and forwards
    the sanitized content to the grading service.
    """
    print(f"{tag} Got referral: {data.ref_id}", flush=True)

    # Log service entry and publish received event for tracking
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
    
    # Initialize output variables for sanitization results
    sanitized_content = ""
    metadata = {}

    # Step 1: Extract and sanitize sensitive data if content exists
    if data.content and data.content.strip():
        try:
            print(f"{tag} Processing raw text for referral {data.ref_id}", flush=True)
            # Publish sanitizing event to track progress
            await worker.bus.publish(
                settings.q_events,
                {"ref_id": data.ref_id, "step": "sanitizing", "service": "extraction"},
            )
            # Run the extraction pipeline to sanitize content and collect metadata
            sanitized_content, metadata = await extractor_pipeline.run(data.content)
            print(
                f"{tag} Successfully sanitized referral {data.ref_id}. Sanitized content length: {len(sanitized_content)}",
                flush=True,
            )
            # Publish completion event with sanitized results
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
            # Fallback to original content if sanitization fails
            print(f"{tag} Error sanitizing referral {data.ref_id}: {e}", flush=True)
            sanitized_content = data.content
            metadata = {"sanitization_error": str(e)}
    else:
        print(f"{tag} No raw content to process for referral {data.ref_id}", flush=True)

    # Step 2: Build extracted payload with sanitized content for downstream processing
    extracted_payload = ExtractedPayload(
        ref_id=data.ref_id,
        sanitized_content=sanitized_content,
        extracted_metadata=metadata,
        ruleset_id=data.ruleset_id,
        validation_status="ready_for_grading",
    )

    # Step 3: Forward sanitized referral to grading service
    print(f"{tag} Sending referral {data.ref_id} to grading service", flush=True)

    # Persist extraction results to database
    db.record_extraction(data.ref_id, extracted_payload.sanitized_content)

    # Publish to grading queue for LLM-based assessment
    await worker.bus.publish(settings.q_data, extracted_payload.model_dump())

    # Log service exit
    db.leaving_service(tag, data.ref_id)


async def main():
    """
    Initialize and start the extraction service worker.
    
    Sets up the worker to listen for referral documents on the configured queue,
    process them through the extraction pipeline, and forward results to the grading service.
    """
    # Create worker instance with message bus configuration and handler
    worker = BaseWorker(
        bus_class=Bus,
        queue_name=settings.q_referral,
        input_schema=ReferralPayload,
        handler=handle_referral,
        tag=tag,
    )
    # Start worker to begin processing messages
    await worker.run()


if __name__ == "__main__":
    asyncio.run(main())
