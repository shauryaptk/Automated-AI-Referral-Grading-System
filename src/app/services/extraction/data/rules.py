from app.services.extraction.classes.Rule import Rule
from app.services.extraction.data import placeholders, patterns

PLACEHOLDERS = placeholders.PLACEHOLDERS
PATTERNS = patterns.PATTERNS

RULES: list[Rule] = [
    Rule("labeled_phones", PATTERNS["PHONE_LABELED"],
         lambda m: f"{m.group('label')}: {PLACEHOLDERS['PHONE']}",
         lambda m: m.group("num")),
    Rule("nhi_number", PATTERNS["NHI"],
         lambda m: PLACEHOLDERS["NHI"],
         lambda m: m.group("nhi")),
    Rule("nzmc_numbers", PATTERNS["NZMC"],
         lambda m: f"NZMC: {PLACEHOLDERS['NZMC']}",
         lambda m: m.group("n")),
    Rule("email_addresses", PATTERNS["EMAIL"],
         lambda m: PLACEHOLDERS["EMAIL"],
         lambda m: m.group("email")),
    Rule("medical_centres", PATTERNS["MED_CENTRE"],
         lambda m: f"Medical Centre: {PLACEHOLDERS['MED_CENTRE']}",
         lambda m: m.group("mc")),
    Rule("addresses", PATTERNS["ADDRESS"],
         lambda m: f"Postal Address: {PLACEHOLDERS['ADDR']}",
         lambda m: m.group("addr")),
    Rule("surname", PATTERNS["SURNAME"],
         lambda m: f"Surname: {PLACEHOLDERS['PATIENT']}",
         lambda m: m.group("name")),
    Rule("first_names", PATTERNS["FIRST"],
         lambda m: f"First Name: {PLACEHOLDERS['PATIENT']}",
         lambda m: m.group("name")),
    Rule("doctor_names", PATTERNS["DOCTOR"],
         lambda m: f"{m.group('title')} {PLACEHOLDERS['DOCTOR']}",
         lambda m: m.group("name")),
    Rule("standalone_names", PATTERNS["STANDALONE"],
         lambda m: PLACEHOLDERS["NAME"],
         lambda m: m.group("name")),
]