# Processing Pipeline Services

This directory contains the **microservice workers** that form the core processing pipeline for referral grading. Each service operates independently, consuming messages from RabbitMQ queues and publishing results to downstream services.

## Pipeline Overview

```text
┌─────────────────┐
│   API Gateway   │ Receives PDF, extracts text
└────────┬────────┘
         │ Publishes: ReferralPayload
         ▼
  [Incoming_Referral Queue]
         │
         ▼
┌─────────────────┐
│   Extraction    │ Sanitizes PII, extracts metadata
│    Service      │
└────────┬────────┘
         │ Publishes: ExtractedPayload
         ▼
  [Refined_Data Queue]
         │
         ▼
┌─────────────────┐
│    Grading      │ Applies clinical criteria via LLM
│    Service      │
└────────┬────────┘
         │ Publishes: GradedPayload
         ▼
  [Structured_Data Queue]
         │
         ▼
┌─────────────────┐
│   Reporting     │ Generates human-readable reports
│    Service      │
└────────┬────────┘
         │ Publishes: ReportPayload
         ▼
  [Report_Data Queue]
         │
         └──> Database & Client
```

## Service Architecture

### Extraction Service

**Location**: `extraction/`

**Purpose**: Sanitize sensitive patient information and extract structured metadata from raw referral text.

**Key Components**:

```text
extraction/
├── worker.py                   # Service entry point
├── extraction_pipeline.py      # Pipeline orchestration
├── extractors/                 # Data extraction modules
│   └── regex_extractor.py     # Pattern-based extraction
├── sanitizers/                 # Data sanitization modules
│   └── new_llm_sanitizer.py   # LLM-based PII removal
├── util/
│   └── pdf_processing.py      # PDF text extraction
└── README.md                   # Detailed extraction docs
```

**Workflow**:

1. **Consume** from `Incoming_Referral` queue
2. **Extract** patient data using regex patterns
3. **Sanitize** PII (names, addresses, identifiers) via LLM
4. **Validate** extracted metadata completeness
5. **Publish** to `Refined_Data` queue

**Input** (`ReferralPayload`):

```python
{
  "ref_id": "uuid",
  "content": "Full referral text with PII...",
  "ruleset_id": "bariatric_surgery_v1" | None
}
```

**Output** (`ExtractedPayload`):

```python
{
  "ref_id": "uuid",
  "sanitized_content": "REDACTED text...",
  "extracted_metadata": {
    "name": "REDACTED",
    "age": 45,
    "gender": "Female",
    "bmi": 42.3,
    "weight": 120.5,
    "height": 168,
    "comorbidities": ["Type 2 Diabetes", "Hypertension"],
    "medications": ["Metformin", "Lisinopril"],
    "smoking_status": "Non-smoker",
    "previous_weight_loss_attempts": true
  },
  "ruleset_id": "bariatric_surgery_v1",
  "validation_status": "ready_for_grading"
}
```

**Key Features**:

- **Privacy-First**: Uses local LLM (Ollama) for sanitization to keep PII on-premises
- **Extensible Extractors**: Modular extractor system (Regex, NLP, custom)
- **Error Recovery**: Falls back to unsanitized content if sanitization fails
- **Progress Events**: Emits `sanitizing` and `sanitized` events

**Configuration**:

```python
# In settings.py
sanitization_llm_provider = "local"  # Use Ollama for privacy
ollama_model = "deepseek-r1:1.5b"
```

### Grading Service

**Location**: `grading/`

**Purpose**: Apply clinical grading criteria using LLM reasoning to assess referral quality and completeness.

**Key Components**:

```text
grading/
└── worker.py    # LLM-based grading logic
```

**Workflow**:

1. **Consume** from `Refined_Data` queue
2. **Load** ruleset definitions (if `ruleset_id` provided)
3. **Enhance** prompt with clinical criteria
4. **Query** LLM (OpenAI GPT-4o-mini or Ollama)
5. **Parse** structured response (reasoning + JSON)
6. **Validate** grading output format
7. **Write** to CSV file for analysis
8. **Publish** to `Structured_Data` queue

