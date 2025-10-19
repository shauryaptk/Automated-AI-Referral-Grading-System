<div align="center">
  <h1 align="center">~📜 Referral Automation 📜~</h1>
  <p align="center">
    Automated referral grading, reporting, and monitoring using Python microservices
  </p>
</div>

## About This Project

This project is an **medical referral processing and grading system** that automates the evaluation of healthcare referrals using AI and natural language processing. It extracts patient information, identifies missing critical data, applies clinical grading criteria, and generates comprehensive reports—all while maintaining patient privacy through data sanitization.

### Key Objectives

- **Automate Referral Quality Assessment**: Reduce manual review time for healthcare staff
- **Identify Missing Information**: Flag incomplete referrals before they reach specialists
- **Apply Clinical Criteria**: Grade referrals against evidence-based guidelines (e.g., bariatric surgery eligibility)
- **Maintain Privacy**: Sanitize sensitive patient information during processing
- **Provide Real-time Feedback**: Stream processing status to users via desktop application

## System Architecture

```text
┌─────────────────────────────────────────────────────────────────┐
│                       Electron Desktop App                       │
│                    (Ingestion Entry Point)                       │
└────────────────────────────┬────────────────────────────────────┘
                             │ HTTP Upload
                             ▼
                  ┌──────────────────────┐
                  │   FastAPI Backend    │
                  │   (API Gateway)      │
                  └──────────┬───────────┘
                             │
                             ▼
                  ┌──────────────────────┐
                  │      RabbitMQ        │
                  │  (Message Broker)    │
                  └──────────┬───────────┘
                             │
            ┌────────────────┼────────────────┐
            │                │                │
            ▼                ▼                ▼
    ┌──────────────┐ ┌──────────────┐ ┌──────────────┐
    │  Extraction  │ │   Grading    │ │  Reporting   │
    │   Service    │ │   Service    │ │   Service    │
    │              │ │              │ │              │
    │ • Sanitize   │ │ • Apply      │ │ • Generate   │
    │ • Extract    │ │   Rulesets   │ │   Reports    │
    │ • Validate   │ │ • LLM Grade  │ │ • Format     │
    └──────────────┘ └──────────────┘ └──────────────┘
            │                │                │
            └────────────────┼────────────────┘
                             │
                             ▼
                  ┌──────────────────────┐
                  │   Supabase DB        │
                  │  (Logging & Store)   │
                  └──────────────────────┘
```

### Data Flow

1. **Upload**: User selects PDF in Electron app → uploaded to FastAPI
2. **Queue**: API extracts text and publishes to RabbitMQ `Incoming_Referral` queue
3. **Extract**: Extraction service sanitizes PII and extracts structured data → publishes to `Refined_Data`
4. **Grade**: Grading service applies clinical rulesets via LLM → publishes to `Structured_Data`
5. **Report**: Reporting service generates human-readable summary → publishes to `Report_Data`
6. **Events**: Progress updates streamed to `Ref_Process_Events` queue → sent to client via SSE

## Technology Stack

### Backend Services

- **Python 3.12**: Core language for all services
- **FastAPI**: REST API framework with async support
- **Pydantic**: Data validation and settings management
- **aio-pika**: Async RabbitMQ client for message passing

### Message Queue & Processing

- **RabbitMQ**: Asynchronous message broker for service communication
- **Microservice Architecture**: Independent services for extraction, grading, reporting

### AI & NLP

- **OpenAI GPT-4o-mini**: Cloud LLM for grading and complex reasoning
- **Ollama + DeepSeek R1**: Local LLM for privacy-sensitive extraction
- **spaCy**: NLP library for text processing
- **medspaCy**: Medical text processing extensions
- **PDFPlumber**: PDF text extraction

### Data Storage

- **Supabase (PostgreSQL)**: Request logging, extraction results, grading data
- **Supabase Storage**: PDF file storage with organized paths
- **CSV Export**: Grading results output for analysis

### Frontend

- **Electron**: Cross-platform desktop application framework
- **React**: UI component library
- **Webpack**: Module bundling

### DevOps & Monitoring

- **Docker & Docker Compose**: Containerization and orchestration
- **pytest**: Testing framework with async support

## Features

- Microservice architecture (extraction, grading, reporting)
- RabbitMQ to establish asynchronous message passing
- Prometheus and Grafana for metric collection and visualisation

## Dependencies

