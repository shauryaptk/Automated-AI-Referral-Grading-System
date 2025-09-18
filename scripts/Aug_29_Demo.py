# Create referral payload
# Pass to extraction payload
# Extract information
# Run LLM to give a simple severity rating
import asyncio
import uuid

from app.common.bus import Bus, settings
from app.common.schemas import ReferralPayload
from app.logger.db import SupabaseDB

SAMPLE_REFERRAL_TEXT = """
BARIATRIC SURGERY REFERRAL 
Date: 26/08/2025 
Patient Details 
Surname: Stewart  First Name(s): Amanda Rose  DOB: 24/04/1995  NHI: AMA2442  Home Phone: 04 678 9012  Work Phone: Not provided  Mobile: 027 234 567  Email: amanda.stewart@student.ac.nz 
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
AGA Specialist to be referred to: Dr Michael Roberts, Upper GI Surgeon  Referring Practitioner: Dr Susan Taylor  NZMC#: 78901  Medical Centre: Wellington Student Health Service  Phone: 04 456 7890  Email: referrals@wshs.ac.nz 
 EDI report to: Wellington Student Health Service  Postal Address: Kelburn Campus, Victoria University, Wellington 6012 
"""

async def main():
    bus = Bus()
    await bus.start()

    db = SupabaseDB()
    id = db.new_request()

    payload = ReferralPayload(ref_id=str(id['id']), content=SAMPLE_REFERRAL_TEXT)

    await bus.publish(settings.q_referral, payload.model_dump())

    await bus.close()

if __name__ == "__main__":
    asyncio.run(main())