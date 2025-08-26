from pydantic import BaseModel

class ReferralPayload(BaseModel):
    ref_id: str

class ExtractedPayload(BaseModel):
    ref_id: str

class GradedPayload(BaseModel):
    ref_id: str

class ReportPayload(BaseModel):
    ref_id: str