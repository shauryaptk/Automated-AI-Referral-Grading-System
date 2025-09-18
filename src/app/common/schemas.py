from pydantic import BaseModel
from typing import Optional, List

class ReferralPayload(BaseModel):
    ref_id: str

    #Unstructured data
    content: Optional[str] = None  # Raw text content from PDF
    ruleset_id: Optional[str] = None  # Optional ruleset for enhanced processing

    #Structured
    patient_names: Optional[str] = None
    patient_dob: Optional[str] = None  
    patient_nhi: Optional[str] = None

    #add other required fields

class ExtractedPayload(BaseModel):
    ref_id: str
    sanitized_content: str  # Content with sensitive data removed
    extracted_metadata: dict  # Any metadata extracted during processing
    ruleset_id: Optional[str] = None  # Optional ruleset for enhanced processing

    validation_status: str = "complete"  # "complete" or "incomplete"

class MissingFieldsPayload(BaseModel):
    ref_id: str
    referral_data: ReferralPayload
    missing_fields: List[str]
    validation_status: str = "incomplete"
    flagged_at: str
    requires_manual_review: bool = True

class GradedPayload(BaseModel):
    ref_id: str

class ReportPayload(BaseModel):
    ref_id: str