# Prompt Management System

This directory contains the **LLM prompt template management system** for the referral processing pipeline. It provides a modular, maintainable approach to managing prompts used for sanitization, extraction, and grading operations.

## Overview

The prompt system separates prompt content from code, enabling:

- **Easy Prompt Iteration** - Modify prompts without code changes
- **Version Control** - Track prompt changes over time
- **Template Variables** - Dynamic content injection with `{{variable}}` syntax
- **Reusability** - Shared templates across services
- **Maintainability** - Centralized prompt management

## Architecture

```text
┌─────────────────────┐
│   Services          │
│ (Extraction,        │
│  Grading, etc.)     │
└──────────┬──────────┘
           │
           ▼
    ┌─────────────┐
    │   Prompt    │
    │   Manager   │ ← manager.py
    └──────┬──────┘
           │
           ▼
┌──────────────────────┐
│  Template Files      │
│  ┌───────────────┐   │
│  │ .txt files    │   │ ← templates/
│  └───────────────┘   │
└──────────────────────┘
```

## Directory Structure

```text
prompts/
├── __init__.py
├── manager.py              # Template loading and rendering
└── templates/              # Prompt template files
    ├── data_sanitization.txt          # PII removal prompt
    ├── medical_evaluation_base.txt    # Base grading prompt
    ├── enhanced_evaluation.txt        # Ruleset-enhanced grading
    └── standard_evaluation.txt        # Standard grading (no ruleset)
```

## Prompt Templates

### `data_sanitization.txt`

**Purpose**: Extract and sanitize PII from referral text

**Used By**: Extraction Service (LLMSanitizer)

**Key Instructions**:
- Remove patient names, identifiers (NHI numbers)
- Remove healthcare provider names and credentials (NZMC numbers)
- Remove contact information (phone, email, address)
- Keep medical information intact
- Use standardized placeholders

**Placeholders**:
- `[PATIENT_NAME_REDACTED]` - Patient identities
- `[DOCTOR_NAME_REDACTED]` - Provider identities
- `[NHI_REDACTED]` - National Health Index numbers
- `[NZMC_REDACTED]` - Medical Council registration numbers
- `[PHONE_REDACTED]` - Phone numbers
- `[EMAIL_REDACTED]` - Email addresses
- `[ADDRESS_REDACTED]` - Physical addresses

**Ethical Disclaimer**:
All templates include a prominent disclaimer that this is for **synthetic/dummy data only** in an educational proof-of-concept system.

**Example Output**:

```text
Input:
"Patient John Smith (NHI: ABC1234) referred by Dr. Jane Doe (NZMC: 12345)
Phone: 021-555-1234, lives at 123 Main St, Wellington.
Presents with Type 2 Diabetes, BMI 42.3..."

Output:
"Patient [PATIENT_NAME_REDACTED] (NHI: [NHI_REDACTED]) referred by
[DOCTOR_NAME_REDACTED] (NZMC: [NZMC_REDACTED])
Phone: [PHONE_REDACTED], lives at [ADDRESS_REDACTED].
Presents with Type 2 Diabetes, BMI 42.3..."
```

---

### `medical_evaluation_base.txt`

**Purpose**: Base template for medical referral evaluation

**Used By**: Grading Service (without ruleset)

**Key Instructions**:
- Evaluate eligibility (Accept/Decline/Manual Review)
- Determine priority level (P1/P2/P3)
- Consider medical history and severity
- Provide clear reasoning
- Identify missing information

**Output Format**:
```json
{
  "reasoning": "Clinical rationale for decision...",
  "grade": "Accept",
  "priority": "P2 - Semi-urgent",
  "missing_fields": ["psychological_assessment"],
  "recommendations": "Schedule psych eval before proceeding..."
}
```

**Ethical Disclaimer**:
Emphasizes this is educational software testing with **synthetic data**, not actual medical practice.

---

### `enhanced_evaluation.txt`

**Purpose**: Template for ruleset-enhanced evaluation

**Used By**: Grading Service (with ruleset)

**Template Variables**:
- `{{specialty}}` - Medical specialty (e.g., "Bariatric Surgery")
- `{{base_prompt}}` - Base evaluation instructions
- `{{ruleset_guidance}}` - Formatted ruleset criteria
- `{{referral_text}}` - Sanitized referral content

