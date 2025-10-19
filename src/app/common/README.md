# Common Utilities

This directory contains **shared utilities** and **infrastructure components** used across all services in the referral processing pipeline. These modules provide abstractions for message passing, LLM interactions, data validation, configuration management, and database operations.

## Overview

The `common/` directory eliminates code duplication by centralizing functionality that multiple services need:

- **Message Bus** - RabbitMQ connection and messaging
- **LLM Service** - Unified interface for multiple LLM providers
- **Base Worker** - Template for service workers
- **Schemas** - Data validation with Pydantic
- **Settings** - Configuration management
- **Health Checks** - Service health monitoring

## Module Breakdown

### Message Bus (`bus.py`)

**Purpose**: Abstraction layer for RabbitMQ operations with connection management and error handling.

**Key Features**:

- Async RabbitMQ client using `aio-pika`
- Automatic queue declaration
- Connection pooling and retry logic
- Message serialization (JSON via `orjson`)
- Error handling with acknowledgments

**Usage**:

```python
from app.common.bus import Bus, settings

# Initialize and connect
bus = Bus()
await bus.start()  # Connect to RabbitMQ, declare queues

# Publish message
payload = {"ref_id": "uuid", "content": "data"}
await bus.publish(settings.q_referral, payload)

# Consume messages
async def handle_message(payload):
    print(f"Received: {payload}")
    # Process message
    
await bus.consume(settings.q_referral, handle_message)

# Cleanup
await bus.close()
```

**Methods**:

| Method | Description | Parameters |
|--------|-------------|------------|
| `start()` | Connect to RabbitMQ and declare queues | None |
| `publish(queue, payload)` | Publish message to queue | `queue`: str, `payload`: dict |
| `consume(queue, handler)` | Consume messages from queue | `queue`: str, `handler`: async callable |
| `close()` | Close connection and cleanup | None |

**Queue Declaration**:

Automatically declares these queues as durable:

- `Incoming_Referral` - Raw referrals from API
- `Refined_Data` - Sanitized and extracted data
- `Structured_Data` - Graded results
- `Report_Data` - Generated reports
- `Ref_Process_Events` - Progress events

**Error Handling**:

```python
# Message handler with ACK/NACK
async def _callback(msg):
    try:
        await handler(orjson.loads(msg.body))
        await msg.ack()  # Success
    except Exception as e:
        await msg.nack(requeue=False)  # Permanent failure
        print(f"Handler error: {e}")
```

**Connection Timeout**:

10-second timeout for initial connection, raises `RuntimeError` if RabbitMQ unavailable.

---

### LLM Service (`llm_service.py`)

**Purpose**: Unified interface for multiple LLM providers (OpenAI, Ollama) with provider switching.

**Key Features**:

- Provider abstraction (Cloud/Local)
- Consistent API across providers
- Async generation
- Error handling and retries
- Context window management

**Supported Providers**:

1. **OpenAI (Cloud)** - GPT-4o-mini for complex reasoning
2. **Ollama (Local)** - DeepSeek R1, Qwen2.5 for privacy-sensitive tasks

**Usage**:

```python
from app.common.llm_service import get_llm_service, LLMProvider

# Get cloud LLM (OpenAI)
llm_cloud = get_llm_service(LLMProvider.CLOUD)

# Get local LLM (Ollama)
llm_local = get_llm_service(LLMProvider.LOCAL)

# Generate response
response = await llm_cloud.generate(
    prompt="Grade this referral: ...",
    system_prompt="You are a clinical grading assistant.",
    max_tokens=2000,
    temperature=0.7
)

print(response)  # String response from LLM
```

**Provider Selection**:

Configure in `settings.py` or environment:

```python
# For extraction/sanitization (privacy-sensitive)
settings.sanitization_llm_provider = "local"  # Use Ollama

# For grading (requires reasoning)
settings.grading_llm_provider = "cloud"  # Use OpenAI
```

**LLM Service Interface**:

```python
class BaseLLMService(ABC):
    @abstractmethod
    async def generate(
        self,
        prompt: str,
        system_prompt: str = "",
        max_tokens: int = 2000,
        temperature: float = 0.7
    ) -> str:
        """Generate LLM response"""
        pass
```

**OpenAI Implementation**:

```python
class OpenAIService(BaseLLMService):
    async def generate(self, prompt, system_prompt="", **kwargs):
        response = await openai.ChatCompletion.acreate(
            model=settings.openai_model,
            messages=[
                {"role": "system", "content": system_prompt},
                {"role": "user", "content": prompt}
            ],
            max_tokens=kwargs.get("max_tokens", 2000),
            temperature=kwargs.get("temperature", 0.7)
        )
        return response.choices[0].message.content
```

**Ollama Implementation**:

```python
class OllamaService(BaseLLMService):
    async def generate(self, prompt, system_prompt="", **kwargs):
        response = await ollama_client.generate(
            model=settings.ollama_model,
            prompt=f"{system_prompt}\n\n{prompt}",
            options={
                "num_predict": kwargs.get("max_tokens", 2000),
                "temperature": kwargs.get("temperature", 0.7)
            }
        )
        return response["response"]
```

