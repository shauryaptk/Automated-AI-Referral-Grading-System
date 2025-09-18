import asyncio
import os
import re
from typing import Dict, Any
from datetime import datetime
import ollama
import app.services.extraction.encryption as encryption
from app.common.bus import Bus, settings
from app.common.schemas import ReferralPayload, MissingFieldsPayload, ExtractedPayload
from app.common.base_worker import BaseWorker
from app.common.specialty_rules import SPECIALTY_REQUIRED_FIELDS, SPECIALTY_NAME
from app.prompts.manager import render_prompt
from typing import Tuple, List
from app.logger.db import SupabaseDB

tag = "[Extraction]"

regex_patterns = {
    "nhi_number": {  # NHI numbers - NZ format: 3 letters + 4 digits
        "Pattern": r"(\bNHI:\s*)([A-Z]{3}\d{4})\b",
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
    "doctor_names": {  # Doctor names - just the name part after Dr/Doctor (but not including NZMC)
        "Pattern": r"\b(?:Dr|Doctor)\s+([A-Z][a-z]+(?:\s+[A-Z][a-z]+)*)(?=\s+NZMC|\s*,|\s*$)",
        "Replacement": r"[DOCTOR_NAME_REDACTED]",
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
        # LLM client placeholder - will be replaced with local LLM later
        self.llm_available = False

        # Initialize Ollama client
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

    def remove_sensitive_data_regex(self, text: str) -> tuple[str, Dict[str, Any]]:
        """Remove sensitive data using regex patterns"""
        sanitized_text = text
        removed_items = {}

        for pattern_name, pattern_data in regex_patterns.items():
            matches = re.findall(pattern_data["Pattern"], sanitized_text, re.IGNORECASE)
            if matches:
                removed_items[pattern_name] = [match[1] for match in matches]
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

    async def llm_sanitize(self, text: str) -> str:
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
                f"{tag} Sending text to LLM for additional sanitization...", flush=True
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
            # Uncomment to debug think blocks if needed
            # print(f"{tag} LLM think blocks (if any): {thinkblocks}", flush=True)
            return sanitized_text

        except Exception as e:
            print(
                f"{tag} Error during LLM sanitization: {e}. Falling back to regex-only sanitization.",
                flush=True,
            )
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

        # Step 2: LLM-based sanitization
        final_sanitized = await self.llm_sanitize(regex_sanitized)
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


def validate_referral_completeness(referral_data: dict) -> tuple[bool, list[str]]:
    """
    Validate if a bariatric referral has all required fields using the centralized config.
    """
    missing_fields = []

    for field in SPECIALTY_REQUIRED_FIELDS:
        if (
            field not in referral_data
            or referral_data[field] is None
            or referral_data[field] == ""
        ):
            missing_fields.append(field)

    if len(missing_fields) > 0:
        is_complete = False
    else:
        is_complete = True

    return is_complete, missing_fields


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

    # Step 2 Parse sanitized content to populate structured fields

    # TODO - Parse sanitized_text to populate structured fields
    extracted_fields = {}

    # Update referral with extracted data
    for field, value in extracted_fields.items():
        if hasattr(data, field) and value:
            setattr(data, field, value)
            print(f"{tag} Updated {field}: {value}")

    # Validate referral completeness using bariatric rules
    is_complete, missing_fields = validate_referral_completeness(data.model_dump())

    bypass_to_llm = True  # Set to False to test missing fields detection

    # Route based on completeness
    if is_complete or bypass_to_llm:
        print(
            f"{tag} Referral {data.ref_id} is complete for {SPECIALTY_NAME}, sending to grading",
            flush=True,
        )

        # Create extracted payload with sanitized content and validation results
        extracted_payload = ExtractedPayload(
            ref_id=data.ref_id,
            sanitized_content=sanitized_content,
            extracted_metadata=metadata,
            ruleset_id=data.ruleset_id,
            validation_status="complete" if is_complete else "incomplete",
        )

        db.record_extraction(data.ref_id, extracted_payload.sanitized_content)

        await worker.bus.publish(settings.q_data, extracted_payload.model_dump())
        try:
            await worker.bus.publish(
                settings.q_events,
                {"ref_id": data.ref_id, "step": "to_grading", "service": "extraction"},
            )
        except Exception:
            pass
        try:
            db.leaving_service(tag, data.ref_id)
        except Exception:
            pass
    else:
        print(
            f"{tag} Referral {data.ref_id} is missing {len(missing_fields)} fields for {SPECIALTY_NAME} evaluation: {missing_fields}",
            flush=True,
        )
        print(f"{tag} Flagging referral {data.ref_id} for manual review", flush=True)

        # Create missing fields report
        missing_fields_report = MissingFieldsPayload(
            ref_id=data.ref_id,
            referral_data=data,
            missing_fields=missing_fields,
            validation_status="incomplete",
            flagged_at=datetime.now().isoformat(),
            requires_manual_review=True,
        )

        # Send to reporting service for clinician review
        await worker.bus.publish(settings.q_reports, missing_fields_report.model_dump())
        try:
            db.record_extraction(data.ref_id, missing_fields_report.missing_fields)
            db.leaving_service(tag, data.ref_id)
        except Exception:
            pass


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
