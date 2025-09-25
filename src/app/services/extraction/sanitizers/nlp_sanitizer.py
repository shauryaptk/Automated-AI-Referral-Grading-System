import asyncio, re
import spacy, medspacy
from app.services.extraction.interfaces.ISanitizer import ISanitizer
from app.services.extraction.data import placeholders as PH

class NLPSanitizer(ISanitizer):
    def __init__(self):
        self.nlp = spacy.load("en_core_web_sm", disable=["tagger","parser","lemmatizer"])
        self.med = medspacy.load()
        self.placeholder_values = tuple(PH.PLACEHOLDERS.values())

    async def sanitize(self, text: str) -> str:
        return await asyncio.to_thread(self._sync_sanitize, text)

    def _already_redacted(self, s: str) -> bool:
        return any(p in s for p in self.placeholder_values)

    # TODO: Increase ruleset size to improve quality.
    def _sync_sanitize(self, text: str) -> str:
        if not text:
            return text
        doc = self.nlp(text)

        spans = []
        for ent in doc.ents:
            if self._already_redacted(text[ent.start_char:ent.end_char]):
                continue
            if ent.label_ == "PERSON":
                repl = PH.PLACEHOLDERS["NAME"]
            elif ent.label_ == "ORG":
                repl = PH.PLACEHOLDERS["MED_CENTRE"]
            elif ent.label_ in {"FAC", "GPE", "LOC"} and len(ent.text.split()) > 1:
                repl = PH.PLACEHOLDERS["ADDR"]
            else:
                continue
            spans.append((ent.start_char, ent.end_char, repl))

        spans.sort(key=lambda t: t[0], reverse=True)
        out = list(text)
        for s, e, rep in spans:
            out[s:e] = rep
        return "".join(out)