**Context Management**:

- OpenAI: 128K context window (GPT-4o-mini)
- Ollama: Configurable, default 16K tokens
- Automatic truncation if prompt exceeds limit

---

### Base Worker (`base_worker.py`)

**Purpose**: Abstract base class for all service workers with common functionality.

**Key Features**:

- Queue consumption setup
- Connection management
- Error handling
- Graceful shutdown
- Logging integration

**Usage**:

```python
from app.common.base_worker import BaseWorker
from app.common.schemas import ReferralPayload

async def handle_referral(worker: BaseWorker, data: ReferralPayload):
    """Custom message handler"""
    print(f"Processing {data.ref_id}")
    
    # Access bus through worker
    await worker.bus.publish(
        "output_queue",
        {"result": "processed"}
    )

# Create and run worker
async def main():
    worker = BaseWorker(
        queue_name="input_queue",
        handler=handle_referral,
        tag="[MyService]"
    )
    await worker.run()

if __name__ == "__main__":
    import asyncio
    asyncio.run(main())
```

**Worker Lifecycle**:

1. **Initialize** - Create bus connection
2. **Start** - Begin consuming from queue
3. **Process** - Handle incoming messages
4. **Cleanup** - Close connections on shutdown

**Graceful Shutdown**:

Handles SIGINT/SIGTERM for clean shutdown:

```python
# Worker automatically handles Ctrl+C
# Finishes processing current message
# Closes RabbitMQ connection
# Exits cleanly
```

---

### Data Schemas (`schemas.py`)

**Purpose**: Pydantic models for data validation and type safety across services.

**Key Models**:

#### ReferralPayload

Initial referral from API to Extraction service:

```python
class ReferralPayload(BaseModel):
    ref_id: str              # UUID
    content: str             # Raw extracted text
    ruleset_id: str | None   # Optional clinical criteria
```

#### ExtractedPayload

Sanitized data from Extraction to Grading service:

```python
class ExtractedPayload(BaseModel):
    ref_id: str
    sanitized_content: str   # PII removed
    extracted_metadata: dict # Structured data
    ruleset_id: str | None
    validation_status: str   # "ready_for_grading"
```

#### GradedPayload

Graded results from Grading to Reporting service:

```python
class GradedPayload(BaseModel):
    ref_id: str
    graded_content: dict     # LLM output with reasoning
    ruleset_id: str | None
    timestamp: str
```

#### MissingFieldsPayload

Alert for incomplete referrals:

```python
class MissingFieldsPayload(BaseModel):
    ref_id: str
    missing_fields: list[str]
    severity: str            # "critical", "warning", "info"
```

**Validation Example**:

```python
from app.common.schemas import ReferralPayload

# Valid payload
data = {
    "ref_id": "550e8400-e29b-41d4-a716-446655440000",
    "content": "Patient referral text...",
    "ruleset_id": "bariatric_surgery_v1"
}
payload = ReferralPayload(**data)  # ✓ Validates

# Invalid payload
bad_data = {"ref_id": "invalid"}
payload = ReferralPayload(**bad_data)  # ✗ Raises ValidationError
```

---

### Settings Management (`settings.py`)

**Purpose**: Centralized configuration using environment variables with type safety.

**Key Features**:

- Loads `.env` file automatically
- Type-safe with Pydantic
- Default values for development
- Production overrides via environment

**Configuration Categories**:

#### RabbitMQ Settings

```python
settings.amqp_url = "amqp://guest:guest@rabbitmq:5672/"
settings.q_referral = "Incoming_Referral"
settings.q_data = "Refined_Data"
settings.q_structured = "Structured_Data"
settings.q_reports = "Report_Data"
settings.q_events = "Ref_Process_Events"
```

#### LLM Settings

```python
# Ollama (Local)
settings.ollama_url = "http://ollama:11434"
settings.ollama_model = "deepseek-r1:1.5b"
settings.ollama_context_length = 16384

# OpenAI (Cloud)
settings.openai_api_key = "sk-..."
settings.openai_model = "gpt-4o-mini"
```

#### Provider Selection

```python
settings.sanitization_llm_provider = "local"  # or "cloud"
settings.grading_llm_provider = "cloud"       # or "local"
```

#### Output Settings

```python
settings.output_dir = "output/grading-results.csv"
```

**Usage**:

```python
from app.common.settings import settings

# Access configuration
print(settings.ollama_model)  # "deepseek-r1:1.5b"
print(settings.q_referral)    # "Incoming_Referral"

# Use in code
bus = Bus(settings.amqp_url)
llm = get_llm_service(settings.grading_llm_provider)
```

**Environment Override**:

```bash
# .env file
DEEPSEEK_MODEL=qwen2.5:3b
OPENAI_MODEL=gpt-4o
GRADING_LLM_PROVIDER=cloud

# Automatically loaded by settings
```

---

### Health Checks (`healthcheck.py`)

**Purpose**: Service health monitoring endpoints and status checks.

**Key Features**:

- Service availability checks
- Dependency health validation
- HTTP health endpoints
- Readiness vs. liveness probes

**Usage**:

