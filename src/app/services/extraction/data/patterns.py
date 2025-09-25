import re

Filter = re.IGNORECASE | re.MULTILINE | re.VERBOSE

NHI = re.compile(r"""
  (?<!\[)\b(?:NHI\s*[:#]?\s*)?(?P<nhi>[A-HJ-NP-Z]{3}(?:\d{4}|\d{3}[A-HJ-NP-Z]))\b
""", Filter)

PHONE_LABELED = re.compile(r"""
  (?<!\[)\b(?P<label>Home\s*Phone|Work\s*Phone|Mobile|Phone)\s*:\s*
  (?P<num>(?:\+64|0)(?:2\d{1}\s?\d{3}\s?\d{3,4}|[34679]\s?\d{3}\s?\d{4}|\d{1,2}\s?\d{3}\s?\d{3,4}))\b
""", Filter)

EMAIL = re.compile(r"""(?<!\[)\b(?P<email>[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,})\b""", Filter)

SURNAME = re.compile(r"""(?<!\[)\bSurname\s*:\s*(?P<name>[A-Za-z][A-Za-z'\-]+(?:\s+[A-Za-z][A-Za-z'\-]+)*)\b""", Filter)
FIRST   = re.compile(r"""(?<!\[)\bFirst\s*Name(?:s|\(s\))?\s*:\s*(?P<name>[A-Za-z][A-Za-z'\-]+(?:\s+[A-Za-z][A-Za-z'\-]+)*)\b""", Filter)

DOCTOR = re.compile(r"""(?<!\[)\b(?P<title>Dr|Doctor)\s+(?P<name>[A-Za-z][A-Za-z'\-]+(?:\s+[A-Za-z][A-Za-z'\-]+){0,3})(?=(?:\s*(?:,|\b|NZMC|MCNZ)))""", Filter)
NZMC   = re.compile(r"""(?<!\[)\b(?:NZMC|MCNZ)\s*#?\s*:\s*(?P<n>\d{4,7})\b""", Filter)

MED_CENTRE = re.compile(r"""(?<!\[)\bMedical\s+Centre\s*:\s*(?P<mc>[^,\n]+?)\s*(?=(?:Phone\b|\n|$))""", Filter)
ADDRESS    = re.compile(r"""(?<!\[)\bPostal\s+Address\s*:\s*(?P<addr>[^,\n]+(?:,\s*[^,\n]+)*)""", Filter)

STANDALONE = re.compile(r"""(?<!\[)\b(?P<name>[A-Z][a-z]+(?:\s+[A-Z][a-z]+)+)\b(?=\s+(?:Document|DOB|NHI|NZMC|Referral|$))""", Filter)

PATTERNS = {
        "NHI": NHI,
        "PHONE_LABELED": PHONE_LABELED,
        "EMAIL": EMAIL,
        "SURNAME": SURNAME,
        "FIRST": FIRST,
        "DOCTOR": DOCTOR,
        "NZMC": NZMC,
        "MED_CENTRE": MED_CENTRE,
        "ADDRESS": ADDRESS,
        "STANDALONE": STANDALONE,
        }