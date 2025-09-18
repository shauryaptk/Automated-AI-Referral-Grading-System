"""
Structured models for medical grading rulesets.
"""

from typing import Dict, List, Optional, Any, Union
from pydantic import BaseModel, Field
from enum import Enum


class RulesetType(str, Enum):
    """Types of medical rulesets available."""
    BARIATRIC_SURGERY = "bariatric_surgery"
    CARDIOLOGY = "cardiology" 
    ONCOLOGY = "oncology"
    ORTHOPEDIC = "orthopedic"
    GENERAL = "general"


class GradeOutcome(str, Enum):
    """Possible grading outcomes."""
    ACCEPT = "Accept"
    DECLINE = "Decline"  
    MANUAL_REVIEW = "Manual Review"


class PriorityLevel(str, Enum):
    """Priority levels for accepted referrals."""
    P1_URGENT = "P1 - Urgent"
    P2_SEMI_URGENT = "P2 - Semi-urgent"
    P3_ROUTINE = "P3 - Routine"


class CriteriaItem(BaseModel):
    """Individual criteria item within a ruleset section."""
    id: str = Field(..., description="Unique identifier for this criteria")
    description: str = Field(..., description="Human-readable description")
    points: Optional[int] = Field(None, description="Points awarded if criteria is met")
    weight: Optional[float] = Field(None, description="Weight/importance of this criteria")
    required: bool = Field(False, description="Whether this criteria is mandatory")
    data_fields: List[str] = Field(default_factory=list, description="Fields in referral data this criteria evaluates")


class RulesetSection(BaseModel):
    """A section within a ruleset (e.g., eligibility, priority assessment)."""
    id: str = Field(..., description="Unique identifier for this section")
    name: str = Field(..., description="Display name for this section")
    description: str = Field(..., description="What this section evaluates")
    section_type: str = Field(..., description="Type: 'exclusion', 'inclusion', 'scoring', 'assessment'")
    criteria: List[CriteriaItem] = Field(..., description="List of criteria in this section")
    scoring_method: Optional[str] = Field(None, description="How to combine criteria: 'sum', 'max', 'weighted_average'")
    pass_threshold: Optional[Union[int, float]] = Field(None, description="Minimum score to pass this section")
    
    
class PriorityRange(BaseModel):
    """Priority level based on score range."""
    level: PriorityLevel = Field(..., description="Priority level")
    min_score: Union[int, float] = Field(..., description="Minimum score for this priority")
    max_score: Optional[Union[int, float]] = Field(None, description="Maximum score (None = no upper limit)")
    description: str = Field(..., description="Description of this priority level")


class MedicalRuleset(BaseModel):
    """Complete medical grading ruleset."""
    id: str = Field(..., description="Unique ruleset identifier") 
    name: str = Field(..., description="Human-readable ruleset name")
    specialty: RulesetType = Field(..., description="Medical specialty this ruleset applies to")
    description: str = Field(..., description="What this ruleset is designed to evaluate")
    
    # Ruleset structure
    sections: List[RulesetSection] = Field(..., description="Ordered list of evaluation sections")
    priority_ranges: List[PriorityRange] = Field(default_factory=list, description="Priority levels based on scores")
    
    # Metadata
    created_by: str = Field(..., description="Author/organization that created this ruleset")
    created_date: str = Field(..., description="Creation date (ISO format)")
    last_modified: str = Field(..., description="Last modification date (ISO format)")
    clinical_guidelines: List[str] = Field(default_factory=list, description="References to clinical guidelines")
    
    # Configuration
    default_outcome: GradeOutcome = Field(GradeOutcome.MANUAL_REVIEW, description="Default outcome if evaluation is inconclusive")
    strict_mode: bool = Field(True, description="Whether to strictly enforce all criteria")
    
    class Config:
        """Pydantic configuration."""
        use_enum_values = True


class RulesetEvaluation(BaseModel):
    """Result of evaluating a referral against a ruleset."""
    ruleset_id: str = Field(..., description="ID of the ruleset used")
    referral_id: str = Field(..., description="ID of the referral evaluated")
    
    # Results
    final_outcome: GradeOutcome = Field(..., description="Final eligibility decision")
    priority_level: Optional[PriorityLevel] = Field(None, description="Priority if accepted")
    total_score: Union[int, float] = Field(..., description="Total calculated score")
    
    # Detailed results
    section_results: Dict[str, Dict[str, Any]] = Field(default_factory=dict, description="Results for each section")
    criteria_met: List[str] = Field(default_factory=list, description="List of criteria IDs that were met")
    criteria_failed: List[str] = Field(default_factory=list, description="List of criteria IDs that failed")
    
    # Explanation
    reasoning: str = Field(..., description="Human-readable explanation of the decision")
    confidence: Optional[float] = Field(None, description="Confidence score 0-1 for the evaluation")
    
    # Metadata
    evaluation_timestamp: str = Field(..., description="When this evaluation was performed")
    processing_time_ms: Optional[int] = Field(None, description="Time taken to process in milliseconds")