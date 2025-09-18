#!/usr/bin/env python3
"""
Test script for the sensitive data extraction functionality.
This script demonstrates how the regex and LLM-based sanitization works.
"""

import asyncio
from app.services.extraction.worker import SensitiveDataExtractor

# Sample referral text based on the example provided
SAMPLE_REFERRAL_TEXT = """
BARIATRIC SURGERY REFERRAL 

Date: 26/08/2025 

Patient Details 
Surname: Stewart  
First Name(s): Amanda Rose  
DOB: 24/04/1995  
NHI: AMA2442  
Home Phone: 04 678 9012  
Work Phone: Not provided  
Mobile: 027 234 567  
Email: amanda.stewart@student.ac.nz 

Clinical Details 
30-year-old female with morbid obesity (BMI 40.7 kg/m²). Weight 108kg, height 163cm. 
Currently completing postgraduate studies. No diabetes but strong family history - both 
parents and maternal grandmother affected. 
Significant psychological history including binge eating disorder currently managed by 
clinical psychologist. Previous episodes of anxiety and depression, stable on sertraline 
100mg daily. 
Joint pain affecting knees and ankles impacting physical activity. GORD symptoms 
controlled with PPI. Patient reports weight gain of 35kg over past 5 years following university 
commencement and relationship stress. 
Previous weight management through university health service and private dietitian with 
limited success. Patient demonstrates good insight into eating patterns and psychological 
triggers. Seeking surgical intervention with strong family support. 
Recent investigations including FBC, biochemistry, and HbA1c all within normal limits. 
Thyroid function normal. 

Referral Details 
AGA Specialist to be referred to: Dr Michael Roberts, Upper GI Surgeon 
Referring Practitioner: Dr Susan Taylor  
NZMC#: 78901  
Medical Centre: Wellington Student Health Service  
Phone: 04 456 7890  
Email: referrals@wshs.ac.nz 
EDI report to: Wellington Student Health Service  
Postal Address: Kelburn Campus, Victoria University, Wellington 6012 
"""

async def test_extraction():
    """Test the sensitive data extraction functionality"""
    print("Testing Sensitive Data Extraction")
    print("=" * 50)
    
    extractor = SensitiveDataExtractor()
    
    print("Original text:")
    print("-" * 30)
    print(SAMPLE_REFERRAL_TEXT)
    print("\n")
    
    # Test regex-only sanitization
    print("Testing regex-based sanitization...")
    regex_sanitized, removed_items = extractor.remove_sensitive_data_regex(SAMPLE_REFERRAL_TEXT)
    
    print("Regex sanitized text:")
    print("-" * 30)
    print(regex_sanitized)
    print("\n")
    
    print("Items removed by regex:")
    print("-" * 30)
    for category, items in removed_items.items():
        print(f"{category}: {items}")
    print("\n")
    
    # Test full pipeline (regex + LLM)
    print("Testing full pipeline (regex + LLM)...")
    try:
        final_sanitized, metadata = await extractor.extract_and_sanitize(SAMPLE_REFERRAL_TEXT)
        
        print("Final sanitized text:")
        print("-" * 30)
        print(final_sanitized)
        print("\n")
        
        print("Extraction metadata:")
        print("-" * 30)
        for key, value in metadata.items():
            print(f"{key}: {value}")
        print("\n")
        
    except Exception as e:
        print(f"LLM sanitization failed (expected if no API key): {e}")
        print("Using regex-only sanitization")
        
        metadata = {
            "regex_removed_items": removed_items,
            "original_length": len(SAMPLE_REFERRAL_TEXT),
            "sanitized_length": len(regex_sanitized),
            "reduction_percentage": round((1 - len(regex_sanitized) / len(SAMPLE_REFERRAL_TEXT)) * 100, 2),
            "llm_used": False
        }
        
        print("Final sanitized text (regex-only):")
        print("-" * 30)
        print(regex_sanitized)
        print("\n")
        
        print("Extraction metadata:")
        print("-" * 30)
        for key, value in metadata.items():
            print(f"{key}: {value}")

if __name__ == "__main__":
    asyncio.run(test_extraction())
