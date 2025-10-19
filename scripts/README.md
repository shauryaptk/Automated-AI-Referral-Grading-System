# Utility Scripts

Developer tools for testing and interacting with the referral processing system.

## Available Scripts

### `basic_publish.py`
Test RabbitMQ and Ollama connectivity by publishing a test message and requesting a poem.

```bash
docker compose exec extraction uv run python scripts/basic_publish.py
```

### `process_referral_pdf.py`
Process PDF referrals from the command line with full pipeline support.

```bash
# Basic usage
python scripts/process_referral_pdf.py path/to/referral.pdf

# With options
python scripts/process_referral_pdf.py referral.pdf \
  --ruleset bariatric_surgery_v1 \
  --wait \
  --no-storage
```

**Common options:**
- `--ruleset, -r` - Apply specific clinical ruleset
- `--wait, -w` - Wait for processing to complete
- `--no-storage` - Skip Supabase upload
- `--verbose, -v` - Enable detailed logging
- `--list-rulesets` - Show available rulesets

### `Aug_29_Demo.py`
Demo workflow using sample referral data (Amanda Stewart case).

```bash
docker compose exec extraction uv run python scripts/Aug_29_Demo.py
```

### `test_nlp_pipeline.py`
Test extraction components (regex, NLP sanitization, LLM sanitization).

```bash
python scripts/test_nlp_pipeline.py
```

### `test_pdf_storage.py`
Verify Supabase Storage and database schema setup.

```bash
python scripts/test_pdf_storage.py
```

### `run_tests.py`
Run pytest suite in Docker environment.

```bash
docker compose exec extraction uv run python scripts/run_tests.py
```

## Quick Start

**Test system health:**
```bash
docker compose exec extraction uv run python scripts/basic_publish.py
docker compose exec extraction uv run python scripts/test_pdf_storage.py
```

**Process a test referral:**
```bash
docker compose exec extraction uv run python scripts/process_referral_pdf.py \
  referral-data/David\ Kumar\ Document.pdf --wait
```

**Run tests:**
```bash
docker compose exec extraction uv run python scripts/run_tests.py
```

## Environment Variables

Required variables (set in `.env`):
```bash
SUPABASE_URL=https://your-project.supabase.co
SUPABASE_KEY=your-anon-key
AMQP_URL=amqp://guest:guest@rabbitmq:5672/%2f
DEEPSEEK_MODEL=qwen2.5:3b
```

## Troubleshooting

**Import errors:**
```bash
export PYTHONPATH=/app/src
```

**RabbitMQ connection failed:**
```bash
docker compose ps rabbitmq
docker compose exec rabbitmq rabbitmqctl status
```

**Supabase connection failed:**
```bash
curl -H "apikey: $SUPABASE_KEY" "$SUPABASE_URL/rest/v1/"
```
