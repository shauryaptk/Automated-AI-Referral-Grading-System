# Backend System

Python backend for medical referral processing with microservices architecture.

## Architecture

```text
┌──────────────┐
│ API Gateway  │ FastAPI REST endpoints
└──────┬───────┘
       │
┌──────────────────────────────────┐
│       RabbitMQ Message Bus       │
└──────┬────────────┬──────────────┘
       │            │
┌──────▼────┐  ┌───▼──────┐  ┌─────────┐
│Extraction │→ │ Grading  │→ │Reporting│
└───────────┘  └──────────┘  └─────────┘
       │            │              │
       └────────────┴──────────────┘
                   │
            ┌──────▼──────┐
            │  Supabase   │
            │  Database   │
            └─────────────┘
```

## Components

### `api/`
FastAPI REST API for PDF uploads and SSE streaming.

**Endpoints:**
- `POST /referrals` - Upload PDF
- `GET /referrals/<id>/events` - Stream progress
- `GET /health` - Health check

### `services/`
Microservice workers for processing pipeline.

**Services:**
- `extraction/` - Sanitize PII, extract metadata
- `grading/` - LLM-based clinical grading
- `reporting/` - Generate reports

### `common/`
Shared utilities across services.

**Modules:**
- `bus.py` - RabbitMQ message bus
- `llm_service.py` - OpenAI/Ollama integration
- `base_worker.py` - Worker template
- `schemas.py` - Pydantic data models
- `settings.py` - Configuration management

### `logger/`
Database integration with Supabase.

**Features:**
- Track service entry/exit
- Store extraction/grading results
- PDF storage integration

### `prompts/`
LLM prompt template management.

**Templates:**
- Sanitization prompts
- Grading prompts (base + enhanced)
- Variable substitution system

### `rulesets/`
Clinical grading criteria definitions.

**Features:**
- JSON-based ruleset definitions
- Exclusion/inclusion criteria
- Priority scoring
- Prompt enhancement

## Quick Start

```bash
# Start all services
docker compose up --build

# Check logs
docker compose logs -f extraction grading

# Run tests
docker compose exec extraction uv run pytest tests/
```

## Data Flow

1. **API** receives PDF, extracts text → Queue
2. **Extraction** sanitizes PII, extracts data → Queue  
3. **Grading** applies clinical criteria via LLM → Queue
4. **Reporting** generates report → Database

Progress events stream via SSE to clients in real-time.

## Environment Configuration

```bash
# RabbitMQ
AMQP_URL=amqp://guest:guest@rabbitmq:5672/

# Supabase
SUPABASE_URL=https://<project>.supabase.co
SUPABASE_KEY=<anon-key>

# LLM
OPENAI_API_KEY=sk-...
DEEPSEEK_MODEL=qwen2.5:3b
GRADING_LLM_PROVIDER=cloud  # or local
```

## Tech Stack

- **Python 3.12** - Core language
- **FastAPI** - REST API
- **RabbitMQ** - Message queue
- **Supabase** - PostgreSQL + Storage
- **OpenAI/Ollama** - LLM providers
- **Pydantic** - Data validation
- **Docker** - Containerization