```python
from app.common.healthcheck import check_service_health

# Check if service is healthy
health_status = await check_service_health()

if health_status["status"] == "healthy":
    print("Service ready")
else:
    print(f"Service unhealthy: {health_status['reason']}")
```

**Health Check Components**:

1. **RabbitMQ Connection** - Can connect to message broker
2. **Database Connection** - Can query Supabase
3. **LLM Availability** - Can reach Ollama/OpenAI
4. **Disk Space** - Sufficient space for temp files

**Response Format**:

```python
{
    "status": "healthy" | "degraded" | "unhealthy",
    "checks": {
        "rabbitmq": "ok",
        "database": "ok",
        "llm": "ok",
        "disk": "ok"
    },
    "timestamp": "2025-10-19T10:30:00Z"
}
```

---

## Dependency Graph

```text
                    ┌─────────────┐
                    │  settings   │
                    └──────┬──────┘
                           │
            ┌──────────────┼──────────────┐
            │              │              │
            ▼              ▼              ▼
     ┌──────────┐   ┌──────────┐   ┌──────────┐
     │   bus    │   │   llm    │   │ schemas  │
     └────┬─────┘   └──────────┘   └──────────┘
          │
          ▼
     ┌──────────┐
     │  worker  │
     └──────────┘
```

All services depend on these common modules:

```python
# Typical service imports
from app.common.bus import Bus, settings
from app.common.schemas import ReferralPayload
from app.common.base_worker import BaseWorker
from app.common.llm_service import get_llm_service
```

## Testing

### Unit Tests

```bash
# Test settings loading
pytest tests/unit/test_settings.py

# Test schema validation
pytest tests/unit/test_schemas.py

# Test bus operations
pytest tests/unit/test_bus.py
```

### Integration Tests

```bash
# Test RabbitMQ connectivity
pytest tests/integration/test_message_flow.py

# Test LLM providers
pytest tests/integration/test_llm_service.py
```

## Common Patterns

### Error Handling

All modules use consistent error handling:

```python
try:
    result = await operation()
except SpecificError as e:
    # Log and handle specific error
    logger.error(f"Operation failed: {e}")
    raise
except Exception as e:
    # Log and handle unexpected error
    logger.error(f"Unexpected error: {e}")
    # Don't swallow exceptions
    raise
```

### Async Context Managers

Use for resource management:

```python
async with Bus() as bus:
    await bus.publish(queue, data)
    # Automatically closes connection
```

### Logging

Consistent logging format:

```python
tag = "[ServiceName]"
print(f"{tag} Message", flush=True)
```

## Configuration Best Practices

1. **Never hardcode secrets** - Use environment variables
2. **Provide defaults** - For development convenience
3. **Validate early** - Check config at startup
4. **Document variables** - In `.env.example`
5. **Use type hints** - Catch errors at development time

## Extension Points

### Adding New LLM Provider

```python
# In llm_service.py
class NewLLMService(BaseLLMService):
    async def generate(self, prompt, system_prompt="", **kwargs):
        # Implement provider-specific logic
        return response

# Register in get_llm_service()
if provider == LLMProvider.NEW:
    return NewLLMService()
```

### Adding New Queue

```python
# In settings.py
class Settings(BaseSettings):
    q_new_queue: str = "New_Queue_Name"

# In bus.py queues list
queues = [
    settings.q_referral,
    settings.q_new_queue,  # Add here
    # ...
]
```

### Adding New Schema

```python
# In schemas.py
class NewPayload(BaseModel):
    field1: str
    field2: int
    optional_field: str | None = None
```

## Performance Considerations

- **Connection Pooling**: Bus reuses RabbitMQ connections
- **Async Operations**: All I/O is non-blocking
- **Serialization**: Uses `orjson` for fast JSON encoding
- **Validation**: Pydantic validates once at boundaries
- **Caching**: Settings loaded once at startup

## Security

- **Environment Variables**: Secrets never in code
- **Validation**: All inputs validated before processing
- **Connection Security**: RabbitMQ credentials from env
- **API Keys**: LLM keys stored securely
- **Type Safety**: Pydantic prevents injection attacks

## Troubleshooting

### Can't Connect to RabbitMQ

```python
# Check settings
print(settings.amqp_url)

# Verify RabbitMQ is running
docker compose ps rabbitmq

# Check network connectivity
docker compose exec extraction ping rabbitmq
```

### LLM Not Responding

```python
# Check provider selection
print(settings.grading_llm_provider)

# Verify Ollama is running (if local)
docker compose ps ollama

# Check API key (if cloud)
print(settings.openai_api_key[:10])
```

### Schema Validation Errors

```python
# Print validation error details
try:
    payload = ReferralPayload(**data)
except ValidationError as e:
    print(e.json())  # Detailed error information
```

## Future Enhancements

- [ ] Add circuit breaker pattern to LLM service
- [ ] Implement retry policies with exponential backoff
- [ ] Add distributed tracing (OpenTelemetry)
- [ ] Create common metrics collection
- [ ] Add service mesh support (Istio/Linkerd)
- [ ] Implement feature flags
- [ ] Add configuration hot-reloading
- [ ] Create common caching layer (Redis)
