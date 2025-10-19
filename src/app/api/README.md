# API Gateway

This directory contains the **FastAPI REST API** that serves as the main entry point for the referral processing system. The API handles PDF uploads, initiates processing, and streams real-time updates to clients.

## Overview

The API Gateway provides:

- **HTTP Endpoints** - RESTful API for referral submission
- **File Upload** - PDF document acceptance and validation
- **Processing Initiation** - Queue message publishing to RabbitMQ
- **Real-Time Streaming** - Server-Sent Events (SSE) for progress updates
- **Database Integration** - Request logging and PDF storage
- **CORS Support** - Cross-origin requests for Electron app

## Architecture

```text
┌─────────────────────────────────────────┐
│          Client Request                  │
│  (Electron App / curl / Browser)        │
└────────────────┬────────────────────────┘
                 │ HTTP POST/GET
                 ▼
        ┌────────────────┐
        │   FastAPI      │
        │   API Gateway  │ ← main.py
        └────────┬───────┘
                 │
    ┌────────────┼────────────┐
    │            │            │
    ▼            ▼            ▼
┌────────┐  ┌────────┐  ┌────────┐
│RabbitMQ│  │Supabase│  │ SSE    │
│ Queue  │  │Database│  │Stream  │
└────────┘  └────────┘  └────────┘
```

## File Structure

```text
api/
├── __init__.py
└── main.py          # FastAPI application and routes
```

## FastAPI Application

### Initialization

```python
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

app = FastAPI(title="Referral Processing API")

# Enable CORS for Electron app
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)
```

### Dependency Injection

```python
async def get_bus():
    """Provide RabbitMQ bus instance to routes"""
    bus = Bus()
    await bus.start()
    try:
        yield bus
    finally:
        await bus.close()
```

## API Endpoints

### Health Check

**`GET /health`**

Simple health check endpoint to verify API is running.

**Request**:
```bash
curl http://localhost:8000/health
```

**Response**:
```json
{
  "status": "ok"
}
```

**Status Codes**:
- `200 OK` - API is healthy

**Use Cases**:
- Container health checks
- Load balancer probes
- Monitoring systems
- Pre-deployment verification

---

### Submit Referral

**`POST /referrals`**

Upload PDF referral for processing.

**Parameters**:

| Parameter | Type | Location | Required | Description |
|-----------|------|----------|----------|-------------|
| `file` | File | Form | Yes | PDF file to process |
| `ruleset_id` | String | Form | No | Clinical ruleset to apply |
| `stream` | Boolean | Query | No | Enable SSE streaming |

**Request (Standard)**:
```bash
curl -X POST http://localhost:8000/referrals \
  -F "file=@referral.pdf" \
  -F "ruleset_id=bariatric_surgery_v1"
```

**Response (Standard)**:
```json
{
  "ref_id": "550e8400-e29b-41d4-a716-446655440000",
  "queued": true
}
```

**Request (Streaming)**:
```bash
curl -N http://localhost:8000/referrals?stream=true \
  -F "file=@referral.pdf" \
  -H "Accept: text/event-stream"
```

**Response (Streaming SSE)**:
```text
data: {"ref_id":"550e8400...","step":"queued","service":"api"}

data: {"ref_id":"550e8400...","step":"received","service":"extraction"}

data: {"ref_id":"550e8400...","step":"sanitizing","service":"extraction"}

data: {"ref_id":"550e8400...","step":"sanitized","service":"extraction","sanitized_content":"..."}

data: {"ref_id":"550e8400...","step":"grading_started","service":"grading"}

data: {"ref_id":"550e8400...","step":"complete","service":"grading","llm_output":{...}}

data: {"ref_id":"550e8400...","step":"completed","service":"api"}
```

**Status Codes**:
- `200 OK` - Successfully queued or streaming
- `400 Bad Request` - Invalid file type or missing file
- `422 Unprocessable Entity` - No text extracted from PDF
- `500 Internal Server Error` - Server-side error

**Processing Flow**:

1. **Validate File** - Check content type is PDF
2. **Extract Text** - Use PDFPlumber to extract text
3. **Create Request** - Generate UUID and database record
4. **Store PDF** - Upload to Supabase Storage (optional)
5. **Publish Message** - Send to RabbitMQ `Incoming_Referral` queue
6. **Return Response** - Either immediate JSON or SSE stream

**Error Handling**:

```python
# Invalid file type
if file.content_type not in ("application/pdf", "application/octet-stream"):
    raise HTTPException(status_code=400, detail="Only PDF files are accepted")

# No text extracted
if not text.strip():
    raise HTTPException(status_code=422, detail="No text extracted from PDF")

# Processing error
except Exception as e:
    raise HTTPException(status_code=500, detail=str(e))
```

