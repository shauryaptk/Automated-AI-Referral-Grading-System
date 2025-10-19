# Backend Application

This directory contains the **FastAPI backend server** and all **microservice workers** that power the referral processing pipeline.

## Overview

The backend is built on a **microservice architecture** where independent services communicate asynchronously via RabbitMQ. Each service is responsible for a specific stage of the processing pipeline:

1. **API Gateway** (`api/`) - HTTP endpoints for receiving referrals
2. **Extraction Service** (`services/extraction/`) - Sanitize and extract data
3. **Grading Service** (`services/grading/`) - Apply clinical criteria
4. **Reporting Service** (`services/reporting/`) - Generate summaries

## Architecture

### API Gateway (`api/main.py`)

The FastAPI server provides HTTP endpoints for:

- **`POST /referrals`** - Upload PDF referrals
  - Accepts PDF file and optional `ruleset_id`
  - Extracts text using PDFPlumber
  - Stores PDF in Supabase Storage
  - Publishes to RabbitMQ `Incoming_Referral` queue
  - Returns `ref_id` for tracking
  
- **`GET /referrals/<ref_id>/events`** - Stream processing updates (SSE)
  - Server-Sent Events for real-time progress
  - Listens to `Ref_Process_Events` queue
  - Returns incremental updates (sanitizing, grading, complete)
  
- **`GET /health`** - Service health check

### Message Queues

RabbitMQ queues coordinate the pipeline:

| Queue Name | Purpose | Published By | Consumed By |
|------------|---------|--------------|-------------|
| `Incoming_Referral` | Raw referral text | API | Extraction |
| `Refined_Data` | Sanitized + extracted data | Extraction | Grading |
| `Structured_Data` | Graded results | Grading | Reporting |
| `Report_Data` | Final reports | Reporting | API/Storage |
| `Ref_Process_Events` | Progress updates | All services | API (SSE) |

### Services Directory Structure

```text
services/
├── extraction/
│   ├── worker.py              # Extraction service entry point
│   ├── extraction_pipeline.py # Pipeline orchestration
│   ├── extractors/            # Data extraction modules
│   │   └── regex_extractor.py # Regex-based extraction
│   ├── sanitizers/            # Data sanitization modules
│   │   └── new_llm_sanitizer.py # LLM-based PII removal
│   └── util/
│       └── pdf_processing.py  # PDF utilities
│
├── grading/
│   └── worker.py              # Grading service with LLM
│
└── reporting/
    └── worker.py              # Report generation service
```

## Data Flow

### 1. Referral Submission

```python
# User uploads PDF via Electron app
POST /referrals
  - Extract text from PDF
  - Create ref_id (UUID)
  - Store PDF in Supabase Storage
  - Log request in database
  - Publish ReferralPayload to Incoming_Referral queue
```

**ReferralPayload Schema**:

```python
{
  "ref_id": "uuid",
  "content": "extracted text",
  "ruleset_id": "bariatric_surgery_v1" | None
}
```

### 2. Extraction Service

```python
# Extraction worker processes from Incoming_Referral queue
await extraction_pipeline.run(content)
  ├─ Step 1: RegexExtractor identifies patterns
  └─ Step 2: LLMSanitizer removes PII via LLM
  
# Publishes ExtractedPayload to Refined_Data queue
```

**ExtractedPayload Schema**:

```python
{
  "ref_id": "uuid",
  "sanitized_content": "redacted text",
  "extracted_metadata": {
    "name": "REDACTED",
    "age": 45,
    "bmi": 42.3,
    ...
  },
  "ruleset_id": "bariatric_surgery_v1" | None,
  "validation_status": "ready_for_grading"
}
```

### 3. Grading Service

```python
# Grading worker processes from Refined_Data queue
await process_with_enhanced_llm(payload, ruleset_id)
  ├─ Load ruleset definitions (if provided)
  ├─ Enhance prompt with clinical criteria
  ├─ Send to LLM (OpenAI or Ollama)
  └─ Parse structured grading response
  
# Publishes GradedPayload to Structured_Data queue
# Writes to CSV for backward compatibility
```

**GradedPayload Schema**:

