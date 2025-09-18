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

    # Ollama LLM settings
    ollama_url: str = "http://ollama:11434"
    ollama_model: str = os.getenv("DEEPSEEK_MODEL", "qwen2.5:3b")

    # Output settings
    output_dir: str = "output/grading-results.csv"


settings = Settings()
