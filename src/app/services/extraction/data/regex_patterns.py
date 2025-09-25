PATTERNS = {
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