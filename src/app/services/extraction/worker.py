import asyncio
import re
from typing import Dict, Any
import ollama
from app.common.bus import Bus, settings
from app.common.schemas import ReferralPayload, ExtractedPayload
from app.common.base_worker import BaseWorker
from typing import Tuple, List

tag = "[Extraction]"

class SensitiveDataExtractor:
    """Class to handle sensitive data extraction using regex and LLM"""
    
    def __init__(self):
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
            # NHI numbers - NZ format: 3 letters + 4 digits (first letter cannot be I or O)
                        # NHI numbers - proper NZ format: 3 letters + 4 digits
            'nhi_number': r'\bNHI:\s*([A-Z]{3}\d{4})\b',
            
            # Phone numbers - more comprehensive patterns
            'phone_numbers': r'\b(?:(?:Home Phone|Work Phone|Mobile|Phone):\s*)?(?:\d{2}\s?\d{3}\s?\d{4}|\d{3}\s?\d{3}\s?\d{3}|027\s?\d{3}\s?\d{3}|\+64\s?\d{1,2}\s?\d{3}\s?\d{4})\b',
            
            # Email addresses
            'email_addresses': r'\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Z|a-z]{2,}\b',
            
            # Dates with labels
            # 'dates': r'\b(?:Date|DOB):\s*(\d{1,2}/\d{1,2}/\d{4})\b',
            
            # Patient names - surname and first names
            'patient_names': r'\b(?:Surname|First Name\(?s?\)?):\s*([A-Z][a-z]+(?:\s+[A-Z][a-z]+)*)\b',
            
            # Doctor names
            'doctor_names': r'\b(?:Dr|Doctor)\s+([A-Z][a-z]+(?:\s+[A-Z][a-z]+)*)\b',
            
            # NZMC numbers
            'nzmc_numbers': r'\bNZMC#?:\s*(\d{4,6})\b',
            
            # Medical centres
            'medical_centres': r'\bMedical Centre:\s*([^,\n]+?)(?:\s+Phone|\s*$)',
            
            # Full postal addresses
            'addresses': r'\bPostal Address:\s*([^,\n]+(?:,\s*[^,\n]+)*)\b',
            
            # Standalone names that might be missed (more conservative)
            'standalone_names': r'\b([A-Z][a-z]+\s+[A-Z][a-z]+)\b(?=\s+(?:Document|DOB|\s*$))',
        }
    
    def remove_sensitive_data_regex(self, text: str) -> tuple[str, Dict[str, Any]]:
        """Remove sensitive data using regex patterns"""
        sanitized_text = text
        removed_items = {}
        
        for pattern_name, pattern in self.regex_patterns.items():
            matches = re.findall(pattern, sanitized_text, re.IGNORECASE)
            if matches:
                removed_items[pattern_name] = matches
                # Replace with generic placeholders
                if pattern_name == 'nhi_number':
                    sanitized_text = re.sub(pattern, 'NHI: [NHI_REDACTED]', sanitized_text, flags=re.IGNORECASE)
                elif pattern_name == 'phone_numbers':
                    sanitized_text = re.sub(pattern, '[PHONE_REDACTED]', sanitized_text, flags=re.IGNORECASE)
                elif pattern_name == 'email_addresses':
                    sanitized_text = re.sub(pattern, '[EMAIL_REDACTED]', sanitized_text, flags=re.IGNORECASE)
                elif pattern_name == 'dates':
                    sanitized_text = re.sub(pattern, lambda m: m.group(0).split(':')[0] + ': [DATE_REDACTED]', sanitized_text, flags=re.IGNORECASE)
                elif pattern_name == 'patient_names':
                    sanitized_text = re.sub(pattern, lambda m: m.group(0).split(':')[0] + ': [PATIENT_NAME_REDACTED]', sanitized_text, flags=re.IGNORECASE)
                elif pattern_name == 'doctor_names':
                    sanitized_text = re.sub(pattern, '[DOCTOR_NAME_REDACTED]', sanitized_text, flags=re.IGNORECASE)
                elif pattern_name == 'nzmc_numbers':
                    sanitized_text = re.sub(pattern, 'NZMC#: [NZMC_REDACTED]', sanitized_text, flags=re.IGNORECASE)
                elif pattern_name == 'medical_centres':
                    sanitized_text = re.sub(pattern, 'Medical Centre: [MEDICAL_CENTRE_REDACTED]', sanitized_text, flags=re.IGNORECASE)
                elif pattern_name == 'addresses':
                    sanitized_text = re.sub(pattern, 'Postal Address: [ADDRESS_REDACTED]', sanitized_text, flags=re.IGNORECASE)
                elif pattern_name == 'standalone_names':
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
        """Use LLM to further sanitize any remaining sensitive data"""
        
        if not self.llm_available:
            print(f"{tag} LLM sanitization skipped - LLM not available", flush=True)
            return text
        
        try:
            llm_prompt = """You are a medical document sanitization expert. Your task is to identify and remove any remaining sensitive or personally identifiable information (PII) from the following medical referral text that may have been missed by initial regex patterns.

Please remove or replace with appropriate placeholders:
- Any remaining patient names, family member names, or doctor names
- Specific location names (but keep general areas like "Wellington" if medically relevant)
- Any remaining contact information (phone numbers, emails, addresses)
- Specific workplace or institution names (unless medically relevant)
- Any other information that could identify a specific person

Keep all medical information, symptoms, conditions, medications, and clinical details intact as these are necessary for medical assessment.

Replace removed information with appropriate placeholders like [NAME_REDACTED], [LOCATION_REDACTED], [CONTACT_REDACTED], etc.

IMPORTANT: Return ONLY the sanitized text with no additional commentary or explanation.

Text to sanitize:
{text}""".format(text=text)
            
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

# Global instance
extractor = SensitiveDataExtractor()

async def handle_referral(worker: BaseWorker, data: ReferralPayload):
    print(f"{tag} Got referral: {data.ref_id}", flush=True)
    
    if not data.content:
        print(f"{tag} No content provided for referral {data.ref_id}", flush=True)
        # Still send to next queue but with empty content
        extracted_payload = ExtractedPayload(
            ref_id=data.ref_id,
            sanitized_content="",
            extracted_metadata={"error": "No content provided"},
            ruleset_id=data.ruleset_id
        )
    else:
        try:
            # Extract and sanitize sensitive data
            sanitized_content, metadata = await extractor.extract_and_sanitize(data.content)
            
            extracted_payload = ExtractedPayload(
                ref_id=data.ref_id,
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
        queue_name=settings.q_referral,
        handler=handle_referral,
        tag=tag,
    )
    asyncio.run(worker.run())

if __name__ == "__main__":
    main()
