# Testing Guide

This directory contains the test suite for the Referral Automation project. The tests are organized to cover unit tests, integration tests, and API endpoint validation.

## Structure

```
tests/
├── conftest.py              # Global test configuration and fixtures
├── unit/                    # Unit tests (no external dependencies)
│   ├── test_api_health.py   # FastAPI health endpoint tests
│   └── test_settings.py     # Settings configuration tests
├── integration/             # Integration tests (future)
└── README.md               # This file
```

## Dependencies

The test suite uses the following libraries:

- **pytest**: Main testing framework
- **pytest-asyncio**: Support for async/await tests
- **pytest-cov**: Code coverage reporting
- **pytest-mock**: Mocking utilities
- **httpx**: HTTP client for API testing (alternative to requests)

## Setup

### Option 1: Local Testing (Recommended for development)

1. Create and activate a virtual environment:

```bash
python3 -m venv .venv
source .venv/bin/activate  # On Windows: .venv\Scripts\activate
```

2. Install the project with dev dependencies:

```bash
pip install -e ".[dev]"
```

3. Run tests:

```bash
# All tests
PYTHONPATH=src pytest -q

# Specific test file
PYTHONPATH=src pytest tests/unit/test_settings.py -v

# With coverage
PYTHONPATH=src pytest --cov=src/app --cov-report=term-missing
```

### Option 2: Docker Testing (Recommended for CI/CD)

1. Start required services:

```bash
docker compose up -d rabbitmq ollama
```

2. Run tests in container:

```bash
docker compose run --rm tests
```

### Option 3: Testing with Full Stack Running

If you have all services running:

```bash
# Start all services
docker compose up -d

# Run tests in separate container
docker compose run --rm tests

# OR run tests locally connecting to Docker services
source .venv/bin/activate
PYTHONPATH=src AMQP_URL=amqp://guest:guest@localhost:5672/%2f pytest -q
```

## Test Configuration

### Environment Variables

Tests use the following environment variables (set in `conftest.py`):

- `AMQP_URL`: RabbitMQ connection string
- `OLLAMA_URL`: Ollama API endpoint
- `DEEPSEEK_MODEL`: LLM model name
- `PYTHONPATH`: Python import path

### pytest Configuration

Configuration is defined in `pyproject.toml`:

```toml
[tool.pytest.ini_options]
addopts = "-q"                    # Quiet output
asyncio_mode = "auto"             # Auto-detect async tests
testpaths = ["tests"]             # Test discovery path
filterwarnings = [
  "ignore::DeprecationWarning",   # Suppress deprecation warnings
]
```

## Writing Tests

### Unit Tests

Unit tests should be fast and isolated. They mock external dependencies:

```python
def test_settings_load_from_env(monkeypatch):
    monkeypatch.setenv("DEEPSEEK_MODEL", "custom-model")

    from app.common import settings
    importlib.reload(settings)

    assert settings.settings.ollama_model == "custom-model"
```

### API Tests

API tests use FastAPI's TestClient for synchronous tests:

```python
from fastapi.testclient import TestClient
from app.api.main import app

client = TestClient(app)

def test_health_endpoint():
    resp = client.get("/health")
    assert resp.status_code == 200
    assert resp.json() == {"status": "ok"}
```

For async API tests, use httpx.AsyncClient:

```python
import pytest
from httpx import AsyncClient
from app.api.main import app

@pytest.mark.asyncio
async def test_async_endpoint():
    async with AsyncClient(app=app, base_url="http://test") as ac:
        resp = await ac.get("/some-endpoint")
    assert resp.status_code == 200
```

### Fixtures

Common fixtures are defined in `conftest.py`:

```python
@pytest.fixture
def mock_bus():
    """Mock Bus for testing without RabbitMQ"""
    # Implementation here
    pass

@pytest.fixture
def sample_referral():
    """Sample referral payload for testing"""
    return {
        "ref_id": "test-123",
        "content": "Sample referral text",
        "ruleset_id": None
    }
```

## Running Different Test Types

```bash
# Unit tests only
PYTHONPATH=src pytest tests/unit/ -v

# API tests only
PYTHONPATH=src pytest tests/unit/test_api_* -v

# Tests with specific marker
PYTHONPATH=src pytest -m "not integration" -v

# Parallel execution (install pytest-xdist)
PYTHONPATH=src pytest -n auto
```

## Code Coverage

Generate coverage reports:

```bash
# Terminal report
PYTHONPATH=src pytest --cov=src/app --cov-report=term-missing

# HTML report
PYTHONPATH=src pytest --cov=src/app --cov-report=html
open htmlcov/index.html

# XML report (for CI)
PYTHONPATH=src pytest --cov=src/app --cov-report=xml
```

## Continuous Integration

For GitHub Actions or similar CI systems:

```yaml
name: Tests
on: [push, pull_request]

jobs:
  test:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-python@v4
        with:
          python-version: "3.12"

      - name: Install dependencies
        run: |
          python -m pip install --upgrade pip
          pip install -e ".[dev]"

      - name: Run tests
        run: |
          PYTHONPATH=src pytest --cov=src/app --cov-report=xml

      - name: Upload coverage
        uses: codecov/codecov-action@v3
```

## Troubleshooting

### Common Issues

1. **Import errors**: Ensure `PYTHONPATH=src` is set
2. **Missing dependencies**: Install dev dependencies with `pip install -e ".[dev]"`
3. **Docker permission errors**: Use `docker compose run --rm tests`
4. **Async test failures**: Ensure `pytest-asyncio` is installed and `asyncio_mode = "auto"` is set

### Debug Mode

Run tests with full output:

```bash
PYTHONPATH=src pytest -vvv --tb=long
```

### Test Discovery Issues

Verify pytest can find your tests:

```bash
PYTHONPATH=src pytest --collect-only
```
