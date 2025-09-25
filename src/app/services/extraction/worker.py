import asyncio
import json
import os
import re
import requests
from typing import Dict, Any, Tuple, List
import app.services.extraction.encryption as encryption
from app.common.bus import Bus, settings
from app.common.schemas import ReferralPayload, ExtractedPayload
from app.common.base_worker import BaseWorker
from app.prompts.manager import render_prompt
from app.logger.db import SupabaseDB

tag = "[Extraction]"

regex_patterns = {
    "nhi_number": {  # NHI numbers - NZ format: 3 letters + 4 digits OR dummy format: 3 letters + 3 digits + 1 letter
        "Pattern": r"(\bNHI:\s*)([A-Z]{3}(?:\d{4}|\d{3}[A-Z]))\b",
        "Replacement": r"\1[NHI_REDACTED]",
    },
    "labeled_phones": {  # Phone numbers with labels - capture label and number separately
        "Pattern": r"(\b(?:Home Phone|Work Phone|Mobile|Phone):\s*)(\d{2}\s?\d{3}\s?\d{4}|\d{3}\s?\d{3}\s?\d{3}|027\s?\d{3}\s?\d{3}|\+64\s?\d{1,2}\s?\d{3}\s?\d{4})\b",
        "Replacement": r"\1[PHONE_REDACTED]",
    },
    "email_addresses": {  # Email addresses - just the email itself
        "Pattern": r"\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Z|a-z]{2,}\b",
        "Replacement": r"[EMAIL_REDACTED]",
    },
    "surname": {  # Patient names - capture label and name separately (separate patterns for each)
        "Pattern": r"(\bSurname\s*:\s*)([A-Z][a-z]+(?:\s+[A-Z][a-z]+)*?)(?=\s+First Name|\s+DOB|\s*$)",
        "Replacement": r"\1[PATIENT_NAME_REDACTED]",
    },
    "first_names": {  # Patient names - capture label and name separately (separate patterns for each)
        "Pattern": r"(\bFirst Name\(?s?\)?\s*:\s*)([A-Z][a-z]+(?:\s+[A-Z][a-z]+)*?)(?=\s+DOB|\s+NHI|\s*$)",
        "Replacement": r"\1[PATIENT_NAME_REDACTED]",
    },
    "doctor_names": {  # Doctor names - capture label and name separately
        "Pattern": r"(\b(?:Dr|Doctor)\s+)([A-Z][a-z]+(?:\s+[A-Z][a-z]+)*)(?=\s+NZMC|\s*,|\s*$)",
        "Replacement": r"\1[DOCTOR_NAME_REDACTED]",
    },
    "nzmc_numbers": {  # NZMC numbers - capture label and number separately
        "Pattern": r"(\bNZMC#?:\s*)(\d{4,6})\b",
        "Replacement": r"\1[NZMC_REDACTED]",
    },
    # Medical centres - capture label and name separately
    "medical_centres": {
        "Pattern": r"(\bMedical Centre:\s*)([^,\n]+?)(?=\s+Phone|\s*$)",
        "Replacement": r"\1[MEDICAL_CENTRE_REDACTED]",
    },
    # Full postal addresses - capture label and address separately
    "addresses": {
        "Pattern": r"(\bPostal Address:\s*)([^,\n]+(?:,\s*[^,\n]+)*)\b",
        "Replacement": r"\1[ADDRESS_REDACTED]",
    },
    # Standalone names that might be missed (more conservative)
    "standalone_names": {
        "Pattern": r"\b([A-Z][a-z]+\s+[A-Z][a-z]+)\b(?=\s+(?:Document|DOB|\s*$))",
        "Replacement": r"[NAME_REDACTED]",
    },
}


