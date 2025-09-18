"""
Simple ruleset loader - loads JSON rulesets from disk.
"""

import json
from pathlib import Path
from typing import Optional
from app.rulesets.models import MedicalRuleset
import logging

logger = logging.getLogger(__name__)


def get_ruleset(ruleset_id: str) -> Optional[MedicalRuleset]:
    """Load a ruleset by ID from the definitions directory."""
    
    # Get the definitions directory relative to this file
    rulesets_dir = Path(__file__).parent / "definitions"
    ruleset_file = rulesets_dir / f"{ruleset_id}.json"
    
    if not ruleset_file.exists():
        logger.warning(f"Ruleset file not found: {ruleset_file}")
        return None
    
    try:
        logger.debug(f"Loading ruleset from {ruleset_file}")
        with open(ruleset_file, 'r') as f:
            ruleset_data = json.load(f)
        
        # Validate and create ruleset model
        ruleset = MedicalRuleset(**ruleset_data)
        logger.debug(f"Successfully loaded ruleset: {ruleset.id}")
        return ruleset
        
    except Exception as e:
        logger.error(f"Failed to load ruleset {ruleset_id}: {e}")
        return None


def list_available_rulesets() -> list[str]:
    """List all available ruleset IDs."""
    rulesets_dir = Path(__file__).parent / "definitions"
    
    if not rulesets_dir.exists():
        return []
    
    return [f.stem for f in rulesets_dir.glob("*.json")]