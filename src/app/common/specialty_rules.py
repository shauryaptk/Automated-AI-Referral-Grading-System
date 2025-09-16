"""
Bariatric Surgery Rules Configuration
Contains required fields for validation and grading criteria for bariatric surgery referrals.
"""
SPECIALTY_NAME = 'BARIATRIC SERVICES'

# Required fields for bariatric surgery referral completeness
SPECIALTY_REQUIRED_FIELDS = [
    # Core patient identification
    
    # Required for: Section A (Age Criteria)
    # The extraction service must extract the DOB and calculate the age.
    'age', 
    
    # Required for: Section A (Smoking Status)
    # Needs a clear value like "non-smoker" or "current-smoker".
    'smoking_status',
    
    # Required for: Section B (Severe Obesity) & Section C (Priority Check)
    'bmi',
    
    # Required for: Section B (Obesity with Comorbidities) & Section C
    # The system needs a clear True/False on these specific conditions.
    'has_diabetes',
    'has_hypertension',
    'has_sleep_apnea',
    
    # Required for: Section C (Priority Check)
    # To assign the highest priority points, the system needs to know if diabetes is severe.
    # This may require more advanced NLP (e.g., searching for 'uncontrolled' or 'high HbA1c').
    'diabetes_status_detail', 
    
    # Required for: Section C (Priority Check)
    # NLP must search for keywords related to worsening health.
    'symptom_trend'
]

# Bariatric Surgery Referral Grading Checklist
SPECIALTY_GRADING_RULESET = """
Bariatric Surgery Referral Grading Checklist

PATIENT DETAILS

Patient Name: _________________________
NHI Number: _________________________
Age: ______
BMI: ______

SECTION A: INITIAL ELIGIBILITY (EXCLUSION CRITERIA)

If any exclusion criteria are met, the referral is an automatic DECLINE.
Age Criteria (18-65 years): PASS FAIL (Decline)
Smoking Status (Non-smoker): PASS FAIL (Decline)

SECTION B: CLINICAL CANDIDACY (INCLUSION CRITERIA)

Patient must meet at least ONE of the following to be ACCEPTED.
Severe Obesity (BMI >= 40.0): YES (Accept)
Obesity with Comorbidities (BMI >= 35.0 AND has Diabetes/Hypertension/Sleep Apnea): YES (Accept)

SECTION C: PRIORITY ASSESSMENT (For ACCEPTED Referrals Only)

Assess the severity to determine the priority level. Add points for each factor met.
[+10 pts] BMI is very high (e.g., >= 50).
[+10 pts] Presence of uncontrolled or severe Type 2 Diabetes.
[+5 pts] Presence of multiple (2 or more) significant comorbidities.
[+5 pts] Rapidly worsening symptoms mentioned in referral text.
Total Priority Score: _______

SECTION D: FINAL ASSESSMENT & OUTCOME

1. ELIGIBILITY OUTCOME: (Circle one)
ACCEPT
DECLINE
MANUAL REVIEW
2. PRIORITY LEVEL (if Accepted): (Circle one based on score)
P1 - Urgent (e.g., >15 pts)
P2 - Semi-urgent (e.g., 5-15 pts)
P3 - Routine (e.g., <5 pts)
Clinician's Notes / Justification:"""

