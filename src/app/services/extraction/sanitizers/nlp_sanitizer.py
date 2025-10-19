import asyncio
from typing import List, Tuple
import spacy
from app.services.extraction.interfaces.ISanitizer import ISanitizer
from app.services.extraction.data import placeholders as PH

PERSON_LABS = {"PERSON"}
LOC_LABS = {"GPE", "LOC", "FAC"}
ORG_LABS = {"ORG"}

class NLPSanitizer(ISanitizer):
    """
    This class implements the ISanitizer interface to perform advanced Named Entity Recognition (NER)
    on text content, identifying and replacing sensitive information such as names, locations, and
    organizations with standardized placeholders. It uses both general-purpose and medical-specific
    NLP models for comprehensive entity detection.
    
    The sanitization process:
    1. Runs text through spaCy NER pipeline to detect entities
    2. Optionally processes with MedSpaCy for medical entity detection
    3. Filters entities by type (PERSON, LOC, ORG, etc.)
    4. Maps entities to appropriate placeholders based on their labels
    5. Merges overlapping spans to prevent conflicts
    6. Replaces entities with placeholders in reverse order to maintain positions
    """
    def __init__(self):
        """Initialize the NLP sanitizer with spaCy and optional MedSpaCy models for entity recognition."""
       
        # Load spaCy model with only necessary components for efficiency
        self.nlp = spacy.load("en_core_web_sm", disable=["tagger","parser","lemmatizer"])
        try:
            import medspacy
            self.med = medspacy.load()
        except Exception:
            self.med = None

        self.placeholder_values = tuple(PH.PLACEHOLDERS.values())

    async def sanitize(self, text: str) -> str:
        """Run the synchronous sanitization process in a thread pool to maintain async compatibility."""
        return await asyncio.to_thread(self._sync_sanitize, text)

    def _already_redacted(self, s: str) -> bool:
        """Check if a text span contains placeholder values indicating it's already been redacted."""
        return any(p in s for p in self.placeholder_values)

    def _sync_sanitize(self, text: str) -> str:
        """Perform synchronous NLP-based entity recognition and replacement with placeholders."""
        if not text:
            return text

        # Extract entities using spaCy's NER pipeline
        doc = self.nlp(text)
        ents = list(doc.ents)
        
        # Add medical entities if MedSpaCy is available
        if self.med:
            try:
                mdoc = self.med(text)
                ents.extend(mdoc.ents)
            except Exception:
                pass

        # Build list of entity spans to replace with placeholders
        spans: List[Tuple[int,int,str]] = []
        seen = set()
        for ent in ents:
            s, e = ent.start_char, ent.end_char
            # Skip duplicate entity spans
            if (s, e) in seen:
                continue
            # Skip entities that are already redacted
            if self._already_redacted(text[s:e]):
                continue

            # Map entity types to appropriate placeholders
            if ent.label_ in PERSON_LABS:
                repl = PH.PLACEHOLDERS["NAME"]
            elif ent.label_ in ORG_LABS:
                repl = PH.PLACEHOLDERS["MED_CENTRE"]
            elif ent.label_ in LOC_LABS and len(ent.text.split()) > 1:
                # Only replace multi-word locations to avoid single-word false positives
                repl = PH.PLACEHOLDERS["ADDR"]
            else:
                continue

            seen.add((s, e))
            spans.append((s, e, repl))

        # Sort spans by start position for sequential processing
        spans.sort(key=lambda t: t[0])
     
        # Merge overlapping spans to prevent duplicate replacements
        merged: List[Tuple[int,int,str]] = []
        for s, e, rep in spans:
            # Add new span if no overlap with previous, otherwise extend the previous span
            if not merged or s > merged[-1][1]:
                merged.append((s, e, rep))
            else:
                ls, le, lrep = merged[-1]
                merged[-1] = (ls, max(le, e), lrep)

        # Replace entities with placeholders in reverse order to preserve positions
        out = list(text)
        for s, e, rep in reversed(merged):
            out[s:e] = rep
        return "".join(out)