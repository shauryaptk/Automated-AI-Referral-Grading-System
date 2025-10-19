# Clinical Rulesets System

This directory contains the **clinical grading rulesets** that define evidence-based criteria for evaluating medical referrals. Rulesets provide structured, specialty-specific guidelines that enhance LLM-based grading with explicit clinical rules.

## Overview

The ruleset system enables:

- **Evidence-Based Grading** - Apply clinical guidelines to referral evaluation
- **Specialty-Specific Criteria** - Different rules for different medical specialties
- **Structured Decision Making** - Explicit inclusion/exclusion criteria
- **Priority Assessment** - Score-based priority level assignment
- **Prompt Enhancement** - Convert rules into natural language for LLM prompts
- **Auditability** - Clear, traceable grading decisions

## Architecture

```text
┌─────────────────────┐
│  Grading Service    │
└──────────┬──────────┘
           │
           ▼
    ┌─────────────┐
    │   Ruleset   │
    │   Loader    │ ← loader.py
    └──────┬──────┘
           │
           ▼
┌──────────────────────┐
│  Ruleset Models      │ ← models.py
└──────────┬───────────┘
           │
           ▼
┌──────────────────────┐
│  Prompt Enhancer     │ ← prompt_enhancer.py
└──────────┬───────────┘
           │
           ▼
    ┌─────────────┐
    │  Enhanced   │
    │   Prompt    │
    └─────────────┘
```

## Directory Structure

```text
rulesets/
├── loader.py              # Load rulesets from JSON files
├── models.py              # Pydantic models for rulesets
├── prompt_enhancer.py     # Convert rulesets to LLM prompts
└── definitions/           # Ruleset JSON files
    └── bariatric_surgery_v1.json
```

## Ruleset Structure

### JSON Schema

Each ruleset is defined as a JSON file with this structure:

```json
{
  "id": "specialty_version",
  "name": "Human-Readable Name",
  "specialty": "specialty_type",
  "description": "What this ruleset evaluates",
  
  "sections": [
    {
      "id": "section_id",
      "name": "Section Name",
      "description": "Purpose of this section",
      "section_type": "exclusion|inclusion|scoring|assessment",
      "criteria": [
        {
          "id": "criteria_id",
          "description": "What to evaluate",
          "points": 10,
          "weight": 0.3,
          "required": true,
          "data_fields": ["bmi", "age"]
        }
      ],
      "scoring_method": "sum|max|weighted_average",
      "pass_threshold": 8
    }
  ],
  
  "priority_ranges": [
    {
      "level": "P1 - Urgent",
      "min_score": 20,
      "max_score": null,
      "description": "Requires immediate attention"
    }
  ],
  
  "created_by": "Author/Organization",
  "created_date": "2025-01-01",
  "last_modified": "2025-01-15",
  "clinical_guidelines": ["NICE NG43", "ASMBS Guidelines"],
  
  "default_outcome": "Manual Review",
  "strict_mode": true
}
```

## Section Types

### 1. Exclusion Criteria

**Purpose**: Automatic rejection if ANY criterion fails

**Example**:
```json
{
  "section_type": "exclusion",
  "criteria": [
    {
      "id": "age_criteria",
      "description": "Patient age must be between 18-65 years",
      "required": true
    },
    {
      "id": "smoking_status",
      "description": "Patient must be non-smoker or have quit",
      "required": true
    }
  ],
  "scoring_method": "all_required"
}
```

**Logic**: If patient is <18, >65, OR currently smoking → **Automatic Decline**

### 2. Inclusion Criteria

**Purpose**: Must meet at least ONE to be eligible

**Example**:
```json
{
  "section_type": "inclusion",
  "criteria": [
    {
      "id": "severe_obesity",
      "description": "BMI >= 40.0",
      "points": 10
    },
    {
      "id": "obesity_with_comorbidities",
      "description": "BMI >= 35.0 AND comorbidities present",
      "points": 8
    }
  ],
  "scoring_method": "max",
  "pass_threshold": 8
}
```

