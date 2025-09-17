from pydantic import BaseModel
from typing import Optional

class ReferralPayload(BaseModel):
    ref_id: str
    content: Optional[str] = None  # Raw text content from PDF

class ExtractedPayload(BaseModel):
    ref_id: str
    sanitized_content: str  # Content with sensitive data removed
    extracted_metadata: dict  # Any metadata extracted during processing

class GradedPayload(BaseModel):
    ref_id: str

class ReportPayload(BaseModel):
    ref_id: str