class SensitiveDataExtractor:
    """Class to handle sensitive data extraction using regex and LLM"""

    def __init__(self):
        # LLM settings - using HTTP requests for consistency with grading service
        self.model_name = settings.ollama_model
        self.ollama_url = settings.ollama_url
        self.llm_available = True  # Assume available
        
        print(
            f"{tag} Initialized SensitiveDataExtractor - Model: {self.model_name}, Host: {self.ollama_url}",
            flush=True,
        )

    def remove_sensitive_data_regex(self, text: str) -> tuple[str, Dict[str, Any]]:
        """Remove sensitive data using regex patterns"""
        sanitized_text = text
        removed_items = {}

        for pattern_name, pattern_data in regex_patterns.items():
            matches = re.findall(pattern_data["Pattern"], sanitized_text, re.IGNORECASE)
            if matches:
                # Handle different pattern structures
                if pattern_name == "email_addresses":
                    # Email pattern captures the whole email as a single group
                    removed_items[pattern_name] = matches if isinstance(matches[0], str) else [m for m in matches]
                elif pattern_name in ["standalone_names"]:
                    # Single capture group patterns
                    removed_items[pattern_name] = matches if isinstance(matches[0], str) else [m for m in matches]
                else:
                    # Two capture group patterns - take the second group (the actual data)
                    if isinstance(matches[0], tuple):
                        removed_items[pattern_name] = [match[1] for match in matches]
                    else:
                        removed_items[pattern_name] = matches
                
                sanitized_text = re.sub(
                    pattern_data["Pattern"],
                    pattern_data["Replacement"],
                    sanitized_text,
                    flags=re.IGNORECASE,
                )

        return sanitized_text, removed_items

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

    def llm_sanitize(self, text: str) -> str:
        """Use LLM to further sanitize any remaining sensitive data using template-based prompts."""

        try:
            # Trim input to reduce latency on CPU-only inference
            trimmed = text[:6000] if text and len(text) > 6000 else text
            
            # Use template for sanitization prompt (similar to grading service)
            llm_prompt = render_prompt("data_sanitization", text=trimmed)

            print(
                f"{tag} Sending text to LLM for additional sanitization...", flush=True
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
                    f"{tag} RAW LLM sanitize output (first 800 chars): {preview}",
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
                print(f"{tag} Marker block detected in sanitize output", flush=True)
                sanitized_text = marker_match.group(1).strip()
            else:
                print(
                    f"{tag} No marker block detected, applying think/commentary stripping",
                    flush=True,
                )
                sanitized_text, thinkblocks = self.split_think(sanitized_text)
                sanitized_text = self.strip_leading_commentary(sanitized_text)
            
            print(f"{tag} LLM sanitization complete", flush=True)
            return sanitized_text

        except requests.RequestException as e:
            print(f"{tag} HTTP request error during LLM sanitization: {e}", flush=True)
            return text
        except json.JSONDecodeError as e:
            print(f"{tag} JSON decode error during LLM sanitization: {e}", flush=True)
            return text
        except Exception as e:
            print(f"{tag} Unexpected error during LLM sanitization: {e}", flush=True)
            return text

    async def extract_and_sanitize(self, text: str) -> tuple[str, Dict[str, Any]]:
        """Complete extraction and sanitization pipeline"""
        print(f"{tag} Starting sensitive data extraction and sanitization", flush=True)

        # Step 1: Regex-based sanitization
        regex_sanitized, removed_items = self.remove_sensitive_data_regex(text)
        print(
            f"{tag} Regex sanitization complete. Removed items: {list(removed_items.keys())}",
            flush=True,
        )

        # Step 2: LLM-based sanitization (now synchronous for consistency)
        final_sanitized = self.llm_sanitize(regex_sanitized)
        print(f"{tag} Sanitization pipeline complete (regex + LLM mode)", flush=True)

        # Step 3: Encrypt the removed items for secure storage
        # TODO: Store encryption key securely in a manner that allows for later decryption
        encryption_key, encrypted_content = encryption.encrypt_data(removed_items)
        print(f"{tag} Data encrypted successfully", flush=True)
        print(f"{tag} Encryption Content: {encrypted_content}", flush=True)

        metadata = {
            "regex_removed_items": removed_items,
            "encrypted_removed_items": encrypted_content,
            "original_length": len(text),
            "sanitized_length": len(final_sanitized),
            "reduction_percentage": (
                round((1 - len(final_sanitized) / len(text)) * 100, 2)
                if len(text) > 0
                else 0
            ),
            "llm_used": self.llm_available,
            "llm_status": "enabled" if self.llm_available else "disabled",
            "model_name": self.model_name if self.llm_available else None,
        }

        return final_sanitized, metadata

# Global extractor instance
extractor = SensitiveDataExtractor()
db = SupabaseDB()


async def handle_referral(worker: BaseWorker, data: ReferralPayload):
    print(f"{tag} Got referral: {data.ref_id}", flush=True)
    # Log entry and emit received event
    try:
        db.enter_service(tag, data.ref_id)
    except Exception:
        pass
    try:
        await worker.bus.publish(
            settings.q_events,
            {"ref_id": data.ref_id, "step": "received", "service": "extraction"},
        )
    except Exception:
        pass
    # Initialize variables
    sanitized_content = ""
    metadata = {}

    # Step 1 Extract and sanitize sensitive data if content exists
    if data.content and data.content.strip():
        try:
            print(f"{tag} Processing raw text for referral {data.ref_id}", flush=True)
            await worker.bus.publish(
                settings.q_events,
                {"ref_id": data.ref_id, "step": "sanitizing", "service": "extraction"},
            )
            sanitized_content, metadata = await extractor.extract_and_sanitize(
                data.content
            )
            print(
                f"{tag} Successfully sanitized referral {data.ref_id}. Sanitized content length: {len(sanitized_content)}",
                flush=True,
            )
            await worker.bus.publish(
                settings.q_events,
                {
                    "ref_id": data.ref_id,
                    "step": "sanitized",
                    "service": "extraction",
                    "sanitized_content": sanitized_content,
                    "extracted_metadata": metadata,
                },
            )
        except Exception as e:
            print(f"{tag} Error sanitizing referral {data.ref_id}: {e}", flush=True)
            sanitized_content = (
                data.content
            )  # Use original content if sanitization fails
            metadata = {"sanitization_error": str(e)}
    else:
        print(f"{tag} No raw content to process for referral {data.ref_id}", flush=True)
    
    # Step 2: Create extracted payload for LLM processing
    extracted_payload = ExtractedPayload(
        ref_id=data.ref_id,
        sanitized_content=sanitized_content,
        extracted_metadata=metadata,
        ruleset_id=data.ruleset_id,
        validation_status="ready_for_grading"
    )
    
    # Step 3: Send to grading service - LLM will handle missing field detection intelligently
    print(f"{tag} Sending referral {data.ref_id} to grading service", flush=True)
    
    # Record extraction in database
    db.record_extraction(data.ref_id, extracted_payload.sanitized_content)
    
    # Send to grading service where intelligent missing field detection occurs
    await worker.bus.publish(settings.q_data, extracted_payload.model_dump())
    
    db.leaving_service(tag, data.ref_id)
    
def main():
    worker = BaseWorker(
        bus_class=Bus,
        queue_name=settings.q_referral,
        input_schema=ReferralPayload,
        handler=handle_referral,
        tag=tag,
    )
    asyncio.run(worker.run())


if __name__ == "__main__":
    main()
