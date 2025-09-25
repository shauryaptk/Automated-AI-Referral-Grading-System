from pydantic_settings import BaseSettings
from dotenv import load_dotenv
import os
from pydantic import Field

load_dotenv()  # loads variables from .env into the process


class Settings(BaseSettings):
    amqp_url: str = "amqp://guest:guest@rabbitmq:5672/"
    q_referral: str = "Incoming_Referral"
    q_data: str = "Refined_Data"
    q_structured: str = "Structured_Data"
    q_reports: str = "Report_Data"
    q_events: str = "Ref_Process_Events"

    # Ollama LLM settings (Local)
    ollama_url: str = "http://ollama:11434"
    ollama_model: str = os.getenv("DEEPSEEK_MODEL", "qwen2.5:3b")
    ollama_context_length: int = 16384  # Increased from 4096

    # Gemini LLM settings (Cloud)
    gemini_api_key: str = os.getenv("GEMINI_API_KEY", "")
    gemini_model: str = os.getenv("GEMINI_MODEL", "gemini-2.5-flash")

    # LLM Provider settings
    # Default provider for sanitization (extraction) - use local for privacy
    sanitization_llm_provider: str = "local"  # "local" or "cloud"
    # Default provider for grading - use cloud for better reasoning
    grading_llm_provider: str = "cloud"  # "local" or "cloud"

    # Output settings
    output_dir: str = "output/grading-results.csv"


settings = Settings()