- [Docker](https://docs.docker.com/get-docker/)
- [Docker Compose](https://docs.docker.com/compose/) _(Comes with Docker Desktop on Windows/Mac)_

## Quick Start

1. Clone this repository:
   ```sh
   git clone REPO_URL
   cd REPO_NAME
   ```
2. Copy and edit environment variables:
   ```sh
   cp .env.example .env
   ```
   Add Supabase URL (Supabase Dashboard > Connect > Connection String > Direct Connection):
   `SUPABASE_DB_URL=postgresql://postgres:<PASSWORD>@<HOST>:6543/postgres`
3. Build and start all services:

   ```sh
   docker compose up --build
   ```

4. Install local DeepSeek Model using the format "docker-compose exec ollama ollama pull deepseek-r1:{MODEL}b" e.g

   ```sh
   docker-compose exec ollama ollama pull deepseek-r1:1.5b
   ```

5. Change your DEEPSEEK_MODEL env variable to the model you chose e.g

   ```text
   DEEPSEEK_MODEL=deepseek-r1:1.5b
   ```

6. Close the docker project and rebuild it

7. After all services have initialized, test functionality: (Bus Service - Local LLM)
   ```sh
   docker compose exec extraction uv run python scripts/basic_publish.py
   ```

## Usage

### API

Once services are up, the API is available at `http://localhost:8000`.

- Upload a PDF for processing:

```bash
curl -F "file=@referral-data/David\ Kumar\ Document.pdf" \
     -F "ruleset_id=bariatric_surgery_v1" \
     http://localhost:8000/referrals
```

Response:

```json
{ "ref_id": "<uuid>", "queued": true }
```

- Stream incremental progress events (Server-Sent Events):

```bash
curl -N http://localhost:8000/referrals/<ref_id>/events
```

Healthcheck: `GET /health`

### Tests
Test can be run using the command below when the containers are running
```
docker compose exec extraction uv run pytest tests/test_db.py
```

### Monitoring

You can monitor the status of RabbitMQ queues through the Grafana dashboard exposed at http://localhost:3000.

To sign into Grafana use the following login details:

```
username:
    admin
password:
    admin
```

## Project Structure

```text
project-project-team-4/
├── electron-app/           # Desktop application (ingestion point)
│   ├── src/
│   │   ├── main.js        # Electron main process
│   │   ├── components/    # React UI components
│   │   └── hooks/         # React state management
│   └── README.md          # Electron app documentation
│
├── src/app/               # Backend application
│   ├── api/               # FastAPI REST endpoints
│   │   └── main.py        # API routes and SSE streaming
│   │
│   ├── services/          # Microservices
│   │   ├── extraction/    # Text extraction & sanitization
│   │   ├── grading/       # LLM-based grading
│   │   └── reporting/     # Report generation
│   │
│   ├── common/            # Shared utilities
│   │   ├── bus.py         # RabbitMQ message bus
│   │   ├── base_worker.py # Worker base class
│   │   ├── llm_service.py # LLM abstraction layer
│   │   ├── schemas.py     # Pydantic data models
│   │   └── settings.py    # Configuration management
│   │
│   ├── prompts/           # LLM prompt templates
│   │   ├── manager.py     # Template loading
│   │   └── templates/     # Prompt definitions
│   │
│   ├── rulesets/          # Clinical grading criteria
│   │   ├── definitions/   # Ruleset YAML files
│   │   └── models.py      # Ruleset data structures
│   │
│   └── logger/            # Database integration
│       └── db.py          # Supabase client
│
├── referral-data/         # Sample test data
│   ├── *.pdf              # Structured referrals
│   ├── Unstructured Referrals/
│   └── README.md          # Data documentation
│
├── scripts/               # Utility scripts
│   ├── basic_publish.py   # Manual queue testing
│   └── test_*.py          # Integration tests
│
├── tests/                 # Test suite
│   ├── unit/              # Unit tests
│   └── conftest.py        # Pytest configuration
│
├── docker-compose.yml     # Service orchestration
├── Dockerfile             # Container build definition
├── pyproject.toml         # Python dependencies
└── README.md              # This file
```

See individual README files for detailed documentation:

- [`electron-app/README.md`](electron-app/README.md) - Desktop application
- [`referral-data/README.md`](referral-data/README.md) - Sample data documentation
- [`src/app/README.md`](src/app/README.md) - Backend API and services
- [`src/app/services/README.md`](src/app/services/README.md) - Processing pipeline
- [`src/app/common/README.md`](src/app/common/README.md) - Shared utilities

## Acknowledgements

- Team acknowledgements here
