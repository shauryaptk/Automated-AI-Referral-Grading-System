# Common Utilities

Shared infrastructure components used across all services: message bus, LLM integration, schemas, and configuration.

## Components

### Message Bus (`bus.py`)

RabbitMQ abstraction for async messaging.

```python
from app.common.bus import Bus, settings

bus = Bus()
await bus.start()

# Publish
await bus.publish(settings.q_referral, {"ref_id": "uuid", "content": "..."})

# Consume
async def handle_message(payload):
    print(f"Received: {payload}")
    
await bus.consume(settings.q_referral, handle_message)
await bus.close()
```

### LLM Service (`llm_service.py`)

Unified interface for OpenAI (cloud) and Ollama (local) LLMs.

```python
from app.common.llm_service import get_llm_service

# Cloud LLM (OpenAI GPT-4o-mini)
llm_cloud = get_llm_service("cloud")

# Local LLM (Ollama DeepSeek/Qwen)
llm_local = get_llm_service("local")

# Generate
response = await llm_cloud.generate(
    prompt="Grade this referral...",
    system_prompt="You are a medical evaluator",
    temperature=0.7
)
```

### Base Worker (`base_worker.py`)

Template for service workers with queue consumption.

```python
from app.common.base_worker import BaseWorker

async def handle_referral(worker, data):
    print(f"Processing {data.ref_id}")

worker = BaseWorker(
    queue=settings.q_referral,
    handler=handle_referral,
    service_name="[MyService]"
)
await worker.run()
```

### Data Schemas (`schemas.py`)

Pydantic models for type-safe message passing.

```python
from app.common.schemas import ReferralPayload

payload = ReferralPayload(
    ref_id="550e8400...",
    content="Patient referral text",
    ruleset_id="bariatric_surgery_v1"
)
```

**Available schemas:**
- `ReferralPayload` - API → Extraction
- `ExtractedPayload` - Extraction → Grading
- `GradedPayload` - Grading → Reporting
- `MissingFieldsPayload` - Missing data alerts

### Settings (`settings.py`)

Environment configuration with Pydantic.

```python
from app.common.settings import settings

# RabbitMQ
settings.amqp_url
settings.q_referral

# LLM
settings.ollama_model
settings.openai_api_key
settings.grading_llm_provider  # "cloud" or "local"
```

Configuration via `.env`:
```bash
AMQP_URL=amqp://guest:guest@rabbitmq:5672/
DEEPSEEK_MODEL=qwen2.5:3b
OPENAI_API_KEY=sk-...
GRADING_LLM_PROVIDER=cloud
```
