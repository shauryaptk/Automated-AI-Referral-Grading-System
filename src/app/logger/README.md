# Database Logger

Database integration layer for tracking referral processing through the pipeline using Supabase.

## SupabaseDB Client

### Usage

```python
from app.logger.db import SupabaseDB

db = SupabaseDB()

# Create new request
ref_id = db.new_request()

# Log service entry/exit
db.enter_service("[Extraction]", ref_id)
db.leaving_service("[Extraction]", ref_id)

# Record results
db.record_extraction(ref_id, sanitized_content)
db.record_grading(ref_id, model="gpt-4o-mini", ruleset="bariatric_surgery_v1", output=llm_response)
```

## Database Schema

### Tables

**`requests`** - Referral tracking
```sql
id UUID PRIMARY KEY
created_at TIMESTAMP
filename TEXT
storage_path TEXT
status TEXT
```

**`microservices`** - Service timeline
```sql
request_id UUID
microservice TEXT  -- "[Extraction]", "[Grading]"
status TEXT        -- "[ENTERING]", "[LEAVING]", "[FAILED]"
timestamp TIMESTAMP
```

**`extraction`** - Extraction results
```sql
request_id UUID
clean_data TEXT
created_at TIMESTAMP
```

**`grading`** - Grading results
```sql
request_id UUID
model TEXT
ruleset TEXT
output TEXT
created_at TIMESTAMP
```

### Storage Buckets

**`referral-pdfs`** - Original PDF files
```
referral-pdfs/{ref_id}/{filename}.pdf
```

## Environment Configuration

```bash
SUPABASE_URL=https://<project>.supabase.co
SUPABASE_KEY=<anon-key>
```
