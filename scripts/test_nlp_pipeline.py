from src.app.services.extraction.extraction_pipeline import ExtractionPipeline
from src.app.services.extraction.extractors.regex_extractor import RegexExtractor
from src.app.services.extraction.sanitizers.nlp_sanitizer import NLPSanitizer
from src.app.services.extraction.sanitizers.llm_sanitizer import OllamaSanitizer

import asyncio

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
    print("Testing NLP Data Extraction")
    print("=" * 50)
    
    print("Original text:")
    print("-" * 30)
    print(SAMPLE_REFERRAL_TEXT)
    print("\n")


    nlp = ExtractionPipeline(
        extractors=[
            RegexExtractor(),
        ],
        sanitizers=[
            NLPSanitizer(),
            OllamaSanitizer(),
        ],
    )
    output, output_2 = nlp.run(SAMPLE_REFERRAL_TEXT)

    print(output)
    print(output_2)

if __name__ == "__main__":
    asyncio.run(test_extraction())