---

### Stream Processing Events

**`GET /referrals/<ref_id>/events`**

Stream real-time processing updates for a specific referral.

**Parameters**:

| Parameter | Type | Location | Required | Description |
|-----------|------|----------|----------|-------------|
| `ref_id` | UUID | Path | Yes | Referral identifier |

**Request**:
```bash
curl -N http://localhost:8000/referrals/550e8400-e29b-41d4-a716-446655440000/events
```

**Response (SSE Stream)**:
```text
data: {"ref_id":"550e8400...","step":"received","service":"extraction"}

data: {"ref_id":"550e8400...","step":"sanitizing","service":"extraction"}

data: {"ref_id":"550e8400...","step":"sanitized","service":"extraction","sanitized_content":"...","extracted_metadata":{...}}

data: {"ref_id":"550e8400...","step":"grading_started","service":"grading"}

data: {"ref_id":"550e8400...","step":"complete","service":"grading","llm_output":{...}}

data: {"ref_id":"550e8400...","step":"completed","service":"api","sanitized_content":"...","extracted_metadata":{...},"llm_output":{...}}
```

**Event Types**:

| Step | Service | Description | Data Included |
|------|---------|-------------|---------------|
| `queued` | api | Initial queue | - |
| `received` | extraction | Extraction started | - |
| `sanitizing` | extraction | Sanitizing PII | - |
| `sanitized` | extraction | Sanitization complete | sanitized_content, extracted_metadata |
| `grading_started` | grading | Grading initiated | - |
| `complete` | grading | Grading finished | llm_output |
| `reporting_completed` | reporting | Report generated | - |
| `completed` | api | All processing done | All data |

**Status Codes**:
- `200 OK` - Streaming events
- `500 Internal Server Error` - Connection error

**Timeout**: 60 seconds per event (configurable)

**Connection Handling**:
- Client disconnects gracefully close connections
- Errors in event handlers are silently ignored
- Consumer task is properly cleaned up

---

## Server-Sent Events (SSE)

### What is SSE?

Server-Sent Events enable the server to push updates to clients over HTTP. Unlike WebSockets, SSE:

- Uses standard HTTP
- Automatically reconnects on disconnect
- Simpler to implement
- Works well for one-way server→client communication

### SSE Format

```text
data: {"key": "value"}\n\n
```

Each event is:
1. Prefixed with `data: `
2. Followed by JSON payload
3. Terminated with double newline `\n\n`

### Client Implementation

**JavaScript**:
```javascript
const eventSource = new EventSource(
  'http://localhost:8000/referrals/550e8400.../events'
);

eventSource.onmessage = (event) => {
  const data = JSON.parse(event.data);
  console.log(`Step: ${data.step}, Service: ${data.service}`);
  
  if (data.step === 'completed') {
    eventSource.close();
  }
};

eventSource.onerror = (error) => {
  console.error('SSE error:', error);
  eventSource.close();
};
```

**Python**:
```python
import requests

response = requests.get(
    'http://localhost:8000/referrals/550e8400.../events',
    stream=True
)

for line in response.iter_lines():
    if line and line.startswith(b'data: '):
        data = json.loads(line[6:])  # Skip 'data: ' prefix
        print(f"Event: {data}")
```

**curl**:
```bash
curl -N http://localhost:8000/referrals/550e8400.../events
```

---

## Data Models

### ReferralPayload

```python
class ReferralPayload(BaseModel):
    ref_id: str              # UUID
    content: str             # Extracted text
    ruleset_id: str | None   # Optional ruleset
```

### Request Record

**Database Table**: `requests`

```python
{
    "id": "550e8400-e29b-41d4-a716-446655440000",
    "created_at": "2025-10-19T10:30:00Z",
    "filename": "David Kumar Document.pdf",
    "storage_path": "550e8400.../David Kumar Document.pdf",
    "status": "queued"
}
```

---

## PDF Processing

### Text Extraction

```python
from app.services.extraction.util.pdf_processing import extract_pdf_text

# Extract text from PDF
text = extract_pdf_text(pdf_path)

# Returns: String of extracted text
# Raises: Exception if extraction fails
```

**Supported PDFs**:
- Text-based PDFs (preferred)
- Image-based PDFs with OCR (if configured)
- Multi-page documents
- Various PDF versions

**Limitations**:
- Complex layouts may have formatting issues
- Scanned documents require OCR
- Very large files may be slow

### Storage Upload

```python
# Upload to Supabase Storage
storage_path = f"{ref_id}/{original_filename}"

db.client.storage.from_("referral-pdfs").upload(
    path=storage_path,
    file=pdf_bytes,
    file_options={"content-type": "application/pdf"}
)
```