```python
{
  "ref_id": "uuid",
  "graded_content": {
    "reasoning": "Clinical rationale...",
    "grade": "Accept" | "P1" | "P2" | ...,
    "missing_fields": ["field1", "field2"],
    "criteria_met": {...},
    "recommendations": "..."
  },
  "ruleset_id": "bariatric_surgery_v1"
}
```

### 4. Reporting Service

```python
# Reporting worker processes from Structured_Data queue
generate_report(graded_data)
  ├─ Format for human readability
  ├─ Add summary and recommendations
  └─ Store in database
  
# Publishes to Report_Data queue
```

## Shared Components (`common/`)

### Message Bus (`bus.py`)

Abstraction layer for RabbitMQ operations:

```python
bus = Bus()
await bus.start()  # Connect to RabbitMQ

# Publish message
await bus.publish("queue_name", {"key": "value"})

# Consume messages
async def handler(payload):
    print(payload)
    
await bus.consume("queue_name", handler)
```

### LLM Service (`llm_service.py`)

Unified interface for multiple LLM providers:

```python
# Get LLM service based on configuration
llm = get_llm_service(LLMProvider.CLOUD)  # or LLMProvider.LOCAL

# Generate completion
response = await llm.generate(
    prompt="Grade this referral...",
    system_prompt="You are a clinical grader..."
)
```

Supported providers:

- **Cloud (OpenAI)**: GPT-4o-mini for complex reasoning
- **Local (Ollama)**: DeepSeek R1 for privacy-sensitive extraction

### Base Worker (`base_worker.py`)

Abstract base class for all service workers:

```python
class MyWorker(BaseWorker):
    async def handle_message(self, payload):
        # Process message
        pass
        
worker = MyWorker()
await worker.run()  # Start consuming from queue
```

### Schemas (`schemas.py`)

Pydantic models for data validation:

- `ReferralPayload` - Initial referral data
- `ExtractedPayload` - Post-extraction data
- `GradedPayload` - Post-grading results
- `MissingFieldsPayload` - Missing data alerts

### Settings (`settings.py`)

Configuration loaded from environment variables:

```python
from app.common.settings import settings

# RabbitMQ
settings.amqp_url          # "amqp://guest:guest@rabbitmq:5672/"
settings.q_referral        # "Incoming_Referral"

# LLM providers
settings.ollama_url        # "http://ollama:11434"
settings.ollama_model      # "deepseek-r1:1.5b"
settings.openai_api_key    # From env
settings.openai_model      # "gpt-4o-mini"

# Provider selection
settings.sanitization_llm_provider  # "local" or "cloud"
settings.grading_llm_provider       # "local" or "cloud"
```

## Prompts System (`prompts/`)

LLM prompt templates are stored as separate files and loaded dynamically:

```python
from app.prompts.manager import load_prompt_template

# Load template
system_prompt = load_prompt_template("grading_system")
user_prompt = load_prompt_template("grading_user")

# Use with LLM
response = await llm.generate(
    prompt=user_prompt.format(content=referral_text),
    system_prompt=system_prompt
)
```

Template files:

- `grading_system.txt` - System instructions for grading
- `grading_user.txt` - User prompt template
- `extraction_system.txt` - System instructions for extraction
- `sanitization_prompt.txt` - PII removal instructions

## Rulesets System (`rulesets/`)

Clinical grading criteria defined in YAML files:

```yaml
# rulesets/definitions/bariatric_surgery_v1.yaml
id: bariatric_surgery_v1
name: Bariatric Surgery Eligibility
version: "1.0"

criteria:
  - id: bmi_requirement
    name: BMI Threshold
    description: "BMI ≥ 40 or BMI ≥ 35 with comorbidities"
    weight: 0.3
    
  - id: previous_attempts
    name: Weight Loss Attempts
    description: "Documented previous weight loss attempts"
    weight: 0.2
```

Rulesets are loaded and used to enhance prompts:

```python
from app.rulesets.prompt_enhancer import get_enhanced_prompt

enhanced = get_enhanced_prompt(
    base_prompt="Grade this referral...",
    ruleset_id="bariatric_surgery_v1"
)
```

## Database Integration (`logger/`)

Supabase client for logging and storage:

