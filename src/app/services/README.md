# Processing Pipeline Services

Microservice workers that form the referral processing pipeline.

## Pipeline Flow

```text
API Gateway → Extraction → Grading → Reporting
```

## Services

### Extraction Service

**Purpose:** Sanitize PII and extract structured metadata

**Queue:** `Incoming_Referral` → `Refined_Data`

**Workflow:**
1. Extract patient data using regex
2. Sanitize PII (names, addresses, identifiers) via LLM
3. Validate metadata completeness
4. Publish to next queue

**Key features:**
- Uses local LLM (Ollama) for privacy
- Modular extractor system
- Emits progress events

### Grading Service

**Purpose:** Apply clinical criteria using LLM reasoning

**Queue:** `Refined_Data` → `Structured_Data`

**Workflow:**
1. Load ruleset (if provided)
2. Enhance prompt with clinical criteria
3. Query LLM (OpenAI/Ollama)
4. Parse structured response
5. Write to CSV
6. Publish results

**Output grades:**
- `Accept` - Meets all criteria
- `P1/P2/P3` - Priority levels
- `Reject` - Does not meet criteria

### Reporting Service

**Purpose:** Generate human-readable reports

**Queue:** `Structured_Data` → `Report_Data`

**Workflow:**
1. Format grading results
2. Generate summary
3. Store in database
4. Publish report

## Running Services

```bash
# Start all services
docker compose up --build

# View logs
docker compose logs -f extraction grading reporting

# Restart specific service
docker compose restart extraction
```

## Testing

```bash
# Publish test message
docker compose exec extraction uv run python scripts/basic_publish.py

# Monitor queues
docker compose exec rabbitmq rabbitmqctl list_queues

# Run tests
docker compose exec extraction uv run pytest tests/unit/
```

## Progress Events

All services emit events to `Ref_Process_Events`:

- `received` - Service started
- `sanitizing` - PII removal
- `sanitized` - Extraction complete
- `grading_started` - Grading initiated
- `complete` - Grading finished
- `completed` - All done
