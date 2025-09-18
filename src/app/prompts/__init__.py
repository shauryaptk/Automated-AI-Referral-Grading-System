"""
Modular prompt system for medical referral processing.

This module provides a template-based system for managing LLM prompts:
- Base prompts stored as text files
- Variable substitution with {{variable}} syntax  
- Reusable templates for different evaluation types
"""

from .manager import (
    PromptManager,
    get_prompt_manager,
    load_prompt_template,
    render_prompt
)

__all__ = [
    "PromptManager",
    "get_prompt_manager", 
    "load_prompt_template",
    "render_prompt"
]