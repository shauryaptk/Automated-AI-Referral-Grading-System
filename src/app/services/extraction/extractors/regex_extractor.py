import re
from typing import Dict, List, Tuple
from app.services.extraction.interfaces.IExtractor import IExtractor
from app.services.extraction.data.regex_patterns import PATTERNS

class RegexExtractor(IExtractor):
    """
    Extracts and sanitises sensitive information from text using regex patterns.
    
    This class implements the IExtractor interface to identify and remove personally
    identifiable information (PII) and other sensitive data from text content. It uses
    predefined regex patterns to find matches and replaces them with placeholder text,
    while keeping track of all removed items for potential re-identification or auditing.
    
    The extraction process handles different pattern structures including:
    - Email addresses (single capture group)
    - Standalone names (single capture group)
    - Other patterns with multiple capture groups (extracts the second group)
    
    Returns both the sanitised text and a dictionary of all extracted sensitive information.
    """
    async def extract(self, text: str) -> Tuple[str, Dict[str, List[str]]]:
        sanitized_text = text
        removed_items = {}

        for pattern_name, pattern_data in PATTERNS.items():
            matches = re.findall(pattern_data["Pattern"], sanitized_text, re.IGNORECASE)
            if matches:
                # Handle different pattern structures
                if pattern_name == "email_addresses":
                    # Email pattern captures the whole email as a single group
                    removed_items[pattern_name] = matches if isinstance(matches[0], str) else [m for m in matches]
                elif pattern_name in ["standalone_names"]:
                    # Single capture group patterns
                    removed_items[pattern_name] = matches if isinstance(matches[0], str) else [m for m in matches]
                else:
                    # Two capture group patterns - take the second group (the actual data)
                    if isinstance(matches[0], tuple):
                        removed_items[pattern_name] = [match[1] for match in matches]
                    else:
                        removed_items[pattern_name] = matches
                
                sanitized_text = re.sub(
                    pattern_data["Pattern"],
                    pattern_data["Replacement"],
                    sanitized_text,
                    flags=re.IGNORECASE,
                )

        return sanitized_text, removed_items
        
        