**Input** (`ExtractedPayload`):

```python
{
  "ref_id": "uuid",
  "sanitized_content": "REDACTED text...",
  "extracted_metadata": {...},
  "ruleset_id": "bariatric_surgery_v1"
}
```

**Output** (`GradedPayload`):

```python
{
  "ref_id": "uuid",
  "graded_content": {
    "reasoning": "Patient meets BMI criteria (42.3 > 40). Has documented comorbidities (Type 2 Diabetes, Hypertension). Previous weight loss attempts documented. No contraindications identified.",
    "grade": "Accept",
    "confidence": 0.95,
    "criteria_met": {
      "bmi_requirement": true,
      "comorbidities_present": true,
      "previous_attempts": true,
      "psychological_assessment": false
    },
    "missing_fields": [
      "psychological_assessment",
      "dietitian_consultation"
    ],
    "recommendations": "Require psychological assessment and dietitian consultation before proceeding.",
    "urgency": "Routine"
  },
  "ruleset_id": "bariatric_surgery_v1",
  "timestamp": "2025-10-19T10:30:00Z"
}
```

**Key Features**:

- **Intelligent Reasoning**: LLM provides clinical rationale for decisions
- **Ruleset Integration**: Dynamically loads and applies clinical criteria
- **Missing Field Detection**: Identifies gaps in referral documentation
- **Multi-Provider Support**: Can use OpenAI (cloud) or Ollama (local)
- **Structured Output**: Enforces JSON schema via prompt engineering
- **CSV Export**: Writes results to `output/grading-results.csv`

**Configuration**:

```python
# In settings.py
grading_llm_provider = "cloud"  # Use OpenAI for better reasoning
openai_model = "gpt-4o-mini"
openai_api_key = "sk-..."
```

**Supported Grades**:

- `Accept` - Meets all criteria, ready for procedure
- `P1` - High priority, minor missing data
- `P2` - Medium priority, moderate missing data
- `P3` - Low priority, significant missing data
- `Reject` - Does not meet criteria or has contraindications

### Reporting Service

**Location**: `reporting/`

**Purpose**: Generate human-readable reports and summaries from graded referrals.

**Key Components**:

```text
reporting/
└── worker.py    # Report generation logic
```

**Workflow**:

1. **Consume** from `Structured_Data` queue
2. **Format** grading results for readability
3. **Generate** summary with recommendations
4. **Store** in database
5. **Publish** to `Report_Data` queue

**Input** (`GradedPayload`):

```python
{
  "ref_id": "uuid",
  "graded_content": {...},
  "ruleset_id": "bariatric_surgery_v1"
}
```

**Output** (`ReportPayload`):

```python
{
  "ref_id": "uuid",
  "report": {
    "title": "Bariatric Surgery Referral Assessment",
    "summary": "This referral has been assessed as: Accept",
    "details": {
      "criteria_summary": "Patient meets BMI requirement...",
      "missing_information": ["psychological_assessment"],
      "recommendations": "Schedule psychological assessment..."
    },
    "next_steps": [
      "Book psychological assessment",
      "Schedule dietitian consultation",
      "Proceed to surgical consultation"
    ]
  },
  "format": "html",
  "timestamp": "2025-10-19T10:30:15Z"
}
```

**Key Features**:

- **Multiple Formats**: Can generate HTML, PDF, or plain text reports
- **Actionable Recommendations**: Provides clear next steps
- **Formatted Output**: Professional clinical report layout
- **Database Storage**: Reports saved for historical access

## Inter-Service Communication

### Message Payloads

All services communicate via RabbitMQ using standardized Pydantic models:

