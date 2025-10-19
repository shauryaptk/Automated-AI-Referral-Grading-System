# Clinical Rulesets System

Evidence-based clinical grading criteria for specialty-specific referral evaluation.

## Structure

Rulesets are JSON files in `definitions/` directory defining:

- **Exclusion Criteria** - Auto-decline if ANY fails
- **Inclusion Criteria** - Must meet at least ONE
- **Scoring Criteria** - Points for priority calculation
- **Priority Ranges** - Score → Priority level mapping

## Usage

### Load Ruleset

```python
from app.rulesets.loader import get_ruleset

ruleset = get_ruleset("bariatric_surgery_v1")
print(ruleset.name)  # "Bariatric Surgery Referral Grading"
print(len(ruleset.sections))  # 3
```

### List Available Rulesets

```python
from app.rulesets.loader import list_available_rulesets

rulesets = list_available_rulesets()
# ["bariatric_surgery_v1", ...]
```

### Enhance Prompt with Ruleset

```python
from app.rulesets.prompt_enhancer import get_enhanced_prompt

# Convert ruleset to natural language for LLM
enhanced = get_enhanced_prompt(
    base_prompt="Evaluate this referral...",
    referral_text="Patient data...",
    ruleset_id="bariatric_surgery_v1"
)

# Use with LLM
result = await llm.generate(prompt=enhanced)
```

## JSON Schema

```json
{
  "id": "bariatric_surgery_v1",
  "name": "Bariatric Surgery Referral Grading",
  "specialty": "Bariatric Surgery",
  "sections": [
    {
      "id": "exclusion_criteria",
      "section_type": "exclusion",
      "criteria": [
        {
          "id": "age_requirement",
          "description": "Patient age between 18-65",
          "weight": 0,
          "required": true
        }
      ],
      "scoring_method": "all_required"
    }
  ],
  "priority_ranges": [
    {
      "level": "P1 - Urgent",
      "min_score": 20,
      "max_score": 999,
      "description": "Requires immediate attention"
    }
  ]
}
```

## Example: Bariatric Surgery

**Exclusion Criteria** (auto-decline if failed):
- Age 18-65 years
- Non-smoker or quit smoking

**Inclusion Criteria** (must meet one):
- BMI ≥ 40.0 (10 points)
- BMI ≥ 35.0 + comorbidities (8 points)

**Priority Scoring**:
- Previous weight loss attempts (+5 pts)
- Psychological assessment (+3 pts)
- MDT discussion (+2 pts)

**Priority Levels**:
- P1 (20+ pts) - Urgent
- P2 (10-19 pts) - Semi-urgent
- P3 (0-9 pts) - Routine

## Creating New Rulesets

1. Create JSON file in `definitions/`
2. Follow schema structure
3. Define sections with criteria
4. Set priority ranges
5. Load with `get_ruleset(ruleset_id)`
