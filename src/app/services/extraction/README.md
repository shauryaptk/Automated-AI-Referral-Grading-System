# Sensitive Data Extraction Service

This service handles the extraction and sanitization of sensitive data from medical referral documents.

## Overview

The extraction worker processes referral documents containing sensitive patient information and removes personally identifiable information (PII) while preserving clinically relevant data.

## Features

### Regex-based Sanitization

The service uses comprehensive regex patterns to identify and remove:

- **NHI Numbers**: New Zealand Health Index numbers (e.g., AMA2442)
- **Phone Numbers**: Various formats including mobile and landline
- **Email Addresses**: All email formats
- **Dates**: DD/MM/YYYY format
- **Names**: Patient names, doctor names, etc.
- **Addresses**: Street addresses and locations
- **Postal Codes**: 4-digit New Zealand postal codes
- **NZMC Numbers**: Medical Council registration numbers
- **Medical Centre Names**: Healthcare facility names

### LLM-based Secondary Sanitization (Placeholder)

A secondary LLM-based sanitization step is planned but currently disabled. When implemented with a local LLM, it will catch:

- Names that didn't match regex patterns
- Contextual PII that requires understanding
- Location names that could identify patients
- Any remaining sensitive information

**Current Status**: Disabled - using regex-only sanitization

## Data Flow

```text
Referral Text → Regex Sanitization → [LLM Placeholder] → Sanitized Output
```

## Configuration

### Environment Variables

- `LLM_ENDPOINT`: Future endpoint for local LLM (not yet implemented)
- `LLM_MODEL`: Future model specification for local LLM (not yet implemented)

### Queue Configuration

- Input Queue: `Incoming_Referral`
- Output Queue: `Refined_Data`

## Usage

### Running the Service

```bash
python src/app/services/extraction/worker.py
```

### Testing

```bash
python scripts/test_extraction.py
```

## Input/Output Schemas

### Input (ReferralPayload)

```python
{
    "ref_id": "string",
    "content": "string"  # Raw text content from PDF
}
```

### Output (ExtractedPayload)

```python
{
    "ref_id": "string",
    "sanitized_content": "string",  # Content with PII removed
    "extracted_metadata": {
        "regex_removed_items": {},  # Items removed by regex
        "original_length": int,
        "sanitized_length": int,
        "reduction_percentage": float,
        "llm_used": false,
        "llm_status": "disabled - no LLM connected"
    }
}
```

## Example

**Original Text:**

```text
Patient Details 
Surname: Stewart  First Name(s): Amanda Rose  DOB: 24/04/1995  NHI: AMA2442  
Home Phone: 04 678 9012  Email: amanda.stewart@student.ac.nz
```

**Sanitized Text:**

```text
Patient Details 
Surname: [NAME_REDACTED]  First Name(s): [NAME_REDACTED]  DOB: [DATE_REDACTED]  NHI: [NHI_REDACTED]  
Home Phone: [PHONE_REDACTED]  Email: [EMAIL_REDACTED]
```

## Future Improvements

1. **Local LLM Integration**: Implement local medical-domain LLM for secondary sanitization
2. **Enhanced Regex Patterns**: Add more sophisticated patterns for edge cases
3. **Contextual Preservation**: Better preservation of medical context while removing PII
4. **Performance Optimization**: Caching and batch processing capabilities
5. **Audit Trail**: Detailed logging of what was removed for compliance

## Security Considerations

- All sensitive data is replaced with generic placeholders
- Original content is not stored or logged
- Metadata tracks what types of data were removed without storing the actual values
- LLM functionality is disabled until local LLM is implemented for enhanced security
