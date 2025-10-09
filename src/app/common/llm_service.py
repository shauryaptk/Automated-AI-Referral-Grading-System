"""
Unified LLM service that can switch between local and cloud providers.
"""

import os
import asyncio
import json
import re
from abc import ABC, abstractmethod
from typing import Dict, Any, Optional, Tuple, List
from enum import Enum

# Import for local LLM
import ollama

# Import for cloud LLM (Gemini)
try:
    import google.generativeai as genai

    GEMINI_AVAILABLE = True
except ImportError:
    GEMINI_AVAILABLE = False
    print(
        "Warning: google-generativeai not available. Cloud LLM functionality will be disabled."
    )


class LLMProvider(Enum):
    LOCAL = "local"
    CLOUD = "cloud"


class BaseLLMClient(ABC):
    """Abstract base class for LLM clients."""

    @abstractmethod
    async def generate_response(self, messages: List[Dict[str, str]], **kwargs) -> str:
        """Generate response from LLM."""
        pass

    @abstractmethod
    async def is_available(self) -> bool:
        """Check if the LLM client is available."""
        pass


class OllamaClient(BaseLLMClient):
    """Local LLM client using Ollama."""

    def __init__(self, host: str = "http://ollama:11434", model: str = "qwen2.5:3b"):
        self.host = host
        self.model = model
        self.client = None
        self._available = False

    async def initialize(self):
        """Initialize the Ollama client."""
        try:
            self.client = ollama.AsyncClient(host=self.host)
            self._available = True
            print(f"Local LLM initialized: {self.model} at {self.host}")
        except Exception as e:
            print(f"Failed to initialize local LLM: {e}")
            self._available = False

    async def is_available(self) -> bool:
        """Check if the local LLM is available."""
        return self._available and self.client is not None

    async def generate_response(self, messages: List[Dict[str, str]], **kwargs) -> str:
        """Generate response using local LLM."""
        if not await self.is_available():
            raise RuntimeError("Local LLM is not available")

        try:
            response = await self.client.chat(
                model=self.model, messages=messages, options=kwargs.get("options", {})
            )
            return response["message"]["content"].strip()
        except Exception as e:
            raise RuntimeError(f"Error generating response from local LLM: {e}")


class GeminiClient(BaseLLMClient):
    """Cloud LLM client using Gemini API."""

    def __init__(self, api_key: str, model: str = "gemini-2.5-flash"):
        self.api_key = api_key
        self.model = model
        self.client = None
        self._available = False

    async def initialize(self):
        """Initialize the Gemini client."""
        if not GEMINI_AVAILABLE:
            print("Gemini client not available - google-generativeai not installed")
            return

        try:
            genai.configure(api_key=self.api_key)
            self.client = genai.GenerativeModel(self.model)
            self._available = True
            print(f"Cloud LLM initialized: {self.model}")
        except Exception as e:
            print(f"Failed to initialize cloud LLM: {e}")
            self._available = False

    async def is_available(self) -> bool:
        """Check if the cloud LLM is available."""
        return self._available and self.client is not None

    async def generate_response(self, messages: List[Dict[str, str]], **kwargs) -> str:
        """Generate response using Gemini API."""
        if not await self.is_available():
            raise RuntimeError("Cloud LLM is not available")

        try:
            # Convert messages format to Gemini format
            conversation = ""
            for msg in messages:
                role = msg.get("role", "")
                content = msg.get("content", "")
                if role == "user":
                    conversation += f"User: {content}\n"
                elif role == "assistant":
                    conversation += f"Assistant: {content}\n"
                else:
                    conversation += f"{role}: {content}\n"

            # Add final user message if not already added
            if messages and messages[-1]["role"] != "user":
                conversation += f"User: {messages[-1].get('content', '')}\n"

            print(f"[DEBUG] Gemini prompt length: {len(conversation)} characters")

            # Debug: Log the first part of the conversation to see what's being sent
            prompt_preview = conversation[:500].replace("\n", "\\n")
            print(
                f"[DEBUG] Prompt preview (first 500 chars): {prompt_preview}...",
                flush=True,
            )

            # Generate response with timeout and debugging
            import time

            start_time = time.time()

            # Configure safety settings to allow medical content processing
            # This is for educational/research purposes with synthetic data
            # Note: Only using valid Gemini API safety categories
            safety_settings = [
                {
                    "category": "HARM_CATEGORY_HARASSMENT",
                    "threshold": "BLOCK_NONE",
                },
                {
                    "category": "HARM_CATEGORY_HATE_SPEECH",
                    "threshold": "BLOCK_NONE",
                },
                {
                    "category": "HARM_CATEGORY_SEXUALLY_EXPLICIT",
                    "threshold": "BLOCK_NONE",
                },
                {
                    "category": "HARM_CATEGORY_DANGEROUS_CONTENT",
                    "threshold": "BLOCK_NONE",
                },
            ]

            # Use async generate_content if available, fallback to sync
            if hasattr(self.client, "generate_content_async"):
                response = await self.client.generate_content_async(
                    conversation,
                    generation_config=genai.types.GenerationConfig(
                        temperature=0.2,
                        max_output_tokens=2048,
                        top_p=0.8,
                    ),
                    safety_settings=safety_settings,
                )
            else:
                response = self.client.generate_content(
                    conversation,
                    generation_config=genai.types.GenerationConfig(
                        temperature=0.2,
                        max_output_tokens=2048,
                        top_p=0.8,
                    ),
                    safety_settings=safety_settings,
                )

            end_time = time.time()
            print(f"[DEBUG] Gemini API call took: {end_time - start_time:.2f} seconds")

            # Extract text from response - check for candidates first
            if hasattr(response, "candidates") and response.candidates:
                candidate = response.candidates[0]

                # Check finish reason first
                if hasattr(candidate, "finish_reason"):
                    finish_reason = candidate.finish_reason
                    if finish_reason == 2:  # SAFETY - request blocked
                        print(
                            f"[WARNING] Gemini API blocked request due to safety filters (finish_reason={finish_reason})",
                            flush=True,
                        )
                        raise RuntimeError(
                            "Request blocked by Gemini safety filters. This is legitimate medical document processing."
                        )
                    elif finish_reason == 1:  # STOP - generation completed
                        if hasattr(candidate, "content") and candidate.content:
                            if (
                                hasattr(candidate.content, "parts")
                                and candidate.content.parts
                            ):
                                return candidate.content.parts[0].text.strip()
                            else:
                                print(
                                    f"[WARNING] Candidate has no parts in content: {candidate.content}",
                                    flush=True,
                                )
                                return ""
                        else:
                            print("[WARNING] Candidate has no content", flush=True)
                            return ""
                    else:
                        print(
                            f"[WARNING] Unexpected finish_reason={finish_reason}: {candidate}",
                            flush=True,
                        )
                        return ""

            # Fallback: try old response format
            if hasattr(response, "text"):
                return response.text.strip()
            elif hasattr(response, "parts") and response.parts:
                return response.parts[0].text.strip()
            else:
                print(
                    f"[ERROR] No valid content found in Gemini response: {response}",
                    flush=True,
                )
                return ""

        except Exception as e:
            raise RuntimeError(f"Error generating response from cloud LLM: {e}")