**Logic**: Must score ≥8 points by meeting at least one criterion

### 3. Scoring Criteria

**Purpose**: Calculate priority based on accumulated points

**Example**:
```json
{
  "section_type": "scoring",
  "criteria": [
    {
      "id": "documented_attempts",
      "description": "Previous weight loss attempts documented",
      "points": 5
    },
    {
      "id": "psych_assessment",
      "description": "Psychological assessment completed",
      "points": 3
    }
  ],
  "scoring_method": "sum"
}
```

**Logic**: Add points for each met criterion

### 4. Assessment Criteria

**Purpose**: Qualitative evaluation factors

**Example**:
```json
{
  "section_type": "assessment",
  "criteria": [
    {
      "id": "realistic_expectations",
      "description": "Patient demonstrates realistic expectations",
      "weight": 0.2
    }
  ]
}
```

**Logic**: Weighted factors in final decision

## Pydantic Models

### MedicalRuleset

**Location**: `models.py`

**Purpose**: Validates and structures ruleset data

**Fields**:

```python
class MedicalRuleset(BaseModel):
    id: str                              # "bariatric_surgery_v1"
    name: str                            # "Bariatric Surgery Referral Grading"
    specialty: RulesetType               # Enum: BARIATRIC_SURGERY, CARDIOLOGY, etc.
    description: str                     # Purpose of ruleset
    
    sections: List[RulesetSection]       # Evaluation sections
    priority_ranges: List[PriorityRange] # Score-to-priority mapping
    
    created_by: str                      # Author
    created_date: str                    # ISO date
    last_modified: str                   # ISO date
    clinical_guidelines: List[str]       # Reference docs
    
    default_outcome: GradeOutcome        # Fallback decision
    strict_mode: bool                    # Enforce all rules
```

### RulesetSection

**Purpose**: Represents a section within a ruleset

```python
class RulesetSection(BaseModel):
    id: str                     # "exclusion_criteria"
    name: str                   # "Initial Eligibility"
    description: str            # Section purpose
    section_type: str           # "exclusion|inclusion|scoring|assessment"
    criteria: List[CriteriaItem] # Individual criteria
    scoring_method: str         # "sum|max|weighted_average|all_required"
    pass_threshold: float       # Minimum score to pass
```

### CriteriaItem

**Purpose**: Individual evaluation criterion

```python
class CriteriaItem(BaseModel):
    id: str                    # "bmi_requirement"
    description: str           # "BMI >= 40.0"
    points: int                # Points if met (optional)
    weight: float              # Importance weight (optional)
    required: bool             # Mandatory criterion
    data_fields: List[str]     # Fields this evaluates ["bmi", "weight"]
```

### PriorityRange

**Purpose**: Maps scores to priority levels

```python
class PriorityRange(BaseModel):
    level: PriorityLevel       # Enum: P1_URGENT, P2_SEMI_URGENT, P3_ROUTINE
    min_score: float           # Minimum score for this level
    max_score: float           # Maximum score (None = no limit)
    description: str           # What this priority means
```

**Example**:
```python
PriorityRange(
    level="P1 - Urgent",
    min_score=20,
    max_score=None,  # 20+ points
    description="Requires immediate attention"
)
```

## Ruleset Loader

### `get_ruleset(ruleset_id: str) -> Optional[MedicalRuleset]`

**Location**: `loader.py`

**Purpose**: Load and validate a ruleset by ID

**Usage**:

```python
from app.rulesets.loader import get_ruleset

# Load bariatric surgery ruleset
ruleset = get_ruleset("bariatric_surgery_v1")

if ruleset:
    print(f"Loaded: {ruleset.name}")
    print(f"Sections: {len(ruleset.sections)}")
else:
    print("Ruleset not found")
```

**Returns**: `MedicalRuleset` object or `None` if not found

