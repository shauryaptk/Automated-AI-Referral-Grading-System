# API Gateway

FastAPI REST API for PDF uploads, referral processing, and real-time progress streaming.

## Endpoints

### `GET /health`
Health check endpoint.

```bash
curl http://localhost:8000/health
# Response: {"status": "ok"}
```

### `POST /referrals`
Upload PDF for processing.

```bash
# Standard submission
curl -X POST http://localhost:8000/referrals \
  -F "file=@referral.pdf" \
  -F "ruleset_id=bariatric_surgery_v1"

# With streaming
curl -N http://localhost:8000/referrals?stream=true \
  -F "file=@referral.pdf" \
  -H "Accept: text/event-stream"
```

**Parameters:**
- `file` - PDF file (required)
- `ruleset_id` - Clinical ruleset (optional)
- `stream` - Enable SSE streaming (query param)

**Response:**
```json
{"ref_id": "550e8400...", "queued": true}
```

### `GET /referrals/<ref_id>/events`
Stream processing updates via Server-Sent Events.

```bash
curl -N http://localhost:8000/referrals/550e8400.../events
```

**Event types:**
- `queued` - Initial submission
- `received` - Extraction started
- `sanitizing` - PII removal in progress
- `sanitized` - Extraction complete
- `grading_started` - Grading initiated
- `complete` - Grading finished
- `completed` - All processing done

## Server-Sent Events (SSE)

SSE enables real-time server-to-client updates over HTTP.

**Client example (JavaScript):**
```javascript
const eventSource = new EventSource('/referrals/550e8400.../events');
eventSource.onmessage = (event) => {
  const data = JSON.parse(event.data);
  console.log(`${data.step}: ${data.service}`);
};
```

## Running the API

```bash
# Development
docker compose up api

# Production
uvicorn app.api.main:app --host 0.0.0.0 --port 8000
```

## Testing

```bash
# Health check
curl http://localhost:8000/health

# Upload PDF
curl -X POST http://localhost:8000/referrals \
  -F "file=@test.pdf"

# Stream events
curl -N http://localhost:8000/referrals/<ref_id>/events
```
