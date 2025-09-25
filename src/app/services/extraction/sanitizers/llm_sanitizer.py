import ollama
import re
from typing import List, Tuple
from app.common.settings import settings
from app.services.extraction.interfaces.ISanitizer import ISanitizer
from app.prompts.manager import render_prompt

class OllamaSanitizer(ISanitizer):
    def __init__(self, tag: str = "[OllamaSanitizer]"):
        try:
            self.ollama_client = ollama.AsyncClient(host=settings.ollama_url)
            self.model_name = settings.ollama_model
            self.llm_available = True
            print(
                f"{tag} Initialized with Ollama client - Model: {self.model_name}, Host: {settings.ollama_url}",
                flush=True,
            )
        except Exception as e:
            print(
                f"{tag} Failed to initialize Ollama client: {e}. Falling back to regex-only mode.",
                flush=True,
            )
            self.ollama_client = None
            self.model_name = None
            self.llm_available = False

    def split_think(self, text: str) -> Tuple[str, List[str]]:
        think_blocks = re.findall(
            r"<\s*think\s*>(.*?)<\s*/\s*think\s*>",
            text,
            flags=re.DOTALL | re.IGNORECASE,
        )
        no_think = re.sub(
            r"<\s*think\s*>.*?<\s*/\s*think\s*>",
            "",
            text,
            flags=re.DOTALL | re.IGNORECASE,
        )
        # Remove any stray/self-closing tags
        no_think = re.sub(r"<\s*/?\s*think\s*/?\s*>", "", no_think, flags=re.IGNORECASE)
        return no_think.strip(), [b.strip() for b in think_blocks if b.strip()]

    def strip_leading_commentary(self, text: str) -> str:
        """Remove common LLM commentary that precedes the actual sanitized text."""
        if not text:
            return text
        # Drop code fences
        text = re.sub(r"```[a-zA-Z]*\n?|```", "", text).strip()
        # Remove leading paragraphs that look like instructions/analysis
        commentary_patterns = [
            r"\bPII\b",
            r"\bsensitive (information|data)\b",
            r"\bplaceholder(s)?\b",
            r"\bsanitize|sanitiz(e|ation)\b",
            r"\bremove or replace\b",
            r"\bI (will|need to|should)\b",
            r"\bLet me\b",
            r"\bFirst,\b",
            r"\bNext,\b",
        ]
        lines = text.splitlines()
        idx = 0
        while idx < len(lines) and lines[idx].strip():
            line = lines[idx].strip()
            if any(
                re.search(p, line, flags=re.IGNORECASE) for p in commentary_patterns
            ):
                idx += 1
                continue
            break
        # If we skipped some commentary lines, also skip following blank line
        if idx > 0:
            while idx < len(lines) and not lines[idx].strip():
                idx += 1
        cleaned = "\n".join(lines[idx:]).strip()
        return cleaned or text.strip()
    
    async def sanitize(self, text: str) -> str:
        """Use LLM to further sanitize any remaining sensitive data - PLACEHOLDER"""

        # Placeholder for future LLM integration
        # This prompt will be used when local LLM is implemented
        llm_prompt = """
        You are a medical document sanitization expert. Your task is to identify and remove any remaining sensitive or personally identifiable information (PII) from the following medical referral text.

        Please remove or replace with appropriate placeholders:
        - Any remaining patient names, family member names, or doctor names that weren't caught by regex
        - Specific location names (but keep general areas like "Wellington" if medically relevant)
        - Any remaining contact information
        - Specific workplace or institution names (unless medically relevant)
        - Any other information that could identify a specific person

        Keep all medical information, symptoms, conditions, medications, and clinical details intact as these are necessary for medical assessment.

        Replace removed information with appropriate placeholders like [NAME_REDACTED], [LOCATION_REDACTED], etc.

        Text to sanitize:
        {text}

        Sanitized text:
        """.format(
            text=text
        )

        try:
            # Use template for sanitization prompt
            # Trim input to reduce latency on CPU-only inference
            trimmed = text[:6000] if text and len(text) > 6000 else text
            llm_prompt = render_prompt("data_sanitization", text=trimmed)

            print(
                f"{self.tag} Sending text to LLM for additional sanitization...", flush=True
            )

            response = await self.ollama_client.chat(
                model=self.model_name,
                messages=[{"role": "user", "content": llm_prompt}],
                options={
                    "num_predict": 384,
                    "temperature": 0.2,
                },
            )

            sanitized_text = response["message"]["content"].strip()
            # Debug: print raw output (truncated) for diagnosis
            try:
                preview = sanitized_text[:800].replace("\n", "\\n")
                print(
                    f"{self.tag} RAW LLM sanitize output (first 800 chars): {preview}",
                    flush=True,
                )
            except Exception:
                pass
            # Prefer explicit markers if present
            marker_match = re.search(
                r"<<<SANITIZED>>>\s*(.*?)\s*<<<END>>>",
                sanitized_text,
                flags=re.DOTALL | re.IGNORECASE,
            )
            if marker_match:
                print(f"{self.tag} Marker block detected in sanitize output", flush=True)
                sanitized_text = marker_match.group(1).strip()
            else:
                print(
                    f"{self.tag} No marker block detected, applying think/commentary stripping",
                    flush=True,
                )
                sanitized_text, thinkblocks = self.split_think(sanitized_text)
                sanitized_text = self.strip_leading_commentary(sanitized_text)
            print(f"{self.tag} LLM sanitization complete", flush=True)
            # Uncomment to debug think blocks if needed
            # print(f"{tag} LLM think blocks (if any): {thinkblocks}", flush=True)
            return sanitized_text

        except Exception as e:
            print(
                f"{self.tag} Error during LLM sanitization: {e}. Falling back to regex-only sanitization.",
                flush=True,
            )
            return text
        
    #     def split_think(self, text: str) -> Tuple[str, List[str]]:
    #     think_blocks = re.findall(
    #         r"<\s*think\s*>(.*?)<\s*/\s*think\s*>",
    #         text,
    #         flags=re.DOTALL | re.IGNORECASE,
    #     )
    #     no_think = re.sub(
    #         r"<\s*think\s*>.*?<\s*/\s*think\s*>",
    #         "",
    #         text,
    #         flags=re.DOTALL | re.IGNORECASE,
    #     )
    #     # Remove any stray/self-closing tags
    #     no_think = re.sub(r"<\s*/?\s*think\s*/?\s*>", "", no_think, flags=re.IGNORECASE)
    #     return no_think.strip(), [b.strip() for b in think_blocks if b.strip()]

    # def strip_leading_commentary(self, text: str) -> str:
    #     """Remove common LLM commentary that precedes the actual sanitized text."""
    #     if not text:
    #         return text
    #     # Drop code fences
    #     text = re.sub(r"```[a-zA-Z]*\n?|```", "", text).strip()
    #     # Remove leading paragraphs that look like instructions/analysis
    #     commentary_patterns = [
    #         r"\bPII\b",
    #         r"\bsensitive (information|data)\b",
    #         r"\bplaceholder(s)?\b",
    #         r"\bsanitize|sanitiz(e|ation)\b",
    #         r"\bremove or replace\b",
    #         r"\bI (will|need to|should)\b",
    #         r"\bLet me\b",
    #         r"\bFirst,\b",
    #         r"\bNext,\b",
    #     ]
    #     lines = text.splitlines()
    #     idx = 0
    #     while idx < len(lines) and lines[idx].strip():
    #         line = lines[idx].strip()
    #         if any(
    #             re.search(p, line, flags=re.IGNORECASE) for p in commentary_patterns
    #         ):
    #             idx += 1
    #             continue
    #         break
    #     # If we skipped some commentary lines, also skip following blank line
    #     if idx > 0:
    #         while idx < len(lines) and not lines[idx].strip():
    #             idx += 1
    #     cleaned = "\n".join(lines[idx:]).strip()
    #     return cleaned or text.strip()

    # async def llm_sanitize(self, text: str) -> str:
    #     """Use LLM to further sanitize any remaining sensitive data - PLACEHOLDER"""

    #     # Placeholder for future LLM integration
    #     # This prompt will be used when local LLM is implemented
    #     llm_prompt = """
    #     You are a medical document sanitization expert. Your task is to identify and remove any remaining sensitive or personally identifiable information (PII) from the following medical referral text.

    #     Please remove or replace with appropriate placeholders:
    #     - Any remaining patient names, family member names, or doctor names that weren't caught by regex
    #     - Specific location names (but keep general areas like "Wellington" if medically relevant)
    #     - Any remaining contact information
    #     - Specific workplace or institution names (unless medically relevant)
    #     - Any other information that could identify a specific person

    #     Keep all medical information, symptoms, conditions, medications, and clinical details intact as these are necessary for medical assessment.

    #     Replace removed information with appropriate placeholders like [NAME_REDACTED], [LOCATION_REDACTED], etc.

    #     Text to sanitize:
    #     {text}

    #     Sanitized text:
    #     """.format(
    #         text=text
    #     )

    #     try:
    #         # Use template for sanitization prompt
    #         # Trim input to reduce latency on CPU-only inference
    #         trimmed = text[:6000] if text and len(text) > 6000 else text
    #         llm_prompt = render_prompt("data_sanitization", text=trimmed)

    #         print(
    #             f"{tag} Sending text to LLM for additional sanitization...", flush=True
    #         )

    #         response = await self.ollama_client.chat(
    #             model=self.model_name,
    #             messages=[{"role": "user", "content": llm_prompt}],
    #             options={
    #                 "num_predict": 384,
    #                 "temperature": 0.2,
    #             },
    #         )

    #         sanitized_text = response["message"]["content"].strip()
    #         # Debug: print raw output (truncated) for diagnosis
    #         try:
    #             preview = sanitized_text[:800].replace("\n", "\\n")
    #             print(
    #                 f"{tag} RAW LLM sanitize output (first 800 chars): {preview}",
    #                 flush=True,
    #             )
    #         except Exception:
    #             pass
    #         # Prefer explicit markers if present
    #         marker_match = re.search(
    #             r"<<<SANITIZED>>>\s*(.*?)\s*<<<END>>>",
    #             sanitized_text,
    #             flags=re.DOTALL | re.IGNORECASE,
    #         )
    #         if marker_match:
    #             print(f"{tag} Marker block detected in sanitize output", flush=True)
    #             sanitized_text = marker_match.group(1).strip()
    #         else:
    #             print(
    #                 f"{tag} No marker block detected, applying think/commentary stripping",
    #                 flush=True,
    #             )
    #             sanitized_text, thinkblocks = self.split_think(sanitized_text)
    #             sanitized_text = self.strip_leading_commentary(sanitized_text)
    #         print(f"{tag} LLM sanitization complete", flush=True)
    #         # Uncomment to debug think blocks if needed
    #         # print(f"{tag} LLM think blocks (if any): {thinkblocks}", flush=True)
    #         return sanitized_text

    #     except Exception as e:
    #         print(
    #             f"{tag} Error during LLM sanitization: {e}. Falling back to regex-only sanitization.",
    #             flush=True,
    #         )
    #         return text