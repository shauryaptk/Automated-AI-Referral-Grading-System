from typing import Dict, List, Tuple
from app.services.extraction.data import rules, placeholders
from app.services.extraction.interfaces.IExtractor import IExtractor

class RegexExtractor(IExtractor):
    async def extract(self, text: str) -> Tuple[str, Dict[str, List[str]]]:
        """Remove sensitive data using regex patterns"""
        # sanitized_text = text
        # removed_items = {}

        # # patterns doesnt return anything, its just references like PATTERN_NAME = ...
        # for pattern_name, pattern_data in patterns.__dict__.items():
        #     matches = re.findall(pattern_data["Pattern"], sanitized_text, re.IGNORECASE)
        #     if matches:
        #         # Handle different pattern structures
        #         if pattern_name == "email_addresses":
        #             # Email pattern captures the whole email as a single group
        #             removed_items[pattern_name] = matches if isinstance(matches[0], str) else [m for m in matches]
        #         elif pattern_name in ["standalone_names"]:
        #             # Single capture group patterns
        #             removed_items[pattern_name] = matches if isinstance(matches[0], str) else [m for m in matches]
        #         else:
        #             # Two capture group patterns - take the second group (the actual data)
        #             if isinstance(matches[0], tuple):
        #                 removed_items[pattern_name] = [match[1] for match in matches]
        #             else:
        #                 removed_items[pattern_name] = matches
                
        #         sanitized_text = re.sub(
        #             pattern_data["Pattern"],
        #             pattern_data["Replacement"],
        #             sanitized_text,
        #             flags=re.IGNORECASE,
        #         )

        # return sanitized_text, removed_items
        if not text:
            return text, {}
        removed: Dict[str, List[str]] = {}
        repl: List[Tuple[int,int,str]] = []
        for r in rules.RULES:
            for m in r.pattern.finditer(text):
                s,e = m.span()
                if self.already_redacted(text[s:e]):
                    continue
                repl.append((s,e,r.redact(m)))
                removed.setdefault(r.name, []).append(r.extract(m))
        repl.sort(key=lambda t: t[0], reverse=True)
        out = list(text)
        for s,e,rep in repl:
            out[s:e] = rep
        return "".join(out), removed

    def already_redacted(self, s: str) -> bool:
        return any(isinstance(p, str) and p and p in s for p in placeholders.PLACEHOLDERS.values())
        