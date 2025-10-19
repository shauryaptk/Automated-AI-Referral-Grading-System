import re, ollama
import requests
import json
from typing import List, Tuple
from app.common.settings import settings
from app.services.extraction.interfaces.ISanitizer import ISanitizer
from app.prompts.manager import render_prompt

class OllamaSanitizer(ISanitizer):
    """
    LLM-based sanitizer that uses Ollama to detect and remove sensitive information from text.
    
    This class implements the ISanitizer interface to perform advanced sanitisation of text content
    using a Large Language Model (LLM) through the Ollama API. It serves as a secondary sanitisation
    layer that can catch sensitive information that may have been missed by regex-based extraction.
    
    The sanitisation process:
    1. Trims input text to manageable size for efficient inference
    2. Sends text to Ollama with sanitisation prompt template
    3. Parses LLM response using streaming API
    4. Extracts sanitized content from markers or by removing commentary/think blocks
    5. Falls back to original text if any errors occur
    """
    def __init__(self, tag: str = "[OllamaSanitizer]"):
        """Initialize the Ollama sanitizer with API connection and configuration settings."""
        self.tag = tag
        self.ollama_url = settings.ollama_url 
        self.model_name = settings.ollama_model
        try:
            self.ollama_client = ollama.AsyncClient(host=self.ollama_url)
            self.llm_available = True
            print(f"{self.tag} Initialized with Ollama client - Model: {self.model_name}, Host: {self.ollama_url}", flush=True)
        except Exception as e:
            print(f"{self.tag} Failed to initialize Ollama client: {e}. Falling back to regex-only mode.", flush=True)
            self.ollama_client = None
            self.llm_available = False

    def split_think(self, text: str) -> Tuple[str, List[str]]:
        """Extract and remove <think> tags from LLM output, returning cleaned text and think block contents."""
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
        """Remove LLM's explanatory commentary and formatting artifacts from the start of sanitised output."""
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
        """Send text to Ollama LLM for advanced sanitization and process the response to extract cleaned content."""
        try:
            # Trim input to reduce latency on CPU-only inference
            trimmed = text[:6000] if text and len(text) > 6000 else text
            
            # Use template for sanitization prompt (similar to grading service)
            llm_prompt = render_prompt("data_sanitization", text=trimmed)

            print(
                f"{self.tag} Sending text to LLM for additional sanitization...", flush=True
            )

            # Using HTTP requests consistent with grading service
            model = self.model_name
            OLLAMA_URL = f"{self.ollama_url}/api/generate"
            
            payload = {
                "model": model,
                "prompt": llm_prompt,
                "options": {
                    "num_predict": 1024,
                    "temperature": 0.2,
                    "repeat_penalty": 1.1
                },
            }

            response = requests.post(OLLAMA_URL, json=payload, stream=True, timeout=30)
            response.raise_for_status()
            
            output = ""
            for line in response.iter_lines():
                if line:
                    json_data = json.loads(line.decode("utf-8"))
                    if json_data.get("done", False):
                        break
                    if "response" in json_data:
                        output += json_data["response"]
            
            sanitized_text = output.strip()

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
            return sanitized_text

        except requests.RequestException as e:
            print(f"{self.tag} HTTP request error during LLM sanitization: {e}", flush=True)
            return text
        except json.JSONDecodeError as e:
            print(f"{self.tag} JSON decode error during LLM sanitization: {e}", flush=True)
            return text
        except Exception as e:
            print(f"{self.tag} Unexpected error during LLM sanitization: {e}", flush=True)
            return text