```python
from app.logger.db import SupabaseDB

db = SupabaseDB()

# Create new request
ref_id = db.new_request()

# Log service entry/exit
db.enter_service("[Extraction]", ref_id)
db.leaving_service("[Extraction]", ref_id)

# Record extraction results
db.record_extraction(ref_id, sanitized_content)

# Record grading results
db.record_grading(ref_id, grading_output)
```

Database tables:

- `requests` - Referral processing requests
- `extractions` - Extraction service results
- `gradings` - Grading service results
- `referral_changes` - Audit log of modifications

Storage buckets:

- `referral-pdfs` - Original PDF files organized by `ref_id`

## Running Services

### Development (Local)

```bash
# Start all services with Docker Compose
docker compose up --build

# Run individual service
docker compose exec extraction python -m app.services.extraction.worker

# Run API only
docker compose exec api uvicorn app.api.main:app --reload --host 0.0.0.0 --port 8000
```

### Testing

```bash
# Run all tests
docker compose exec extraction uv run pytest tests/

# Run specific test file
docker compose exec extraction uv run pytest tests/unit/test_api_health.py

# Manual queue test
docker compose exec extraction uv run python scripts/basic_publish.py
```

### Environment Variables

Required in `.env` file:

```bash
# Database
SUPABASE_DB_URL=postgresql://postgres:<PASSWORD>@<HOST>:6543/postgres
SUPABASE_URL=https://<PROJECT>.supabase.co
SUPABASE_KEY=<ANON_KEY>

# LLM Providers
DEEPSEEK_MODEL=deepseek-r1:1.5b
OPENAI_API_KEY=sk-...
OPENAI_MODEL=gpt-4o-mini

# Message Queue
AMQP_URL=amqp://guest:guest@rabbitmq:5672/
```

## API Examples

### Upload Referral

```bash
curl -X POST http://localhost:8000/referrals \
  -F "file=@referral.pdf" \
  -F "ruleset_id=bariatric_surgery_v1"

# Response
{
  "ref_id": "550e8400-e29b-41d4-a716-446655440000",
  "queued": true
}
```

### Stream Processing Updates

```bash
curl -N http://localhost:8000/referrals/550e8400-e29b-41d4-a716-446655440000/events

# Server-Sent Events stream
data: {"ref_id":"550e8400...","step":"received","service":"extraction"}

data: {"ref_id":"550e8400...","step":"sanitizing","service":"extraction"}

data: {"ref_id":"550e8400...","step":"sanitized","service":"extraction","sanitized_content":"..."}

data: {"ref_id":"550e8400...","step":"grading_started","service":"grading"}

data: {"ref_id":"550e8400...","step":"complete","service":"grading","llm_output":{...}}
```

### Health Check

```bash
curl http://localhost:8000/health

# Response
{
  "status": "ok"
}
```

## Error Handling

All services implement robust error handling:

1. **Message Acknowledgment**: Messages are only ACKed after successful processing
2. **Retry Logic**: Failed messages are requeued (configurable)
3. **Dead Letter Queues**: Persistent failures moved to DLQ (future enhancement)
4. **Logging**: All errors logged to console and database
5. **Graceful Degradation**: Services continue operating if optional dependencies fail

## Performance Considerations

- **Async I/O**: All services use `asyncio` for non-blocking operations
- **Connection Pooling**: RabbitMQ connections reused across messages
- **Streaming**: Large responses streamed via SSE instead of buffering
- **LLM Caching**: Ollama keeps models loaded for 5 minutes
- **PDF Storage**: Files stored in Supabase Storage, not database

## Security

- **API Validation**: All inputs validated with Pydantic
- **CORS**: Configured to allow Electron app origin
- **File Type Validation**: Only PDF files accepted
- **Path Traversal Protection**: Temporary files use UUID names
- **PII Sanitization**: LLM removes sensitive data before grading
- **Database Security**: Supabase RLS policies (row-level security)

## Future Enhancements

- [ ] Authentication & authorization (JWT tokens)
- [ ] Rate limiting for API endpoints
- [ ] Dead letter queue for failed messages
- [ ] Horizontal scaling of worker services
- [ ] Caching layer (Redis) for frequent queries
- [ ] Webhook support for async notifications
- [ ] Batch processing endpoints
- [ ] GraphQL API option