**File Location**: Looks in `definitions/{ruleset_id}.json`

---

### `list_available_rulesets() -> List[str]`

**Purpose**: Get all available ruleset IDs

**Usage**:

```python
from app.rulesets.loader import list_available_rulesets

rulesets = list_available_rulesets()
print(rulesets)  # ["bariatric_surgery_v1", "cardiology_v1", ...]
```

## Prompt Enhancement

### RulesetPromptEnhancer

**Location**: `prompt_enhancer.py`

**Purpose**: Convert structured rulesets into natural language guidance for LLMs

#### `enhance_prompt_with_ruleset()`

Convert ruleset to LLM-friendly format:

```python
from app.rulesets.prompt_enhancer import RulesetPromptEnhancer

enhancer = RulesetPromptEnhancer()

enhanced = enhancer.enhance_prompt_with_ruleset(
    base_prompt="Evaluate this referral...",
    ruleset=ruleset,
    referral_text="Patient data..."
)
```

**Output Example**:

```text
Ruleset: Bariatric Surgery Referral Grading
Description: Comprehensive grading criteria...
Based on: NICE NG43, ASMBS Guidelines

**INITIAL ELIGIBILITY (EXCLUSION CRITERIA):**
Purpose: Automatic exclusion criteria
EXCLUSION CRITERIA - If ANY of these fail, automatically DECLINE:
- Patient age must be between 18-65 years [REQUIRED]
- Patient must be non-smoker or have quit smoking [REQUIRED]

**CLINICAL CANDIDACY (INCLUSION CRITERIA):**
Purpose: Patient must meet at least one
INCLUSION CRITERIA - Must meet at least ONE to be eligible:
- BMI >= 40.0 (+10 pts)
- BMI >= 35.0 AND comorbidities present (+8 pts)

**PRIORITY SCORING:**
Purpose: Calculate priority level
PRIORITY SCORING - Award points for each criterion met:
- Previous weight loss attempts documented (+5 pts)
- Psychological assessment completed (+3 pts)

**PRIORITY LEVELS:**
- P1 - Urgent: 20+ pts - Requires immediate attention
- P2 - Semi-urgent: 10-19 pts - Schedule within 4 weeks
- P3 - Routine: 0-9 pts - Schedule as available

**EVALUATION APPROACH:**
1. Check exclusion criteria first - any failure = automatic decline
2. Verify inclusion criteria - must meet at least one
3. Calculate priority score by awarding points for met criteria
4. Use clinical judgment for edge cases or missing information
5. Be explicit about your reasoning and scoring
```

---

### `get_enhanced_prompt()`

**Location**: `prompt_enhancer.py` (module level)

**Purpose**: Shortcut to get enhanced prompt

**Usage**:

```python
from app.rulesets.prompt_enhancer import get_enhanced_prompt

enhanced = get_enhanced_prompt(
    base_prompt="Evaluate...",
    referral_text="Patient data...",
    ruleset_id="bariatric_surgery_v1"
)
```

**Logic**:
1. If `ruleset_id` provided → Load ruleset and enhance prompt
2. If `ruleset_id` is None → Return base prompt unchanged
3. If ruleset not found → Return base prompt with warning

## Example Ruleset: Bariatric Surgery

### File: `definitions/bariatric_surgery_v1.json`

**Sections**:

1. **Exclusion Criteria** (Auto-decline if failed)
   - Age 18-65 years
   - Non-smoker or quit smoking

2. **Inclusion Criteria** (Must meet at least one)
   - BMI ≥ 40.0 (10 points)
   - BMI ≥ 35.0 + comorbidities (8 points)

3. **Priority Scoring** (Additional points)
   - Previous weight loss attempts (5 points)
   - Psychological assessment (3 points)
   - Dietitian consultation (3 points)
   - MDT discussion (2 points)

**Priority Levels**:
- **P1 - Urgent**: 20+ points (High clinical need)
- **P2 - Semi-urgent**: 10-19 points (Moderate need)
- **P3 - Routine**: 0-9 points (Standard timeline)