```python
# Defined in app/common/schemas.py

class ReferralPayload(BaseModel):
    ref_id: str
    content: str
    ruleset_id: str | None = None

class ExtractedPayload(BaseModel):
    ref_id: str
    sanitized_content: str
    extracted_metadata: dict
    ruleset_id: str | None
    validation_status: str

class GradedPayload(BaseModel):
    ref_id: str
    graded_content: dict
    ruleset_id: str | None
    timestamp: str

class MissingFieldsPayload(BaseModel):
    ref_id: str
    missing_fields: list[str]
    severity: str
```

### Progress Events

All services publish progress events to `Ref_Process_Events` queue for real-time client updates:

```python
# Event format
{
  "ref_id": "uuid",
  "step": "sanitizing" | "sanitized" | "grading_started" | "complete",
  "service": "extraction" | "grading" | "reporting",
  "message": "Optional status message",
  "timestamp": "ISO 8601 timestamp",
  
  # Optional data payloads
  "sanitized_content": "...",
  "extracted_metadata": {...},
  "llm_output": {...}
}
```

**Event Sequence**:

1. `{"step": "received", "service": "extraction"}` - Referral received
2. `{"step": "sanitizing", "service": "extraction"}` - Starting sanitization
3. `{"step": "sanitized", "service": "extraction", "sanitized_content": "..."}` - Sanitization complete
4. `{"step": "grading_started", "service": "grading"}` - Grading begins
5. `{"step": "complete", "service": "grading", "llm_output": {...}}` - Grading complete

## Worker Implementation Pattern

All services follow a common pattern using `BaseWorker`:

```python
from app.common.base_worker import BaseWorker
from app.common.bus import Bus, settings

async def handle_referral(worker: BaseWorker, data: PayloadType):
    """Process incoming message"""
    print(f"[Service] Processing {data.ref_id}")
    
    # 1. Emit progress event
    await worker.bus.publish(
        settings.q_events,
        {"ref_id": data.ref_id, "step": "processing", "service": "service_name"}
    )
    
    # 2. Perform processing
    result = await process_data(data)
    
    # 3. Publish to next queue
    await worker.bus.publish(
        settings.q_next,
        result.model_dump()
    )
    
    print(f"[Service] Completed {data.ref_id}")

async def main():
    worker = BaseWorker(
        queue_name=settings.q_input,
        handler=handle_referral,
        tag="[Service]"
    )
    await worker.run()

if __name__ == "__main__":
    asyncio.run(main())
```

## Running Services

### Docker Compose (Recommended)

All services run automatically with Docker Compose:

```bash
# Start all services
docker compose up --build

# View service logs
docker compose logs -f extraction
docker compose logs -f grading
docker compose logs -f reporting

# Restart specific service
docker compose restart extraction
```

### Manual Execution (Development)

```bash
# Extraction service
docker compose exec extraction python -m app.services.extraction.worker

# Grading service
docker compose exec grading python -m app.services.grading.worker

# Reporting service
docker compose exec reporting python -m app.services.reporting.worker
```

## Testing Services

### Integration Test

```bash
# Publish test message to queue
docker compose exec extraction uv run python scripts/basic_publish.py

# Monitor queue depth
docker compose exec rabbitmq rabbitmqctl list_queues
```

### Unit Tests

```bash
# Run all service tests
docker compose exec extraction uv run pytest tests/unit/

# Test specific service
docker compose exec extraction uv run pytest tests/unit/test_extraction.py
```

## Monitoring

### RabbitMQ Management UI

View queue status at: <http://localhost:15672>

- Username: `guest`
- Password: `guest`

**Key Metrics**:

- Message rate (messages/sec)
- Queue depth (unprocessed messages)
- Consumer count (active workers)
- Acknowledgment rate

### Grafana Dashboard

Visualize metrics at: <http://localhost:3000>

**Panels**:

- Queue depth over time
- Message processing rate
- Service response times
- Error rates

### Logs

All services log to stdout:

```bash
# Extraction service logs
docker compose logs -f extraction | grep "\[Extraction\]"

# Grading service logs
docker compose logs -f grading | grep "\[Grading\]"

# All error logs
docker compose logs | grep "ERROR"
```

