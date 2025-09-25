from typing import List
from app.common.settings import settings
from app.services.extraction.interfaces.ISanitizer import ISanitizer
from app.services.extraction.interfaces.IExtractor import IExtractor
import app.services.extraction.util.encryption as encryption

class ExtractionPipeline:
    def __init__(self, extractors: List[IExtractor], sanitizers: List[ISanitizer]):
        self.extractors = extractors
        self.sanitizers = sanitizers

    async def run(self, text: str):
        current = text
        for e in self.extractors:
            current = await e.extract(current)
        redacted, removed = current

        current = redacted
        for s in self.sanitizers:
            current = await s.sanitize(current)

        encryption_key, encrypted_data = encryption.encrypt_data(removed)

        llm_sanitizers = [s for s in self.sanitizers if getattr(s, "llm_available", False)]
        llm_available = bool(llm_sanitizers)
        model_name = getattr(llm_sanitizers[0], "model_name", None) if llm_sanitizers else None

        metadata = {
            "regex_removed_items": removed,
            "encrypted_removed_items": encrypted_data,
            "original_length": len(text),
            "sanitized_length": len(redacted),
            "reduction_percentage": (
                round((1 - len(redacted) / len(text)) * 100, 2)
                if len(text) > 0
                else 0
            ),
            "llm_used": llm_available,
            "llm_status": "enabled" if llm_available else "disabled",
            "model_name": model_name,
        }

        return redacted, metadata
    