import os
import sys
from pathlib import Path
import pytest

# Ensure src/ is importable when running tests from repo root
ROOT = Path(__file__).resolve().parents[1]
SRC = ROOT / "src"
if str(SRC) not in sys.path:
    sys.path.insert(0, str(SRC))

@pytest.fixture(autouse=True)
def _is_test_env(monkeypatch):
    # Use a test-friendly AMQP URL (won't actually connect in unit tests)
    monkeypatch.setenv("AMQP_URL", "amqp://guest:guest@localhost:5672/%2f")
    # Point OLLAMA to a dummy URL to avoid accidental calls in unit tests
    monkeypatch.setenv("OLLAMA_URL", "http://localhost:11434")
    # Default model for tests
    monkeypatch.setenv("DEEPSEEK_MODEL", "qwen2.5:0.5b")
    yield