**Clinical Guidelines**:
- NICE NG43 (Obesity)
- ASMBS Guidelines

## Usage in Grading Service

```python
from app.rulesets.loader import get_ruleset
from app.rulesets.prompt_enhancer import get_enhanced_prompt
from app.prompts.manager import load_prompt_template
from app.common.llm_service import get_llm_service

async def grade_referral(data: ExtractedPayload):
    # Get base grading prompt
    base_prompt = load_prompt_template("medical_evaluation_base")
    
    # Enhance with ruleset if provided
    if data.ruleset_id:
        enhanced_prompt = get_enhanced_prompt(
            base_prompt=base_prompt,
            referral_text=data.sanitized_content,
            ruleset_id=data.ruleset_id
        )
    else:
        # Use standard prompt
        enhanced_prompt = base_prompt
    
    # Grade with LLM
    llm = get_llm_service("cloud")
    result = await llm.generate(prompt=enhanced_prompt)
    
    return result
```

## Creating New Rulesets

### Step 1: Define JSON File

Create `definitions/new_specialty_v1.json`:

```json
{
  "id": "new_specialty_v1",
  "name": "New Specialty Referral Grading",
  "specialty": "general",
  "description": "Grading criteria for new specialty",
  
  "sections": [
    {
      "id": "basic_eligibility",
      "name": "Basic Eligibility",
      "section_type": "inclusion",
      "criteria": [
        {
          "id": "criterion_1",
          "description": "Meets criterion 1",
          "points": 5,
          "required": false,
          "data_fields": ["field1"]
        }
      ],
      "scoring_method": "sum",
      "pass_threshold": 5
    }
  ],
  
  "priority_ranges": [
    {
      "level": "P1 - Urgent",
      "min_score": 15,
      "max_score": null,
      "description": "High priority"
    },
    {
      "level": "P2 - Semi-urgent",
      "min_score": 8,
      "max_score": 14,
      "description": "Medium priority"
    },
    {
      "level": "P3 - Routine",
      "min_score": 0,
      "max_score": 7,
      "description": "Standard priority"
    }
  ],
  
  "created_by": "Clinical Team",
  "created_date": "2025-10-19",
  "last_modified": "2025-10-19",
  "clinical_guidelines": ["Guideline Reference"],
  
  "default_outcome": "Manual Review",
  "strict_mode": true
}
```

### Step 2: Validate

```python
from app.rulesets.loader import get_ruleset

ruleset = get_ruleset("new_specialty_v1")
if ruleset:
    print("✓ Ruleset valid")
else:
    print("✗ Validation failed")
```

### Step 3: Test

```python
from app.rulesets.prompt_enhancer import get_enhanced_prompt

prompt = get_enhanced_prompt(
    base_prompt="Test prompt",
    referral_text="Test data",
    ruleset_id="new_specialty_v1"
)

print(prompt)  # Verify enhanced prompt looks correct
```

## Versioning

**Convention**: `{specialty}_v{major}.{minor}`

**Examples**:
- `bariatric_surgery_v1` - Initial version
- `bariatric_surgery_v1.1` - Minor update
- `bariatric_surgery_v2` - Major revision

**When to Version**:
- **Major (v2)**: Breaking changes, criteria restructure
- **Minor (v1.1)**: Add criteria, adjust points
- **Patch (v1.0.1)**: Fix typos, clarify descriptions

## Best Practices

### 1. Evidence-Based Criteria

Base rulesets on published clinical guidelines:

```json
"clinical_guidelines": [
  "NICE NG43: Obesity identification, assessment and management",
  "ASMBS Guidelines for Metabolic and Bariatric Surgery"
]
```

### 2. Clear Descriptions

Write criteria that LLM can interpret:

```json
// Good
"BMI >= 40.0 OR (BMI >= 35.0 AND comorbidities present)"

// Poor
"Meets BMI requirements"
```