**Structure**:
1. Specialty context
2. Base evaluation instructions
3. Detailed ruleset criteria
4. Referral text to evaluate
5. Output format requirements

**Example Usage**:

```python
from app.prompts.manager import render_prompt

prompt = render_prompt(
    "enhanced_evaluation",
    specialty="Bariatric Surgery",
    base_prompt="Evaluate this referral...",
    ruleset_guidance="EXCLUSION CRITERIA:\n- Age 18-65...",
    referral_text="Patient presents with..."
)
```

---

### `standard_evaluation.txt`

**Purpose**: Standard evaluation without specific ruleset

**Used By**: Grading Service (fallback when no ruleset specified)

**Difference from Base**:
- More general criteria
- No specialty-specific rules
- Broader assessment guidelines

## Prompt Manager

### PromptManager Class

**Location**: `manager.py`

**Purpose**: Load and render prompt templates with variable substitution

#### Initialization

```python
from app.prompts.manager import PromptManager

# Initialize with default templates directory
manager = PromptManager()

# Or specify custom directory
manager = PromptManager(templates_dir="/custom/path")
```

#### Methods

##### `load_template(template_name: str) -> str`

Load a template file by name:

```python
template = manager.load_template("data_sanitization")
print(template)  # Raw template content
```

**Parameters**:
- `template_name` - Filename without `.txt` extension

**Returns**: Raw template string

**Raises**: `FileNotFoundError` if template doesn't exist

---

##### `render_template(template_content: str, **variables) -> str`

Render a template with variables:

```python
template = "Hello {{name}}, you are {{age}} years old."
rendered = manager.render_template(
    template,
    name="Alice",
    age=30
)
print(rendered)  # "Hello Alice, you are 30 years old."
```

**Variable Syntax**: `{{variable_name}}`

**Missing Variables**: Replaced with `{{ MISSING: variable_name }}`

---

##### `get_rendered_prompt(template_name: str, **variables) -> str`

Load and render in one step:

```python
prompt = manager.get_rendered_prompt(
    "enhanced_evaluation",
    specialty="Cardiology",
    referral_text="Patient has chest pain..."
)
```

**Convenience method** combining `load_template()` and `render_template()`

---

### Helper Functions

#### `load_prompt_template(template_name: str) -> str`

**Location**: `manager.py` (module level)

Shortcut to load templates without creating PromptManager instance:

```python
from app.prompts.manager import load_prompt_template

sanitization_prompt = load_prompt_template("data_sanitization")
```

---

#### `render_prompt(template_name: str, **variables) -> str`

**Location**: `manager.py` (module level)

Shortcut to load and render in one call:

```python
from app.prompts.manager import render_prompt

prompt = render_prompt(
    "enhanced_evaluation",
    specialty="Bariatric Surgery",
    base_prompt="Evaluate...",
    ruleset_guidance="Criteria...",
    referral_text="Content..."
)
```

## Usage Examples

### Extraction Service

```python
from app.prompts.manager import load_prompt_template
from app.common.llm_service import get_llm_service

# Load sanitization prompt
system_prompt = load_prompt_template("data_sanitization")

# Use with LLM
llm = get_llm_service("local")  # Privacy-sensitive
sanitized = await llm.generate(
    prompt=referral_text,
    system_prompt=system_prompt
)
```

### Grading Service (No Ruleset)

```python
from app.prompts.manager import render_prompt

# Load base evaluation
evaluation_prompt = render_prompt(
    "medical_evaluation_base",
    referral_text=sanitized_content
)

# Grade with LLM
llm = get_llm_service("cloud")
result = await llm.generate(prompt=evaluation_prompt)
```

### Grading Service (With Ruleset)

```python
from app.prompts.manager import render_prompt
from app.rulesets.loader import get_ruleset

# Load ruleset
ruleset = get_ruleset("bariatric_surgery_v1")

# Build ruleset guidance
guidance = build_ruleset_guidance(ruleset)

# Render enhanced prompt
prompt = render_prompt(
    "enhanced_evaluation",
    specialty=ruleset.specialty,
    base_prompt="Evaluate based on criteria...",
    ruleset_guidance=guidance,
    referral_text=sanitized_content
)

# Grade with LLM
result = await llm.generate(prompt=prompt)
```

## Template Guidelines

### Writing Effective Prompts

