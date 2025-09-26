# app/services/extraction/extraction_pipeline.py
from typing import List, Dict, List as TList, Tuple, Any
from app.services.extraction.interfaces.ISanitizer import ISanitizer
from app.services.extraction.interfaces.IExtractor import IExtractor
import app.services.extraction.util.encryption as encryption

class ExtractionPipeline:
    def __init__(self, extractors: List[IExtractor], sanitizers: List[ISanitizer]):
        self.extractors = extractors
        self.sanitizers = sanitizers

    async def run(self, text: str) -> Tuple[str, Dict[str, Any]]:
        current_text = text
        removed_all: Dict[str, TList[str]] = {}

        for e in self.extractors:
            out = await e.extract(current_text)
            if isinstance(out, tuple) and len(out) == 2:
                new_text, removed = out
            else:
                new_text, removed = out, {}
            current_text = new_text
            for k, vals in (removed or {}).items():
                if not vals:
                    continue
                removed_all.setdefault(k, []).extend(vals)

        for s in self.sanitizers:
            current_text = await s.sanitize(current_text)

        _, encrypted_data = encryption.encrypt_data(removed_all)

        llm_sanitizers = [s for s in self.sanitizers if getattr(s, "llm_available", False)]
        llm_available = bool(llm_sanitizers)
        model_name = getattr(llm_sanitizers[0], "model_name", None) if llm_sanitizers else None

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

    