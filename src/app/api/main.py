"""
FastAPI application for referral processing and real-time event streaming.

This module implements the REST API for the referral processing system, providing endpoints
for uploading and processing referral documents, streaming real-time processing events, and
retrieving stored PDF files.

The API serves as the entry point to the referral processing pipeline, handling file uploads,
initiating processing workflows, and providing real-time feedback to clients.
"""

import asyncio
import os
import uuid
from pathlib import Path
import orjson
from fastapi import (
    FastAPI,
    UploadFile,
    File,
    HTTPException,
    Depends,
    Query,
    Form,
    Request,
)
from fastapi.responses import JSONResponse
from fastapi.middleware.cors import CORSMiddleware
from starlette.responses import StreamingResponse

from app.common.bus import Bus, settings
from app.common.schemas import ReferralPayload
from app.logger.db import SupabaseDB
from app.services.extraction.util.pdf_processing import extract_pdf_text

app = FastAPI(title="Referral Processing API")

# Enable CORS for all origins to support web clients
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


async def get_bus():
    """
    Dependency injection for message bus with automatic cleanup.
    
    Creates a message bus instance for publishing to processing queues,
    yields it to the endpoint, and ensures proper cleanup on completion.
    """
    # Initialize message bus connection
    bus = Bus()
    await bus.start()
    try:
        yield bus
    finally:
        # Ensure bus is closed even if endpoint errors
        await bus.close()


@app.get("/health")
async def health():
    """Simple health check endpoint returning service status."""
    return {"status": "ok"}


@app.post("/referrals")
async def create_referral(
    request: Request,
    file: UploadFile = File(...),
    ruleset_id: str | None = None,
    stream: bool = Query(False),
    stream_form: bool | None = Form(None),
    bus: Bus = Depends(get_bus),
):
    """
    Upload and process a referral PDF with optional real-time streaming.
    
    Accepts a PDF file, extracts text content, stores the file in Supabase, creates a
    referral record, and initiates processing through the pipeline. Supports both
    standard JSON response and server-sent events (SSE) streaming for real-time updates.
    """
    # Validate file type is PDF
    if file.content_type not in ("application/pdf", "application/octet-stream"):
        raise HTTPException(status_code=400, detail="Only PDF files are accepted")

    # Set up temporary storage for PDF processing
    temp_dir = Path(os.getenv("UPLOAD_TMP_DIR", "/tmp"))
    temp_dir.mkdir(parents=True, exist_ok=True)
    temp_path = temp_dir / f"referral-{uuid.uuid4()}.pdf"

    try:
        # Read and save PDF to temporary location
        content_bytes = await file.read()
        temp_path.write_bytes(content_bytes)
        
        # Extract text content from PDF
        text = extract_pdf_text(temp_path)
        if not text.strip():
            raise HTTPException(status_code=422, detail="No text extracted from PDF")
    except HTTPException:
        # Re-raise HTTP exceptions as-is
        raise
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))
    finally:
        # Clean up temporary file
        try:
            if temp_path.exists():
                temp_path.unlink()
        except Exception:
            pass

    # Create new referral record in database
    db = SupabaseDB()
    ref_id = db.new_request()
    
    # Store PDF in Supabase storage for later retrieval
    original_filename = file.filename or f"referral-{ref_id}.pdf"
    storage_path = f"{ref_id}/{original_filename}"
    
    try:
        storage_response = db.client.storage.from_("referral-pdfs").upload(
            path=storage_path,
            file=content_bytes,
            file_options={"content-type": "application/pdf"}
        )
        
        # Update database record with PDF metadata
        db.client.table("requests").update({
            "filename": original_filename,
            "storage_path": storage_path,
            "status": "queued"
        }).eq("id", ref_id).execute()
        
    except Exception as e:
        print(f"Warning: Failed to upload PDF to storage: {e}", flush=True)
        # Continue processing even if storage upload fails
    
    # Create payload for processing pipeline
    payload = ReferralPayload(ref_id=ref_id, content=text, ruleset_id=ruleset_id)

    # Determine if client wants streaming response based on multiple indicators
    accept_header = request.headers.get("accept", "")
    want_stream = bool(
        stream or (stream_form is True) or ("text/event-stream" in accept_header)
    )

    # Non-streaming mode: publish and return immediately
    if not want_stream:
        try:
            await bus.publish(settings.q_referral, payload.model_dump())
            return JSONResponse({"ref_id": ref_id, "queued": True})
        except Exception as e:
            raise HTTPException(status_code=500, detail=str(e))

    # Streaming mode: set up SSE event generator
    async def event_generator():
        """Generate server-sent events for real-time processing updates."""
        # Create dedicated bus for event consumption
        local_bus = Bus()
        await local_bus.start()

        send_queue: asyncio.Queue[str] = asyncio.Queue()
        done = asyncio.Event()

        # Track latest data from each processing stage for final aggregation
        state = {
            "sanitized_content": None,
            "extracted_metadata": None,
            "llm_output": None,
        }

        def make_handler():
            """Create event handler that filters and forwards events for this referral."""
            async def _handler(event_payload):
                try:
                    # Only process events for this specific referral
                    if (
                        isinstance(event_payload, dict)
                        and event_payload.get("ref_id") == ref_id
                    ):
                        # Forward event to client as SSE
                        await send_queue.put(
                            f"data: {orjson.dumps(event_payload).decode()}\n\n"
                        )
                        # Capture key data from processing stages
                        if event_payload.get("step") == "sanitized":
                            state["sanitized_content"] = event_payload.get(
                                "sanitized_content"
                            )
                            state["extracted_metadata"] = event_payload.get(
                                "extracted_metadata"
                            )
                        if event_payload.get("step") == "grading_completed":
                            state["llm_output"] = event_payload.get("llm_output")
                        # Detect terminal event and send final aggregated result
                        if event_payload.get("step") in {"reporting_completed"}:
                            # Emit synthesized final event with all collected data
                            final_event = {
                                "ref_id": ref_id,
                                "step": "completed",
                                "service": "api",
                                "sanitized_content": state["sanitized_content"],
                                "extracted_metadata": state["extracted_metadata"],
                                "llm_output": state["llm_output"],
                            }
                            await send_queue.put(
                                f"data: {orjson.dumps(final_event).decode()}\n\n"
                            )
                            # Signal completion to stop streaming
                            done.set()
                except Exception:
                    # Silently ignore errors to prevent stream interruption
                    pass

            return _handler

        # Start consuming events from the event queue
        consumer_task = asyncio.create_task(
            local_bus.consume(settings.q_events, make_handler())
        )

        # Send initial queued event before publishing to avoid race condition
        await send_queue.put(
            f"data: {orjson.dumps({
                'ref_id': ref_id,
                'step': 'queued',
                'service': 'api',
            }).decode()}\n\n"
        )

        # Publish referral to processing pipeline
        await local_bus.publish(settings.q_referral, payload.model_dump())

        try:
            # Stream events to client until completion
            while not done.is_set():
                try:
                    # Wait for next event with timeout
                    line = await asyncio.wait_for(send_queue.get(), timeout=60)
                    yield line
                except asyncio.TimeoutError:
                    # Send keep-alive to prevent connection timeout
                    yield ": keep-alive\n\n"
            # Drain any remaining queued events after completion
            while not send_queue.empty():
                yield await send_queue.get()
        finally:
            # Clean up consumer task and bus connection
            consumer_task.cancel()
            try:
                await local_bus.close()
            except Exception:
                pass

    return StreamingResponse(event_generator(), media_type="text/event-stream")


