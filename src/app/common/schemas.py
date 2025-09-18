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
    missing_information: str
    validation_status: str = "incomplete"
    flagged_at: str
    requires_manual_review: bool = True
    decline_reason: Optional[str] = None  # Full LLM reasoning for decline
    
    # Optional: Include sanitized content if needed by reporting
    sanitized_content: Optional[str] = None

class GradedPayload(BaseModel):
    ref_id: str
    llm_response: str  # Raw LLM JSON response
    eligibility_grade: str  # Accept/Decline/Manual Review
    priority_grade: Optional[str] = None  # P1-P3 or N/A
    total_score: Optional[int] = None
    reasoning: Optional[str] = None
    criteria_analysis: Optional[str] = None
    missing_information: Optional[str] = None  # Present if declined due to missing info

class ReportPayload(BaseModel):
    ref_id: str