## Scaling Services

### Horizontal Scaling

Run multiple instances of any service:

```bash
# Scale extraction workers
docker compose up -d --scale extraction=3

# Scale grading workers
docker compose up -d --scale grading=2
```

RabbitMQ automatically load-balances messages across workers.

### Vertical Scaling

Adjust resource limits in `docker-compose.yml`:

```yaml
services:
  grading:
    deploy:
      resources:
        limits:
          cpus: '2.0'
          memory: 4G
```

## Error Handling

### Retry Logic

Services use RabbitMQ's built-in retry mechanism:

1. **NACK without requeue**: Persistent failures
2. **NACK with requeue**: Transient failures (network issues)
3. **ACK**: Successful processing

```python
try:
    result = await process_message(data)
    await msg.ack()  # Success
except TransientError:
    await msg.nack(requeue=True)  # Retry
except PersistentError:
    await msg.nack(requeue=False)  # Dead letter
```

### Dead Letter Queues (Future)

Failed messages will be routed to DLQ for manual inspection:

- `Incoming_Referral_DLQ`
- `Refined_Data_DLQ`
- `Structured_Data_DLQ`

## Performance Optimization

### Current Optimizations

1. **Async I/O**: All services use `asyncio` for non-blocking operations
2. **Connection Pooling**: RabbitMQ connections reused
3. **Batch Processing**: Messages processed in parallel (when scaled)
4. **LLM Caching**: Ollama keeps models loaded for 5 minutes
5. **Prefetch Limit**: Workers fetch multiple messages at once

### Bottlenecks

1. **LLM Response Time**: 2-10 seconds per referral (grading)
2. **PDF Extraction**: 0.5-2 seconds per PDF
3. **Database Writes**: 50-200ms per operation

### Improvement Opportunities

- [ ] Cache frequent ruleset queries
- [ ] Batch database writes
- [ ] Use faster LLM models for simple cases
- [ ] Implement response streaming for LLM
- [ ] Preprocess PDFs in parallel

## Configuration

### Environment Variables

```bash
# RabbitMQ
AMQP_URL=amqp://guest:guest@rabbitmq:5672/

# Queue Names
Q_REFERRAL=Incoming_Referral
Q_DATA=Refined_Data
Q_STRUCTURED=Structured_Data
Q_REPORTS=Report_Data
Q_EVENTS=Ref_Process_Events

# LLM Providers
OLLAMA_URL=http://ollama:11434
DEEPSEEK_MODEL=deepseek-r1:1.5b
OPENAI_API_KEY=sk-...
OPENAI_MODEL=gpt-4o-mini

# Service Selection
SANITIZATION_LLM_PROVIDER=local  # or cloud
GRADING_LLM_PROVIDER=cloud       # or local
```

### Service-Specific Settings

Each service can be configured independently via environment variables or `settings.py`.

## Troubleshooting

### Service Not Consuming Messages

```bash
# Check if service is running
docker compose ps

# Check RabbitMQ connection
docker compose logs extraction | grep "Connected"

# Verify queue exists
docker compose exec rabbitmq rabbitmqctl list_queues
```

### Slow Processing

```bash
# Check CPU/memory usage
docker stats

# Increase worker count
docker compose up -d --scale grading=3

# Check LLM response times
docker compose logs grading | grep "LLM processing complete"
```

### Messages Not Being Published

```bash
# Check queue permissions
docker compose exec rabbitmq rabbitmqctl list_permissions

# Verify payload format
docker compose logs extraction | grep "payload"

# Test manual publish
docker compose exec extraction python scripts/basic_publish.py
```

## Future Enhancements

- [ ] Implement circuit breakers for external dependencies
- [ ] Add distributed tracing (OpenTelemetry)
- [ ] Implement message deduplication
- [ ] Add service health checks
- [ ] Create service dependency graph
- [ ] Implement backpressure handling
- [ ] Add message priority queues
- [ ] Implement saga pattern for complex workflows
