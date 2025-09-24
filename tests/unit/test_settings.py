import importlib
import os


def test_settings_defaults(monkeypatch):
    # Clear env to test defaults
    for key in ["DEEPSEEK_MODEL"]:
        monkeypatch.delenv(key, raising=False)

    from app.common import settings as settings_module
    importlib.reload(settings_module)

    s = settings_module.settings
    assert s.amqp_url == "amqp://guest:guest@rabbitmq:5672/"
    assert s.ollama_url == "http://ollama:11434"
    assert s.ollama_model == "qwen3:1.7b"
    assert s.output_dir.endswith("output/grading-results.csv")


def test_settings_deepseek_model_from_env(monkeypatch):
    monkeypatch.setenv("DEEPSEEK_MODEL", "deepseek-r1:1.5b")

    from app.common import settings as settings_module
    importlib.reload(settings_module)

    assert settings_module.settings.ollama_model == "deepseek-r1:1.5b"
