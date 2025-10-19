# app/services/extraction/extraction_pipeline.py
from typing import List, Dict, List as TList, Tuple, Any
from app.services.extraction.interfaces.ISanitizer import ISanitizer
from app.services.extraction.interfaces.IExtractor import IExtractor
import app.services.extraction.util.encryption as encryption

class ExtractionPipeline:
    """
    This class implements a data sanitization pipeline that processes text through
    multiple stages to identify, extract, and remove sensitive information. It combines regex-based
    extraction with NLP and LLM-based sanitization for thorough PII removal.
    
    The pipeline workflow:
    1. Runs text through configured extractors (e.g., regex patterns) to identify and remove PII
    2. Applies sanitizers (e.g., NLP, LLM) for additional intelligent sanitization
    3. Encrypts all extracted sensitive data for secure storage
    4. Generates metadata about the sanitization process
    """
    def __init__(self, extractors: List[IExtractor], sanitizers: List[ISanitizer]):
        """Initialize the pipeline with extractors and sanitizers for multi-stage sanitization."""
        self.extractors = extractors
        self.sanitizers = sanitizers

    async def run(self, text: str) -> Tuple[str, Dict[str, Any]]:
        """
        Processes text through all configured extractors and sanitizers sequentially,
        collecting removed items, encrypting sensitive data, and generating metadata
        about the sanitization process.
        """
        current_text = text
        removed_all: Dict[str, TList[str]] = {}

        # Run all extractors sequentially to identify and remove PII patterns
        for e in self.extractors:
            out = await e.extract(current_text)
            # Handle extractors that may return just text or (text, removed_items) tuple
            if isinstance(out, tuple) and len(out) == 2:
                new_text, removed = out
            else:
                new_text, removed = out, {}
            current_text = new_text
            # Aggregate all removed items by category
            for k, vals in (removed or {}).items():
                if not vals:
                    continue
                removed_all.setdefault(k, []).extend(vals)

        # Apply all sanitizers for additional intelligent sanitization
        for s in self.sanitizers:
            current_text = await s.sanitize(current_text)

        # Encrypt extracted sensitive data for secure storage
        _, encrypted_data = encryption.encrypt_data(removed_all)

        # Determine if LLM-based sanitization was available and used
        llm_sanitizers = [s for s in self.sanitizers if getattr(s, "llm_available", False)]
        llm_available = bool(llm_sanitizers)
        model_name = getattr(llm_sanitizers[0], "model_name", None) if llm_sanitizers else None

        # Build comprehensive metadata about the sanitization process
        metadata = {
            "regex_removed_items": removed_all,
            "encrypted_removed_items": encrypted_data,
            "original_length": len(text),
            "sanitized_length": len(current_text),
            "reduction_percentage": round((1 - len(current_text) / len(text)) * 100, 2) if text else 0,
            "llm_used": llm_available,
            "llm_status": "enabled" if llm_available else "disabled",
            "model_name": model_name,
        }
        return current_text, metadata

    