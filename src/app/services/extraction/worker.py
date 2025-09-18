import asyncio
import re
from typing import Dict, Any
from datetime import datetime
import ollama
from app.common.bus import Bus, settings
from app.common.schemas import ReferralPayload, MissingFieldsPayload, ExtractedPayload
from app.common.base_worker import BaseWorker
from app.common.specialty_rules import SPECIALTY_REQUIRED_FIELDS, SPECIALTY_NAME
from app.prompts.manager import render_prompt
from typing import Tuple, List

tag = "[Extraction]"

class SensitiveDataExtractor:
    """Class to handle sensitive data extraction using regex and LLM"""
    
    def __init__(self):
        # LLM client placeholder - will be replaced with local LLM later
        self.llm_available = False
        print(f"{tag} LLM functionality disabled - using regex-only sanitization", flush=True)
    

        # Initialize Ollama client
        try:
            self.ollama_client = ollama.AsyncClient(host=settings.ollama_url)
            self.model_name = settings.ollama_model
            self.llm_available = True
            print(f"{tag} Initialized with Ollama client - Model: {self.model_name}, Host: {settings.ollama_url}", flush=True)
        except Exception as e:
            print(f"{tag} Failed to initialize Ollama client: {e}. Falling back to regex-only mode.", flush=True)
            self.ollama_client = None
            self.model_name = None
            self.llm_available = False
        
        # Regex patterns for sensitive data
        self.regex_patterns = {
            # NHI numbers - NZ format: 3 letters + 4 digits
            'nhi_number': r'(\bNHI:\s*)([A-Z]{3}\d{4})\b',
            
            # Phone numbers with labels - capture label and number separately
            'labeled_phones': r'(\b(?:Home Phone|Work Phone|Mobile|Phone):\s*)(\d{2}\s?\d{3}\s?\d{4}|\d{3}\s?\d{3}\s?\d{3}|027\s?\d{3}\s?\d{3}|\+64\s?\d{1,2}\s?\d{3}\s?\d{4})\b',
            
            # Email addresses - just the email itself
            'email_addresses': r'\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Z|a-z]{2,}\b',
            
            # Patient names - capture label and name separately (separate patterns for each)
            'surname': r'(\bSurname\s*:\s*)([A-Z][a-z]+(?:\s+[A-Z][a-z]+)*?)(?=\s+First Name|\s+DOB|\s*$)',
            'first_names': r'(\bFirst Name\(?s?\)?\s*:\s*)([A-Z][a-z]+(?:\s+[A-Z][a-z]+)*?)(?=\s+DOB|\s+NHI|\s*$)',
            
            # Doctor names - just the name part after Dr/Doctor (but not including NZMC)
            'doctor_names': r'\b(?:Dr|Doctor)\s+([A-Z][a-z]+(?:\s+[A-Z][a-z]+)*)(?=\s+NZMC|\s*,|\s*$)',
            
            # NZMC numbers - capture label and number separately
            'nzmc_numbers': r'(\bNZMC#?:\s*)(\d{4,6})\b',
            
            # Medical centres - capture label and name separately
            'medical_centres': r'(\bMedical Centre:\s*)([^,\n]+?)(?=\s+Phone|\s*$)',
            
            # Full postal addresses - capture label and address separately
            'addresses': r'(\bPostal Address:\s*)([^,\n]+(?:,\s*[^,\n]+)*)\b',
            
            # Standalone names that might be missed (more conservative)
            'standalone_names': r'\b([A-Z][a-z]+\s+[A-Z][a-z]+)\b(?=\s+(?:Document|DOB|\s*$))',
        }
    
    def remove_sensitive_data_regex(self, text: str) -> tuple[str, Dict[str, Any]]:
        """Remove sensitive data using regex patterns"""
        sanitized_text = text
        removed_items = {}
        
        for pattern_name, pattern in self.regex_patterns.items():
            if pattern_name == 'nhi_number':
                matches = re.findall(pattern, sanitized_text, re.IGNORECASE)
                if matches:
                    removed_items[pattern_name] = [match[1] for match in matches]  # Just the NHI value
                    sanitized_text = re.sub(pattern, r'\1[NHI_REDACTED]', sanitized_text, flags=re.IGNORECASE)
                    
            elif pattern_name == 'labeled_phones':
                matches = re.findall(pattern, sanitized_text, re.IGNORECASE)
                if matches:
                    removed_items[pattern_name] = [match[1] for match in matches]  # Just the phone number
                    sanitized_text = re.sub(pattern, r'\1[PHONE_REDACTED]', sanitized_text, flags=re.IGNORECASE)
                    
            elif pattern_name == 'surname':
                matches = re.findall(pattern, sanitized_text, re.IGNORECASE)
                if matches:
                    removed_items[pattern_name] = [match[1] for match in matches]  # Just the surname
                    sanitized_text = re.sub(pattern, r'\1[PATIENT_NAME_REDACTED]', sanitized_text, flags=re.IGNORECASE)
                    
            elif pattern_name == 'first_names':
                matches = re.findall(pattern, sanitized_text, re.IGNORECASE)
                if matches:
                    removed_items[pattern_name] = [match[1] for match in matches]  # Just the first names
                    sanitized_text = re.sub(pattern, r'\1[PATIENT_NAME_REDACTED]', sanitized_text, flags=re.IGNORECASE)
                    
            elif pattern_name == 'nzmc_numbers':
                matches = re.findall(pattern, sanitized_text, re.IGNORECASE)
                if matches:
                    removed_items[pattern_name] = [match[1] for match in matches]  # Just the number
                    sanitized_text = re.sub(pattern, r'\1[NZMC_REDACTED]', sanitized_text, flags=re.IGNORECASE)
                    
            elif pattern_name == 'medical_centres':
                matches = re.findall(pattern, sanitized_text, re.IGNORECASE)
                if matches:
                    removed_items[pattern_name] = [match[1] for match in matches]  # Just the centre name
                    sanitized_text = re.sub(pattern, r'\1[MEDICAL_CENTRE_REDACTED]', sanitized_text, flags=re.IGNORECASE)
                    
            elif pattern_name == 'addresses':
                matches = re.findall(pattern, sanitized_text, re.IGNORECASE)
                if matches:
                    removed_items[pattern_name] = [match[1] for match in matches]  # Just the address
                    sanitized_text = re.sub(pattern, r'\1[ADDRESS_REDACTED]', sanitized_text, flags=re.IGNORECASE)
                    
            elif pattern_name == 'email_addresses':
                # This one doesn't have a label, so handle it as before
                matches = re.findall(pattern, sanitized_text, re.IGNORECASE)
                if matches:
                    removed_items[pattern_name] = matches
                    sanitized_text = re.sub(pattern, '[EMAIL_REDACTED]', sanitized_text, flags=re.IGNORECASE)
                    
            elif pattern_name == 'doctor_names':
                # This one captures just the name after Dr/Doctor
                matches = re.findall(pattern, sanitized_text, re.IGNORECASE)
                if matches:
                    removed_items[pattern_name] = matches
                    sanitized_text = re.sub(pattern, 'Dr [DOCTOR_NAME_REDACTED]', sanitized_text, flags=re.IGNORECASE)
                    
            elif pattern_name == 'standalone_names':
                # This one captures just the name
                matches = re.findall(pattern, sanitized_text, re.IGNORECASE)
                if matches:
                    removed_items[pattern_name] = matches
                    sanitized_text = re.sub(pattern, '[NAME_REDACTED]', sanitized_text, flags=re.IGNORECASE)
        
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
    
    # Deprecated - not used
    def strip_think_sections(self, text: str) -> str:
        """Remove <think>...</think> sections from reasoning llm outputs"""
        text = re.sub(r'<think>.*?</think>', '', text, flags=re.DOTALL | re.IGNORECASE)
        return text.strip()
    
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
        """.format(text=text)
        
        try:
            # Use template for sanitization prompt
            llm_prompt = render_prompt("data_sanitization", text=text)
            
            print(f"{tag} Sending text to LLM for additional sanitization...", flush=True)
            
            response = await self.ollama_client.chat(
                model=self.model_name,
                messages=[
                    {
                        'role': 'user',
                        'content': llm_prompt
                    }
                ]
            )
            
            sanitized_text = response['message']['content'].strip()
            sanitized_text, thinkblocks = self.split_think(sanitized_text)
            print(f"{tag} LLM sanitization complete", flush=True)
            # Uncomment to debug think blocks if needed
            #print(f"{tag} LLM think blocks (if any): {thinkblocks}", flush=True)
            return sanitized_text
            
        except Exception as e:
            print(f"{tag} Error during LLM sanitization: {e}. Falling back to regex-only sanitization.", flush=True)
            return text
    
    async def extract_and_sanitize(self, text: str) -> tuple[str, Dict[str, Any]]:
        """Complete extraction and sanitization pipeline"""
        print(f"{tag} Starting sensitive data extraction and sanitization", flush=True)
        
        # Step 1: Regex-based sanitization
        regex_sanitized, removed_items = self.remove_sensitive_data_regex(text)
        print(f"{tag} Regex sanitization complete. Removed items: {list(removed_items.keys())}", flush=True)
        
        # Step 2: LLM-based sanitization
        final_sanitized = await self.llm_sanitize(regex_sanitized)
        print(f"{tag} Sanitization pipeline complete (regex + LLM mode)", flush=True)

        metadata = {
            "regex_removed_items": removed_items,
            "original_length": len(text),
            "sanitized_length": len(final_sanitized),
            "reduction_percentage": round((1 - len(final_sanitized) / len(text)) * 100, 2) if len(text) > 0 else 0,
            "llm_used": self.llm_available,
            "llm_status": "enabled" if self.llm_available else "disabled",
            "model_name": self.model_name if self.llm_available else None
        }
        
        return final_sanitized, metadata

# Global extractor instance
extractor = SensitiveDataExtractor()

def validate_referral_completeness(referral_data: dict) -> tuple[bool, list[str]]:
    """
    Validate if a bariatric referral has all required fields using the centralized config.
    """
    missing_fields = []
    
    for field in SPECIALTY_REQUIRED_FIELDS:
        if (field not in referral_data or 
            referral_data[field] is None or 
            referral_data[field] == ""):
            missing_fields.append(field)

    if len(missing_fields) > 0:
        is_complete = False
    else: 
        is_complete = True

    return is_complete, missing_fields

async def handle_referral(worker: BaseWorker, data: ReferralPayload):
    print(f"{tag} Got referral: {data.ref_id}", flush=True)
    
    # Extract raw text if it exists
    if data.content and data.content.strip():

        #Step 1: Sanitize data
        sanitized_content, metadata = await extractor.extract_and_sanitize(data.content)
        
        # TODO - Parse sanitized_text to populate structured fields
        # TODO - Call extractor here
        extracted_fields = {}

        #Update referral with extracted data
        for field, value in extracted_fields.items():
            if hasattr(data, field):
                setattr(data, field, value)
    
    # Validate referral completeness using bariatric rules
    is_complete, missing_fields = validate_referral_completeness(data.model_dump())
    
    bypass_to_llm = True       #TODO Remove later. Manual Bypass. 

    # Route based on completeness
    if is_complete or bypass_to_llm:
        print(f"{tag} Referral {data.ref_id} is complete for {SPECIALTY_NAME}, sending to grading", flush=True)
        extracted_payload = ExtractedPayload(
            ref_id=data.ref_id,
            sanitized_content="",
            extracted_metadata={"error": "No content provided"},
            ruleset_id=data.ruleset_id
        )
        await worker.bus.publish(settings.q_data, extracted_payload.model_dump())
 
    else:
        print(f"{tag} Referral {data.ref_id} is missing {len(missing_fields)} fields for bariatric evaluation: {missing_fields}", flush=True)
        print(f"{tag} Flagging referral {data.ref_id} for manual review", flush=True)
        
        # Create missing fields report
        missing_fields_report = MissingFieldsPayload(
            referral_data=data,
            missing_fields=missing_fields,
            validation_status="incomplete",
            flagged_at=datetime.now().isoformat(),
            requires_manual_review=True
        )
        
        await worker.bus.publish(settings.q_reports, missing_fields_report.model_dump())
        try:
            # Extract and sanitize sensitive data
            sanitized_content, metadata = await extractor.extract_and_sanitize(data.content)
            
            extracted_payload = ExtractedPayload(
                sanitized_content=sanitized_content,
                extracted_metadata=metadata,
                ruleset_id=data.ruleset_id
            )
            
            print(f"{tag} Successfully processed referral {data.ref_id}. Sanitized content length: {len(sanitized_content)}", flush=True)
            
        except Exception as e:
            print(f"{tag} Error processing referral {data.ref_id}: {e}", flush=True)
            extracted_payload = ExtractedPayload(
                ref_id=data.ref_id,
                sanitized_content=data.content,  # Return original if sanitization fails
                extracted_metadata={"error": str(e)},
                ruleset_id=data.ruleset_id
            )
    
    print(f"{tag} Sending processed referral to {settings.q_data}", flush=True)
    await worker.bus.publish(settings.q_data, extracted_payload.model_dump())

def main():
    worker = BaseWorker(
        bus_class=Bus,
        input_schema=ReferralPayload,
        handler=handle_referral,
        tag=tag,
    )
    asyncio.run(worker.run())

if __name__ == "__main__":
    main()
