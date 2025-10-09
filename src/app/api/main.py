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

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


async def get_bus():
    bus = Bus()
    await bus.start()
    try:
        yield bus
    finally:
        await bus.close()


@app.get("/health")
async def health():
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
    if file.content_type not in ("application/pdf", "application/octet-stream"):
        raise HTTPException(status_code=400, detail="Only PDF files are accepted")

    # Prepare PDF -> text
    temp_dir = Path(os.getenv("UPLOAD_TMP_DIR", "/tmp"))
    temp_dir.mkdir(parents=True, exist_ok=True)
    temp_path = temp_dir / f"referral-{uuid.uuid4()}.pdf"

    try:
        content_bytes = await file.read()
        temp_path.write_bytes(content_bytes)
        text = extract_pdf_text(temp_path)
        if not text.strip():
            raise HTTPException(status_code=422, detail="No text extracted from PDF")
    except HTTPException:
        # rethrow
        raise
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))
    finally:
        try:
            if temp_path.exists():
                temp_path.unlink()
        except Exception:
            pass

    db = SupabaseDB()
    ref_id = db.new_request()
    
    # Upload PDF to Supabase Storage
    original_filename = file.filename or f"referral-{ref_id}.pdf"
    storage_path = f"{ref_id}/{original_filename}"
    
    try:
        storage_response = db.client.storage.from_("referral-pdfs").upload(
            path=storage_path,
            file=content_bytes,
            file_options={"content-type": "application/pdf"}
        )
        
        # Update request record with PDF metadata
        db.client.table("requests").update({
            "filename": original_filename,
            "storage_path": storage_path,
            "status": "queued"
        }).eq("id", ref_id).execute()
        
    except Exception as e:
        print(f"Warning: Failed to upload PDF to storage: {e}", flush=True)
        # Continue processing even if storage fails
    
    payload = ReferralPayload(ref_id=ref_id, content=text, ruleset_id=ruleset_id)

    accept_header = request.headers.get("accept", "")
    want_stream = bool(
        stream or (stream_form is True) or ("text/event-stream" in accept_header)
    )

    if not want_stream:
        try:
            await bus.publish(settings.q_referral, payload.model_dump())
            return JSONResponse({"ref_id": ref_id, "queued": True})
        except Exception as e:
            raise HTTPException(status_code=500, detail=str(e))

    async def event_generator():
        local_bus = Bus()
        await local_bus.start()

        send_queue: asyncio.Queue[str] = asyncio.Queue()
        done = asyncio.Event()

        # Track latest payloads to assemble a final result
        state = {
            "sanitized_content": None,
            "extracted_metadata": None,
            "llm_output": None,
        }

        def make_handler():
            async def _handler(event_payload):
                try:
                    if (
                        isinstance(event_payload, dict)
                        and event_payload.get("ref_id") == ref_id
                    ):
                        # Forward event
                        await send_queue.put(
                            f"data: {orjson.dumps(event_payload).decode()}\n\n"
                        )
                        # Capture interesting fields for final aggregation
                        if event_payload.get("step") == "sanitized":
                            state["sanitized_content"] = event_payload.get(
                                "sanitized_content"
                            )
                            state["extracted_metadata"] = event_payload.get(
                                "extracted_metadata"
                            )
                        if event_payload.get("step") == "grading_completed":
                            state["llm_output"] = event_payload.get("llm_output")
                        # Stop on terminal step
                        if event_payload.get("step") in {"reporting_completed"}:
                            # Emit a synthesized final result event with latest known data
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
                            done.set()
                except Exception:
                    # ignore push errors
                    pass

            return _handler

        consumer_task = asyncio.create_task(
            local_bus.consume(settings.q_events, make_handler())
        )

        # Emit initial queued event before publishing to avoid race
        await send_queue.put(
            f"data: {orjson.dumps({
                'ref_id': ref_id,
                'step': 'queued',
                'service': 'api',
            }).decode()}\n\n"
        )

        # Publish to pipeline
        await local_bus.publish(settings.q_referral, payload.model_dump())

        try:
            # Stream until terminal event
            while not done.is_set():
                try:
                    line = await asyncio.wait_for(send_queue.get(), timeout=60)
                    yield line
                except asyncio.TimeoutError:
                    # keep-alive comment to prevent proxies from closing the connection
                    yield ": keep-alive\n\n"
            # Drain any remaining queued items quickly
            while not send_queue.empty():
                yield await send_queue.get()
        finally:
            consumer_task.cancel()
            try:
                await local_bus.close()
            except Exception:
                pass

    return StreamingResponse(event_generator(), media_type="text/event-stream")


@app.get("/referrals/{ref_id}/pdf")
async def get_referral_pdf(ref_id: str):
    """Get the PDF file signed URL for a specific referral"""
    try:
        db = SupabaseDB()
        
        # Get storage path from database
        result = db.client.table("requests").select("storage_path, filename").eq("id", ref_id).execute()
        
        if not result.data or len(result.data) == 0:
            raise HTTPException(status_code=404, detail="Referral not found")
        
        storage_path = result.data[0].get("storage_path")
        filename = result.data[0].get("filename")
        
        if not storage_path:
            raise HTTPException(status_code=404, detail="PDF not available for this referral")
        
        # Get signed URL (valid for 1 hour)
        signed_url_response = db.client.storage.from_("referral-pdfs").create_signed_url(
            path=storage_path,
            expires_in=3600
        )
        
        if not signed_url_response:
            raise HTTPException(status_code=500, detail="Failed to generate signed URL")
        
        signed_url = signed_url_response.get("signedURL") or signed_url_response.get("signedUrl")
        
        if not signed_url:
            raise HTTPException(status_code=500, detail="Failed to generate signed URL")
        
        return JSONResponse({
            "signed_url": signed_url,
            "filename": filename,
            "expires_in": 3600
        })
        
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


@app.get("/referrals/{ref_id}/events")
async def stream_referral_events(ref_id: str):
    async def event_generator():
        bus = Bus()
        await bus.start()

        queue_name = settings.q_events

        def make_handler(push):
            async def _handler(payload):
                if isinstance(payload, dict) and payload.get("ref_id") == ref_id:
                    await push(payload)

            return _handler

        queue_tasks = []

        async def push_event(event):
            yield_line = f"data: {orjson.dumps(event).decode()}\n\n"
            await send_queue.put(yield_line)

        send_queue = asyncio.Queue()

        handler = make_handler(push_event)
        queue_tasks.append(asyncio.create_task(bus.consume(queue_name, handler)))

        try:
            while True:
                line = await send_queue.get()
                yield line
        finally:
            for t in queue_tasks:
                t.cancel()
            await bus.close()

    return StreamingResponse(event_generator(), media_type="text/event-stream")