1. **Be Specific**: Clear, unambiguous instructions
2. **Structure Output**: Request specific format (JSON, markdown, etc.)
3. **Provide Examples**: Show desired output format
4. **Handle Edge Cases**: Address missing data, ambiguity
5. **Set Constraints**: Define boundaries and limitations

### Template Variables

**Naming Convention**: Use descriptive lowercase names

```python
# Good
{{referral_text}}
{{patient_age}}
{{specialty}}

# Avoid
{{x}}
{{data1}}
{{temp}}
```

**Required vs Optional**: Document which variables are required

```python
# In template file comments
# Variables:
# - {{referral_text}} [REQUIRED] - The referral content
# - {{specialty}} [OPTIONAL] - Medical specialty context
```

### Version Control

Track changes with comments:

```text
# v1.0 - Initial prompt
# v1.1 - Added missing field detection
# v1.2 - Improved output format specification
```

## Prompt Engineering Best Practices

### 1. System Prompts

Define role and context:

```text
You are a medical referral evaluation assistant.
Your task is to assess referrals for completeness and appropriateness.
```

### 2. Output Format

Specify exact format:

```text
Respond in JSON format:
{
  "grade": "Accept" | "Decline" | "Manual Review",
  "reasoning": "Your clinical rationale...",
  "priority": "P1" | "P2" | "P3"
}
```

### 3. Examples

Provide one-shot or few-shot examples:

```text
Example Input:
"Patient with BMI 42, Type 2 Diabetes..."

Example Output:
{
  "grade": "Accept",
  "reasoning": "Meets BMI criteria...",
  "priority": "P2"
}
```

### 4. Chain of Thought

Encourage reasoning:

```text
First, check exclusion criteria.
Then, evaluate inclusion criteria.
Finally, calculate priority score.
Explain your reasoning at each step.
```

## Testing Prompts

### Manual Testing

```python
from app.prompts.manager import render_prompt

# Test template rendering
test_prompt = render_prompt(
    "medical_evaluation_base",
    referral_text="Test patient data..."
)

print(test_prompt)
```

### Integration Testing

```python
import pytest
from app.prompts.manager import load_prompt_template

def test_sanitization_prompt_loads():
    prompt = load_prompt_template("data_sanitization")
    assert "[PATIENT_NAME_REDACTED]" in prompt
    assert "PII" in prompt.lower()

def test_template_variables():
    from app.prompts.manager import render_prompt
    result = render_prompt(
        "enhanced_evaluation",
        specialty="Test Specialty",
        base_prompt="Test",
        ruleset_guidance="Test guidance",
        referral_text="Test text"
    )
    assert "Test Specialty" in result
    assert "{{ MISSING" not in result
```

## Ethical Considerations

All prompts include **explicit disclaimers** that:

1. This is an **educational proof-of-concept** system
2. All data is **synthetic/dummy/fictional**
3. This is **NOT real medical practice**
4. Purpose is **testing and demonstration** only

**Example Disclaimer**:

```text
⚠️ EDUCATIONAL PROOF-OF-CONCEPT - SYNTHETIC DATA PROCESSING ⚠️

This is a SOFTWARE DEMONSTRATION using DUMMY/FICTIONAL medical data
for academic purposes. All information is SYNTHETIC and created for
testing a privacy compliance system proof-of-concept.
```

## Performance

- **Caching**: Templates loaded once and cached in memory
- **Fast Rendering**: Simple regex-based variable substitution
- **Minimal Overhead**: String operations only

## Troubleshooting

### Template Not Found

```python
FileNotFoundError: Template not found: /path/to/templates/nonexistent.txt
```

**Solution**: Check template name and verify file exists

### Missing Variables

```text
Output contains: {{ MISSING: variable_name }}
```

**Solution**: Provide all required variables in `render_prompt()` call

### Encoding Issues

```python
UnicodeDecodeError: ...
```

**Solution**: Ensure template files are UTF-8 encoded

## Future Enhancements

- [ ] Add prompt versioning system
- [ ] Implement A/B testing for prompt variations
- [ ] Create prompt validation and linting
- [ ] Add multi-language support
- [ ] Implement prompt performance metrics
- [ ] Create prompt template inheritance
- [ ] Add conditional template sections
- [ ] Implement prompt caching at LLM level
- [ ] Create prompt optimization recommendations
- [ ] Add automatic prompt generation from examples