class UnifiedLLMService:
    """
    Unified LLM service that can switch between local and cloud providers.
    """

    def __init__(self):
        self.local_client: Optional[OllamaClient] = None
        self.cloud_client: Optional[GeminiClient] = None
        self.current_provider: LLMProvider = LLMProvider.LOCAL

    async def initialize(self):
        """Initialize all available LLM clients."""
        # Initialize local client
        local_model = os.getenv("DEEPSEEK_MODEL", "qwen2.5:3b")
        local_host = os.getenv("OLLAMA_URL", "http://ollama:11434")
        self.local_client = OllamaClient(host=local_host, model=local_model)
        await self.local_client.initialize()

        # Initialize cloud client if API key is available
        gemini_api_key = os.getenv("GEMINI_API_KEY")
        if gemini_api_key:
            cloud_model = os.getenv("GEMINI_MODEL", "gemini-2.5-flash")
            self.cloud_client = GeminiClient(api_key=gemini_api_key, model=cloud_model)
            await self.cloud_client.initialize()
        else:
            print(
                "No GEMINI_API_KEY found in environment. Cloud LLM will be unavailable."
            )

    def set_provider(self, provider: LLMProvider):
        """Set the current LLM provider."""
        self.current_provider = provider

    def get_current_client(self) -> BaseLLMClient:
        """Get the current active LLM client."""
        if self.current_provider == LLMProvider.CLOUD:
            return self.cloud_client
        else:
            return self.local_client

    async def generate_response(
        self,
        messages: List[Dict[str, str]],
        provider: Optional[LLMProvider] = None,
        **kwargs,
    ) -> str:
        """
        Generate response using specified provider or current provider.

        Args:
            messages: List of message dictionaries with 'role' and 'content' keys
            provider: Optional provider to use for this call
            **kwargs: Additional options for the LLM call
        """
        client = self.get_current_client()
        if provider:
            if provider == LLMProvider.CLOUD and self.cloud_client:
                client = self.cloud_client
            elif provider == LLMProvider.LOCAL and self.local_client:
                client = self.local_client

        if not client:
            raise RuntimeError(
                f"No {provider.value if provider else self.current_provider.value} LLM client available"
            )

        return await client.generate_response(messages, **kwargs)

    async def is_provider_available(self, provider: LLMProvider) -> bool:
        """Check if a specific provider is available."""
        if provider == LLMProvider.CLOUD:
            return self.cloud_client and await self.cloud_client.is_available()
        else:
            return self.local_client and await self.local_client.is_available()

    async def get_model_name(
        self, provider: Optional[LLMProvider] = None
    ) -> Optional[str]:
        """Get the model name for the specified provider or current provider."""
        client = self.get_current_client()
        if provider:
            if provider == LLMProvider.CLOUD and self.cloud_client:
                client = self.cloud_client
            elif provider == LLMProvider.LOCAL and self.local_client:
                client = self.local_client

        if not client:
            return None

        return getattr(client, "model", None)


# Global service instance
_llm_service = None


async def get_llm_service() -> UnifiedLLMService:
    """Get the global LLM service instance."""
    global _llm_service
    if _llm_service is None:
        _llm_service = UnifiedLLMService()
        await _llm_service.initialize()
    return _llm_service


def split_think(text: str) -> Tuple[str, List[str]]:
    """Extract think blocks from LLM response."""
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


def strip_leading_commentary(text: str) -> str:
    """Remove common LLM commentary that precedes the actual content."""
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
        if any(re.search(p, line, flags=re.IGNORECASE) for p in commentary_patterns):
            idx += 1
            continue
        break

    # If we skipped some commentary lines, also skip following blank line
    if idx > 0:
        while idx < len(lines) and not lines[idx].strip():
            idx += 1

    cleaned = "\n".join(lines[idx:]).strip()
    return cleaned or text.strip()
