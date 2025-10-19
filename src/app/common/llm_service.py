"""
Unified LLM service that can switch between local and cloud providers.

This module provides a unified interface for interacting with both local (Ollama) and
cloud-based (OpenAI) Large Language Models. It abstracts provider-specific details and
enables seamless switching between providers based on availability and configuration.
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

# Import for cloud LLM (OpenAI)
try:
    from openai import OpenAI

    OPENAI_AVAILABLE = True
except ImportError:
    OPENAI_AVAILABLE = False
    print("Warning: openai not available. Cloud LLM functionality will be disabled.")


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
            # Create async client connected to Ollama server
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
            # Call Ollama chat API with messages and options
            response = await self.client.chat(
                model=self.model, messages=messages, options=kwargs.get("options", {})
            )
            # Extract and return the response content
            return response["message"]["content"].strip()
        except Exception as e:
            raise RuntimeError(f"Error generating response from local LLM: {e}")


class OpenAIClient(BaseLLMClient):
    """Cloud LLM client using OpenAI API."""

    def __init__(self, api_key: str, model: str = "gpt-4o-mini"):
        self.api_key = api_key
        self.model = model
        self.client = None
        self._available = False

    async def initialize(self):
        """Initialize the OpenAI client."""
        if not OPENAI_AVAILABLE:
            print("OpenAI client not available - openai not installed")
            return

        try:
            # Create OpenAI client with API key
            self.client = OpenAI(api_key=self.api_key)
            self._available = True
            print(f"Cloud LLM initialized: {self.model}")
        except Exception as e:
            print(f"Failed to initialize cloud LLM: {e}")
            self._available = False

    async def is_available(self) -> bool:
        """Check if the cloud LLM is available."""
        return self._available and self.client is not None

    async def generate_response(self, messages: List[Dict[str, str]], **kwargs) -> str:
        """Generate response using OpenAI API."""
        if not await self.is_available():
            raise RuntimeError("Cloud LLM is not available")

        try:
            print(
                f"[DEBUG] OpenAI prompt length: {len(messages[0].get('content', ''))} characters"
            )

            # Log prompt preview for debugging
            prompt_preview = messages[0].get("content", "")[:500].replace("\n", "\\n")
            print(
                f"[DEBUG] Prompt preview (first 500 chars): {prompt_preview}...",
                flush=True,
            )

            # Track API call timing
            import time

            start_time = time.time()

            # Call OpenAI chat completion API
            response = self.client.chat.completions.create(
                model=self.model,
                messages=messages,
                temperature=0.2,
                max_tokens=2048,
                top_p=0.8,
            )

            end_time = time.time()
            print(f"[DEBUG] OpenAI API call took: {end_time - start_time:.2f} seconds")

            # Extract response text from API response structure
            if response.choices and len(response.choices) > 0:
                choice = response.choices[0]
                if hasattr(choice, "message") and choice.message:
                    return choice.message.content.strip()
                else:
                    print("[WARNING] No message content in response", flush=True)
                    return ""
            else:
                print("[WARNING] No choices in response", flush=True)
                return ""

        except Exception as e:
            raise RuntimeError(f"Error generating response from cloud LLM: {e}")


class UnifiedLLMService:
    """
    Unified LLM service that can switch between local and cloud providers.
    """

    def __init__(self):
        self.local_client: Optional[OllamaClient] = None
        self.cloud_client: Optional[OpenAIClient] = None
        self.current_provider: LLMProvider = LLMProvider.LOCAL

    async def initialize(self):
        """Initialize all available LLM clients."""
        # Initialize local Ollama client with environment config
        local_model = os.getenv("DEEPSEEK_MODEL", "qwen2.5:3b")
        local_host = os.getenv("OLLAMA_URL", "http://ollama:11434")
        self.local_client = OllamaClient(host=local_host, model=local_model)
        await self.local_client.initialize()

        # Initialize cloud client if API key is available
        openai_api_key = os.getenv("OPENAI_API_KEY")
        if openai_api_key:
            cloud_model = os.getenv("OPENAI_MODEL", "gpt-4o-mini")
            self.cloud_client = OpenAIClient(api_key=openai_api_key, model=cloud_model)
            await self.cloud_client.initialize()
        else:
            print(
                "No OPENAI_API_KEY found in environment. Cloud LLM will be unavailable."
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
        # Get current client or override with specified provider
        client = self.get_current_client()
        if provider:
            if provider == LLMProvider.CLOUD and self.cloud_client:
                client = self.cloud_client
            elif provider == LLMProvider.LOCAL and self.local_client:
                client = self.local_client

        # Validate client availability before generating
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
        # Get client based on provider or use current
        client = self.get_current_client()
        if provider:
            if provider == LLMProvider.CLOUD and self.cloud_client:
                client = self.cloud_client
            elif provider == LLMProvider.LOCAL and self.local_client:
                client = self.local_client

        if not client:
            return None

        # Extract model name from client instance
        return getattr(client, "model", None)


# Global service instance
_llm_service = None


async def get_llm_service() -> UnifiedLLMService:
    """Get the global LLM service instance."""
    global _llm_service
    # Lazy initialization: create service on first access
    if _llm_service is None:
        _llm_service = UnifiedLLMService()
        await _llm_service.initialize()
    return _llm_service


def split_think(text: str) -> Tuple[str, List[str]]:
    """Extract think blocks from LLM response."""
    # Find all content within <think> tags
    think_blocks = re.findall(
        r"<\s*think\s*>(.*?)<\s*/\s*think\s*>",
        text,
        flags=re.DOTALL | re.IGNORECASE,
    )
    # Remove think tags and their content from text
    no_think = re.sub(
        r"<\s*think\s*>.*?<\s*/\s*think\s*>",
        "",
        text,
        flags=re.DOTALL | re.IGNORECASE,
    )
    # Clean up any stray or self-closing think tags
    no_think = re.sub(r"<\s*/?\s*think\s*/?\s*>", "", no_think, flags=re.IGNORECASE)
    return no_think.strip(), [b.strip() for b in think_blocks if b.strip()]


def strip_leading_commentary(text: str) -> str:
    """Remove common LLM commentary that precedes the actual content."""
    if not text:
        return text

    # Remove markdown code fences
    text = re.sub(r"```[a-zA-Z]*\n?|```", "", text).strip()

    # Define patterns that indicate commentary/meta-text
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
    # Skip lines that match commentary patterns
    while idx < len(lines) and lines[idx].strip():
        line = lines[idx].strip()
        if any(re.search(p, line, flags=re.IGNORECASE) for p in commentary_patterns):
            idx += 1
            continue
        break

    # Skip blank lines after commentary
    if idx > 0:
        while idx < len(lines) and not lines[idx].strip():
            idx += 1

    # Return cleaned text or original if no commentary found
    cleaned = "\n".join(lines[idx:]).strip()
    return cleaned or text.strip()
