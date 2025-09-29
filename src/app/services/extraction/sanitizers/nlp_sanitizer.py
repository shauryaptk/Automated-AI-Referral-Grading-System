import asyncio
from typing import List, Tuple
import spacy
from app.services.extraction.interfaces.ISanitizer import ISanitizer
from app.services.extraction.data import placeholders as PH

PERSON_LABS = {"PERSON"}
LOC_LABS = {"GPE", "LOC", "FAC"}
ORG_LABS = {"ORG"}

class NLPSanitizer(ISanitizer):
    def __init__(self):
        self.nlp = spacy.load("en_core_web_sm", disable=["tagger","parser","lemmatizer"])
        try:
            import medspacy
            self.med = medspacy.load()
        except Exception:
            self.med = None

        self.placeholder_values = tuple(PH.PLACEHOLDERS.values())

    async def sanitize(self, text: str) -> str:
        return await asyncio.to_thread(self._sync_sanitize, text)

    def _already_redacted(self, s: str) -> bool:
        return any(p in s for p in self.placeholder_values)

    def _sync_sanitize(self, text: str) -> str:
        if not text:
            return text

        doc = self.nlp(text)
        ents = list(doc.ents)
        if self.med:
            try:
                mdoc = self.med(text)
                ents.extend(mdoc.ents)
            except Exception:
                pass

        spans: List[Tuple[int,int,str]] = []
        seen = set()
        for ent in ents:
            s, e = ent.start_char, ent.end_char
            if (s, e) in seen:
                continue
            if self._already_redacted(text[s:e]):
                continue

            if ent.label_ in PERSON_LABS:
                repl = PH.PLACEHOLDERS["NAME"]
            elif ent.label_ in ORG_LABS:
                repl = PH.PLACEHOLDERS["MED_CENTRE"]
            elif ent.label_ in LOC_LABS and len(ent.text.split()) > 1:
                repl = PH.PLACEHOLDERS["ADDR"]
            else:
                continue

            seen.add((s, e))
            spans.append((s, e, repl))

        spans.sort(key=lambda t: t[0])
        merged: List[Tuple[int,int,str]] = []
        for s, e, rep in spans:
            if not merged or s > merged[-1][1]:
                merged.append((s, e, rep))
            else:
                ls, le, lrep = merged[-1]
                merged[-1] = (ls, max(le, e), lrep)

        out = list(text)
        for s, e, rep in reversed(merged):
            out[s:e] = rep
        return "".join(out)