**Storage Structure**:
```text
referral-pdfs/
  └── 550e8400-e29b-41d4-a716-446655440000/
      └── David Kumar Document.pdf
```

---

## CORS Configuration

Allows cross-origin requests from Electron app:

```python
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],          # All origins (restrictive in production)
    allow_credentials=True,       # Allow cookies
    allow_methods=["*"],          # All HTTP methods
    allow_headers=["*"],          # All headers
)
```

**Production Configuration**:
```python
allow_origins=[
    "http://localhost:3001",      # Electron dev
    "file://",                     # Electron prod
    "https://yourdomain.com"      # Web frontend
]
```

---

## Running the API

### Development Mode

```bash
# Start with Docker Compose
docker compose up api

# Or run directly
uvicorn app.api.main:app --reload --host 0.0.0.0 --port 8000
```

**Features**:
- Auto-reload on code changes
- Debug logging
- Dev tools enabled

### Production Mode

```bash
# Using Gunicorn with Uvicorn workers
gunicorn app.api.main:app \
  --workers 4 \
  --worker-class uvicorn.workers.UvicornWorker \
  --bind 0.0.0.0:8000
```

**Configuration**:
- Multiple workers for concurrency
- Proper logging configuration
- Error handling and monitoring
- Rate limiting (add middleware)

---

## Testing

### Manual Testing

```bash
# Health check
curl http://localhost:8000/health

# Upload PDF
curl -X POST http://localhost:8000/referrals \
  -F "file=@referral-data/test.pdf" \
  -F "ruleset_id=bariatric_surgery_v1"

# Stream events
curl -N http://localhost:8000/referrals/<ref_id>/events
```

### Unit Tests

```python
import pytest
from fastapi.testclient import TestClient
from app.api.main import app

client = TestClient(app)

def test_health_endpoint():
    response = client.get("/health")
    assert response.status_code == 200
    assert response.json() == {"status": "ok"}

def test_upload_referral():
    with open("test.pdf", "rb") as f:
        response = client.post(
            "/referrals",
            files={"file": ("test.pdf", f, "application/pdf")},
            data={"ruleset_id": "bariatric_surgery_v1"}
        )
    assert response.status_code == 200
    assert "ref_id" in response.json()
```

### Integration Tests

```bash
# Run with pytest
pytest tests/integration/test_api.py -v

# Or with coverage
pytest tests/integration/test_api.py --cov=app.api
```

---

## Monitoring

### Logging

```python
import logging

logger = logging.getLogger(__name__)

@app.post("/referrals")
async def create_referral(...):
    logger.info(f"Received referral upload: {file.filename}")
    # ...
    logger.debug(f"Extracted {len(text)} characters")
```

### Metrics

Track these metrics:

- Request count by endpoint
- Response times
- Error rates
- Active SSE connections
- Queue publish success/failure
- PDF processing times

### Health Monitoring

```bash
# Simple uptime check
while true; do
  curl -f http://localhost:8000/health || echo "API down!"
  sleep 30
done
```

---

## Error Handling

### Global Exception Handler

```python
@app.exception_handler(Exception)
async def global_exception_handler(request, exc):
    logger.error(f"Unhandled exception: {exc}")
    return JSONResponse(
        status_code=500,
        content={"detail": "Internal server error"}
    )
```

### Validation Errors

```python
@app.exception_handler(RequestValidationError)
async def validation_exception_handler(request, exc):
    return JSONResponse(
        status_code=422,
        content={"detail": exc.errors()}
    )
```

---

## Security Considerations

1. **File Upload Validation** - Check file type and size
2. **Path Traversal Prevention** - Use UUID for temporary files
3. **Resource Limits** - Max file size, timeout limits
4. **CORS Restrictions** - Configure allowed origins in production
5. **Rate Limiting** - Prevent abuse (add middleware)
6. **Authentication** - Add API key or JWT in production
7. **Input Sanitization** - Validate all user inputs

---

## Performance Optimization

1. **Async Operations** - All I/O is non-blocking
2. **Connection Pooling** - Reuse database and RabbitMQ connections
3. **Streaming** - Process large files without loading fully into memory
4. **Temporary File Cleanup** - Delete uploaded PDFs after extraction
5. **Efficient Serialization** - Use `orjson` for fast JSON encoding

---

## Future Enhancements

- [ ] Add authentication and authorization
- [ ] Implement rate limiting middleware
- [ ] Add request/response caching
- [ ] Create OpenAPI schema documentation
- [ ] Add WebSocket support as SSE alternative
- [ ] Implement batch upload endpoint
- [ ] Add referral status query endpoint
- [ ] Create admin endpoints for monitoring
- [ ] Add GraphQL API option
- [ ] Implement API versioning (v1, v2, etc.)