@app.get("/referrals/{ref_id}/pdf")
async def get_referral_pdf(ref_id: str):
    """
    Retrieve a signed URL for downloading the original referral PDF.
    
    Looks up the stored PDF path for the given referral ID and generates a
    time-limited signed URL for secure access to the file in Supabase storage.
    """
    try:
        db = SupabaseDB()
        
        # Query database for PDF storage information
        result = db.client.table("requests").select("storage_path, filename").eq("id", ref_id).execute()
        
        if not result.data or len(result.data) == 0:
            raise HTTPException(status_code=404, detail="Referral not found")
        
        storage_path = result.data[0].get("storage_path")
        filename = result.data[0].get("filename")
        
        if not storage_path:
            raise HTTPException(status_code=404, detail="PDF not available for this referral")
        
        # Generate time-limited signed URL for secure access (1 hour expiry)
        signed_url_response = db.client.storage.from_("referral-pdfs").create_signed_url(
            path=storage_path,
            expires_in=3600
        )
        
        if not signed_url_response:
            raise HTTPException(status_code=500, detail="Failed to generate signed URL")
        
        # Extract signed URL from response (handle different key formats)
        signed_url = signed_url_response.get("signedURL") or signed_url_response.get("signedUrl")
        
        if not signed_url:
            raise HTTPException(status_code=500, detail="Failed to generate signed URL")
        
        return JSONResponse({
            "signed_url": signed_url,
            "filename": filename,
            "expires_in": 3600
        })
        
    except HTTPException:
        # Re-raise HTTP exceptions as-is
        raise
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


@app.get("/referrals/{ref_id}/events")
async def stream_referral_events(ref_id: str):
    """
    Stream real-time processing events for a specific referral via server-sent events.
    
    Opens an SSE connection and streams all events related to the specified referral
    as they occur during processing. Useful for monitoring ongoing or completed referrals.
    """
    async def event_generator():
        """Generate filtered event stream for the specified referral."""
        # Create dedicated bus for event consumption
        bus = Bus()
        await bus.start()

        queue_name = settings.q_events

        def make_handler(push):
            """Create handler that filters events and pushes to output queue."""
            async def _handler(payload):
                # Only forward events matching the requested referral ID
                if isinstance(payload, dict) and payload.get("ref_id") == ref_id:
                    await push(payload)

            return _handler

        queue_tasks = []

        async def push_event(event):
            """Format and queue event for SSE output."""
            yield_line = f"data: {orjson.dumps(event).decode()}\n\n"
            await send_queue.put(yield_line)

        send_queue = asyncio.Queue()

        handler = make_handler(push_event)
        # Start consuming events from the event queue
        queue_tasks.append(asyncio.create_task(bus.consume(queue_name, handler)))

        try:
            # Stream events indefinitely until client disconnects
            while True:
                line = await send_queue.get()
                yield line
        finally:
            # Clean up consumer tasks and bus connection
            for t in queue_tasks:
                t.cancel()
            await bus.close()

    return StreamingResponse(event_generator(), media_type="text/event-stream")
