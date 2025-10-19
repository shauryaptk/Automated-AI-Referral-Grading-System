# Prompt Management System

LLM prompt template management with variable substitution.

## Templates

Located in `templates/` directory:

- `data_sanitization.txt` - PII removal prompt
- `medical_evaluation_base.txt` - Base grading prompt
- `enhanced_evaluation.txt` - Ruleset-enhanced grading
- `standard_evaluation.txt` - Standard grading (no ruleset)

## Usage

### Load and Render Template

```python
from app.prompts.manager import render_prompt

# Simple template
prompt = render_prompt(
    "data_sanitization",
    referral_text="Patient John Smith..."
)

# With multiple variables
prompt = render_prompt(
    "enhanced_evaluation",
    specialty="Bariatric Surgery",
    base_prompt="Evaluate eligibility...",
    ruleset_guidance="BMI >= 40.0...",
    referral_text="Patient presents..."
)
```

### PromptManager Class

```python
from app.prompts.manager import PromptManager

manager = PromptManager()

# Load template
template = manager.load_template("data_sanitization")

# Render with variables
rendered = manager.render_template(
    template,
    referral_text="Patient data..."
)
```

## Variable Syntax

Templates use `{{variable_name}}` syntax:

```text
Evaluate this referral for {{specialty}}:

{{referral_text}}

Apply these criteria:
{{ruleset_guidance}}
```

Missing variables are replaced with `{{ MISSING: variable_name }}`.

## Example: Grading Service

```python
from app.prompts.manager import render_prompt
from app.rulesets.prompt_enhancer import get_enhanced_prompt

# Load base prompt
base = render_prompt("medical_evaluation_base", referral_text=content)

# Enhance with ruleset
prompt = get_enhanced_prompt(
    base_prompt=base,
    referral_text=content,
    ruleset_id="bariatric_surgery_v1"
)

# Use with LLM
result = await llm.generate(prompt=prompt)
```
