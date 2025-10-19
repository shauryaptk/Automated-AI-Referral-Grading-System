import re
import requests
import json
import asyncio
from app.services.extraction.interfaces.ISanitizer import ISanitizer
from app.common.settings import settings
from app.prompts.manager import render_prompt
from app.common.llm_service import (
    get_llm_service,
    LLMProvider,
    split_think,
    strip_leading_commentary,
)

class LLMSanitizer(ISanitizer):
    """
    This class implements the ISanitizer interface to perform intelligent sanitisation of text content
    using Large Language Models. It provides flexible provider selection between cloud-based and local
    LLMs, with automatic fallback mechanisms for enhanced reliability.

    The sanitisation process:
    1. Initializes preferred LLM provider based on configuration settings
    2. Trims input text to manageable size for efficient processing
    3. Sends text to selected LLM provider with sanitisation prompt
    4. Extracts sanitized content from markers or by removing commentary/think blocks
    5. Falls back to alternate provider or regex-only mode on errors
    """
    def __init__(self, tag: str = "[LLMSanitizer]"):
        """Initialise the LLM sanitiser with preferred provider configuration and set up the LLM service."""
        self.tag = tag
        self.llm_service = None
        self.llm_available = False
        # Use the configured provider from settings
        provider_str = settings.sanitization_llm_provider.lower()
        self.preferred_provider = (
            LLMProvider.CLOUD if provider_str == "cloud" else LLMProvider.LOCAL
        )
        asyncio.run(self._initialize_llm_service())

    async def _initialize_llm_service(self):
        """Set up the LLM service and verify availability of the preferred provider."""
        try:
            self.llm_service = await get_llm_service()
            self.llm_available = await self.llm_service.is_provider_available(
                self.preferred_provider
            )

            if self.llm_available:
                print(
                    f"{self.tag} Initialized with {self.preferred_provider.value} LLM for sanitization",
                    flush=True,
                )
            else:
                print(
                    f"{self.tag} Preferred {self.preferred_provider.value} LLM not available for sanitization. Falling back to regex-only mode.",
                    flush=True,
                )
        except Exception as e:
            print(
                f"{self.tag} Failed to initialize LLM service: {e}. Falling back to regex-only mode.",
                flush=True,
            )
            self.llm_service = None
            self.llm_available = False

    async def sanitize(self, text: str) -> str:
        """Send text to preferred LLM provider for sanitization with automatic fallback to local LLM on safety rejections."""
        
        # Early return if LLM service is not available - fall back to regex-only mode
        if not self.llm_available or not self.llm_service:
            print(
                f"{self.tag} LLM not available for sanitization, skipping LLM step",
                flush=True,
            )
            return text

        import time

        start_time = time.time()

        # Prepare the sanitization prompt using template and trim text for efficiency
        trimmed = text[:6000] if text and len(text) > 6000 else text
        llm_prompt = render_prompt("data_sanitization", text=trimmed)

        try:
            print(
                f"{self.tag} Sending text to {self.preferred_provider.value} LLM for additional sanitization...",
                flush=True,
            )
            print(
                f"{self.tag} Input text length: {len(trimmed)} chars, Prompt length: {len(llm_prompt)} chars",
                flush=True,
            )

            # Send sanitization request to preferred LLM provider with optimized parameters
            response = await self.llm_service.generate_response(
                messages=[{"role": "user", "content": llm_prompt}],
                provider=self.preferred_provider,
                options={
                    "num_predict": 512,
                    "temperature": 0.2,
                    "top_p": 0.8,
                    "num_ctx": settings.ollama_context_length,
                },
            )

            sanitized_text = response.strip()

            # Extract sanitized content from structured markers or apply text cleaning
            marker_match = re.search(
                r"<<<SANITIZED>>>\s*(.*?)\s*<<<END>>>",
                sanitized_text,
                flags=re.DOTALL | re.IGNORECASE,
            )
            if marker_match:
                # Use content within markers if present
                print(f"{self.tag} Marker block detected in sanitize output", flush=True)
                sanitized_text = marker_match.group(1).strip()
            else:
                # Remove think tags and commentary if no markers found
                print(
                    f"{self.tag} No marker block detected, applying think/commentary stripping",
                    flush=True,
                )
                sanitized_text, thinkblocks = split_think(sanitized_text)
                sanitized_text = strip_leading_commentary(sanitized_text)

            total_time = time.time() - start_time
            print(
                f"{self.tag} LLM sanitization complete using {self.preferred_provider.value} LLM in {total_time:.2f}s",
                flush=True,
            )
            return sanitized_text

        # Handle HTTP and JSON errors by returning original text
        except requests.RequestException as e:
            print(f"{self.tag} HTTP request error during LLM sanitization: {e}", flush=True)
            return text
        except json.JSONDecodeError as e:
            print(f"{self.tag} JSON decode error during LLM sanitization: {e}", flush=True)
            return text
        except Exception as e:
            total_time = time.time() - start_time
            error_msg = str(e)

            # Detect cloud LLM safety filter rejections and attempt local LLM fallback
            if (
                "safety filters" in error_msg.lower()
                and self.preferred_provider == LLMProvider.CLOUD
            ):
                print(
                    f"{self.tag} Cloud LLM rejected request due to safety filters. Trying local LLM fallback...",
                    flush=True,
                )

                # Retry sanitization using local LLM with reduced parameters
                try:
                    print(
                        f"{self.tag} Attempting sanitization with local LLM as fallback...",
                        flush=True,
                    )
                    response = await self.llm_service.generate_response(
                        messages=[{"role": "user", "content": llm_prompt}],
                        provider=LLMProvider.LOCAL,
                        options={
                            "num_predict": 384,
                            "temperature": 0.2,
                        },
                    )

                    sanitized_text = response.strip()
                    print(f"{self.tag} Local LLM fallback successful", flush=True)

                    # Clean up the fallback response
                    sanitized_text, thinkblocks = split_think(sanitized_text)
                    sanitized_text = strip_leading_commentary(sanitized_text)

                    print(
                        f"{self.tag} LLM sanitization complete using local LLM fallback in {total_time:.2f}s",
                        flush=True,
                    )
                    return sanitized_text

                except Exception as fallback_e:
                    # If local LLM also fails, return original text
                    print(
                        f"{self.tag} Local LLM fallback also failed: {fallback_e}. Using regex-only sanitization.",
                        flush=True,
                    )

            # For all other errors, log and return original text
            print(
                f"{self.tag} Error during LLM sanitization with {self.preferred_provider.value} LLM after {total_time:.2f}s: {e}. Falling back to regex-only sanitization.",
                flush=True,
            )
            return text