import asyncio
from app.services.extraction.interfaces.ISanitizer import ISanitizer

class NLPSanitizer(ISanitizer):
    def __init__(self):
        import spacy, medspacy
        self.nlp = spacy.load("en_core_web_sm")
        self.med = medspacy.load()

    async def sanitize(self, text: str) -> str:
        return await asyncio.to_thread(self._sync_sanitize, text)

    def _sync_sanitize(self, text: str) -> str:
        _ = self.nlp(text)
        _ = self.med(text)
        return text