### 3. Appropriate Point Values

Scale points to reflect clinical importance:

```json
{
  "id": "severe_condition",
  "points": 15  // High importance
},
{
  "id": "minor_factor",
  "points": 2   // Low importance
}
```

### 4. Meaningful Thresholds

Set pass_threshold based on clinical consensus:

```json
{
  "pass_threshold": 8,  // At least 8 points required
  "scoring_method": "sum"
}
```

### 5. Document Data Fields

Specify which referral fields each criterion evaluates:

```json
{
  "id": "bmi_check",
  "data_fields": ["bmi", "weight", "height"],
  "description": "BMI >= 40.0"
}
```

## Testing Rulesets

### Unit Tests

```python
import pytest
from app.rulesets.loader import get_ruleset

def test_bariatric_ruleset_loads():
    ruleset = get_ruleset("bariatric_surgery_v1")
    assert ruleset is not None
    assert ruleset.id == "bariatric_surgery_v1"
    assert len(ruleset.sections) > 0

def test_ruleset_validation():
    ruleset = get_ruleset("bariatric_surgery_v1")
    
    # Check sections
    assert any(s.section_type == "exclusion" for s in ruleset.sections)
    assert any(s.section_type == "inclusion" for s in ruleset.sections)
    
    # Check priority ranges
    assert len(ruleset.priority_ranges) > 0
    assert all(p.min_score >= 0 for p in ruleset.priority_ranges)

def test_prompt_enhancement():
    from app.rulesets.prompt_enhancer import get_enhanced_prompt
    
    prompt = get_enhanced_prompt(
        base_prompt="Evaluate",
        referral_text="Test",
        ruleset_id="bariatric_surgery_v1"
    )
    
    assert "BMI" in prompt
    assert "EXCLUSION" in prompt
    assert "INCLUSION" in prompt
```

### Integration Tests

```python
async def test_grading_with_ruleset():
    from app.services.grading.worker import process_with_enhanced_llm
    from app.common.schemas import ExtractedPayload
    
    payload = ExtractedPayload(
        ref_id="test-uuid",
        sanitized_content="Patient with BMI 42...",
        extracted_metadata={},
        ruleset_id="bariatric_surgery_v1"
    )
    
    result = await process_with_enhanced_llm(payload, "bariatric_surgery_v1")
    
    assert "grade" in result.lower()
    assert any(p in result for p in ["Accept", "Decline", "P1", "P2", "P3"])
```

## Monitoring & Analytics

### Track Ruleset Usage

```python
from app.logger.db import SupabaseDB

db = SupabaseDB()

# Count grading by ruleset
response = db.client.table("grading")\
    .select("ruleset")\
    .execute()

from collections import Counter
ruleset_counts = Counter(r["ruleset"] for r in response.data)
print(ruleset_counts)
# {"bariatric_surgery_v1": 45, "standard": 23, ...}
```

### Analyze Outcomes

```python
# Get acceptance rate by ruleset
response = db.client.table("grading")\
    .select("ruleset, output")\
    .execute()

for ruleset_id in set(r["ruleset"] for r in response.data):
    ruleset_data = [r for r in response.data if r["ruleset"] == ruleset_id]
    accepts = sum(1 for r in ruleset_data if "Accept" in r["output"])
    rate = accepts / len(ruleset_data) * 100
    print(f"{ruleset_id}: {rate:.1f}% acceptance")
```

## Future Enhancements

- [ ] Add ruleset validation tool
- [ ] Implement ruleset versioning in database
- [ ] Create ruleset editor UI
- [ ] Add A/B testing for ruleset variations
- [ ] Implement automated ruleset optimization
- [ ] Add multi-specialty composite rulesets
- [ ] Create ruleset impact analysis reports
- [ ] Implement ruleset deprecation workflow
- [ ] Add machine learning for criteria weighting
- [ ] Create ruleset performance dashboards
