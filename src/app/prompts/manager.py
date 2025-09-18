"""
Modular prompt system for loading and rendering prompt templates.
"""

import re
from pathlib import Path
from typing import Dict, Any, Optional
import logging

logger = logging.getLogger(__name__)


class PromptManager:
    """Manages loading and rendering of prompt templates."""
    
    def __init__(self, templates_dir: Optional[Path] = None):
        """Initialize with templates directory."""
        if templates_dir is None:
            self.templates_dir = Path(__file__).parent / "templates"
        else:
            self.templates_dir = Path(templates_dir)
    
    def load_template(self, template_name: str) -> str:
        """Load a prompt template by name."""
        template_file = self.templates_dir / f"{template_name}.txt"
        
        if not template_file.exists():
            raise FileNotFoundError(f"Template not found: {template_file}")
        
        try:
            return template_file.read_text(encoding='utf-8').strip()
        except Exception as e:
            logger.error(f"Error loading template {template_name}: {e}")
            raise
    
    def render_template(self, template_content: str, **variables) -> str:
        """Render a template with variables using simple {{variable}} syntax."""
        
        def replace_var(match):
            var_name = match.group(1).strip()
            value = variables.get(var_name, f"{{{{ MISSING: {var_name} }}}}")
            return str(value) if value is not None else ""
        
        # Replace {{variable}} patterns
        rendered = re.sub(r'\{\{\s*([^}]+)\s*\}\}', replace_var, template_content)
        return rendered
    
    def get_rendered_prompt(self, template_name: str, **variables) -> str:
        """Load template and render with variables in one step."""
        template_content = self.load_template(template_name)
        return self.render_template(template_content, **variables)
    
    def list_available_templates(self) -> list[str]:
        """List all available template names (without .txt extension)."""
        if not self.templates_dir.exists():
            return []
        
        return [f.stem for f in self.templates_dir.glob("*.txt")]


# Global instance
_prompt_manager = None


def get_prompt_manager() -> PromptManager:
    """Get the global prompt manager instance."""
    global _prompt_manager
    if _prompt_manager is None:
        _prompt_manager = PromptManager()
    return _prompt_manager


def load_prompt_template(template_name: str) -> str:
    """Convenience function to load a template."""
    return get_prompt_manager().load_template(template_name)


def render_prompt(template_name: str, **variables) -> str:
    """Convenience function to render a template with variables."""
    return get_prompt_manager().get_rendered_prompt(template_name, **variables)