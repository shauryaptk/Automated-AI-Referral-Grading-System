from pydantic_settings import BaseSettings

class Settings(BaseSettings):
    amqp_url: str = "amqp://guest:guest@rabbitmq:5672/"
    q_referral: str = "Incoming_Referral"
    q_data: str = "Refined_Data"
    q_structured: str = "Structured_Data"
    q_reports: str = "Report_Data"

settings = Settings()
