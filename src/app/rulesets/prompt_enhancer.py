"""
Flexible ruleset system that enhances LLM prompts rather than replacing them.
"""

from typing import Optional, Dict, Any
from app.rulesets.models import MedicalRuleset
from app.rulesets.loader import get_ruleset
import logging

logger = logging.getLogger(__name__)


class RulesetPromptEnhancer:
    """Converts structured rulesets into enhanced LLM prompts."""
    
    def enhance_prompt_with_ruleset(
        self, 
        base_prompt: str, 
        ruleset: MedicalRuleset,
        referral_text: str
    ) -> str:
        """Enhance a base LLM prompt with structured ruleset information."""
        
        # Build the ruleset guidance section
        ruleset_guidance = self._build_ruleset_guidance(ruleset)
        
        enhanced_prompt = f"""You are an expert clinical assistant AI for {ruleset.specialty.replace('_', ' ').title()} referrals.

{base_prompt}

STRUCTURED GRADING GUIDANCE:
{ruleset_guidance}

REFERRAL TO EVALUATE:
---
{referral_text}
---

Please provide your assessment as a JSON object with:
- "eligibility_grade": "Accept", "Decline", or "Manual Review"  
- "priority_grade": "P1 - Urgent", "P2 - Semi-urgent", "P3 - Routine", or "N/A"
- "total_score": numerical score based on criteria met
- "reasoning": detailed explanation of your decision
- "criteria_analysis": brief notes on key criteria you evaluated

JSON Response:"""

        return enhanced_prompt
    
    def _build_ruleset_guidance(self, ruleset: MedicalRuleset) -> str:
        """Convert ruleset structure into human-readable guidance for the LLM."""
        guidance_parts = []
        
        guidance_parts.append(f"Ruleset: {ruleset.name}")
        guidance_parts.append(f"Description: {ruleset.description}")
        
        if ruleset.clinical_guidelines:
            guidance_parts.append(f"Based on: {', '.join(ruleset.clinical_guidelines)}")
        
        guidance_parts.append("")
        
        for section in ruleset.sections:
            section_text = f"**{section.name.upper()}:**"
            guidance_parts.append(section_text)
            guidance_parts.append(f"Purpose: {section.description}")
            
            if section.section_type == "exclusion":
                guidance_parts.append("EXCLUSION CRITERIA - If ANY of these fail, automatically DECLINE:")
            elif section.section_type == "inclusion": 
                guidance_parts.append("INCLUSION CRITERIA - Must meet at least ONE to be eligible:")
            elif section.section_type == "scoring":
                guidance_parts.append("PRIORITY SCORING - Award points for each criterion met:")
            
            for criteria in section.criteria:
                points_text = f" (+{criteria.points} pts)" if criteria.points else ""
                required_text = " [REQUIRED]" if criteria.required else ""
                criteria_line = f"- {criteria.description}{points_text}{required_text}"
                guidance_parts.append(criteria_line)
            
            guidance_parts.append("")
        
        # Add priority ranges
        if ruleset.priority_ranges:
            guidance_parts.append("**PRIORITY LEVELS:**")
            for priority in sorted(ruleset.priority_ranges, key=lambda p: p.min_score, reverse=True):
                max_text = f"-{priority.max_score}" if priority.max_score else "+"
                score_range = f"{priority.min_score}{max_text} pts"
                guidance_parts.append(f"- {priority.level}: {score_range} - {priority.description}")
            guidance_parts.append("")
        
        # Add general guidance
        guidance_parts.append("**EVALUATION APPROACH:**")
        guidance_parts.append("1. Check exclusion criteria first - any failure = automatic decline")
        guidance_parts.append("2. Verify inclusion criteria - must meet at least one")
        guidance_parts.append("3. Calculate priority score by awarding points for met criteria")
        guidance_parts.append("4. Use clinical judgment for edge cases or missing information")
        guidance_parts.append("5. Be explicit about your reasoning and scoring")
        
        return "\n".join(guidance_parts)


def get_enhanced_prompt(
    base_prompt: str,
    referral_text: str, 
    ruleset_id: Optional[str] = None
) -> str:
    """
    Get an enhanced prompt with optional ruleset guidance.
    
    Args:
        base_prompt: Base LLM prompt
        referral_text: Referral content to evaluate
        ruleset_id: Optional ruleset ID to enhance the prompt
    
    Returns:
        Enhanced prompt string (or base prompt if no ruleset)
    """
    if not ruleset_id:
        # No ruleset - return base prompt with referral
        return f"""{base_prompt}

REFERRAL TO EVALUATE:
---
{referral_text}
---

Please provide your assessment as a JSON object with:
- "eligibility_grade": "Accept", "Decline", or "Manual Review"
- "priority_grade": "P1 - Urgent", "P2 - Semi-urgent", "P3 - Routine", or "N/A"  
- "reasoning": your justification for the decision

JSON Response:"""
    
    try:
        ruleset = get_ruleset(ruleset_id)
        if not ruleset:
            logger.warning(f"Ruleset {ruleset_id} not found, using base prompt")
            return get_enhanced_prompt(base_prompt, referral_text, None)
        
        enhancer = RulesetPromptEnhancer()
        return enhancer.enhance_prompt_with_ruleset(base_prompt, ruleset, referral_text)
        
    except Exception as e:
        logger.error(f"Error enhancing prompt with ruleset {ruleset_id}: {e}")
        return get_enhanced_prompt(base_prompt, referral_text, None)