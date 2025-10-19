# Database Logger

This directory contains the **database integration layer** for logging and tracking referral processing through the pipeline. It provides a unified interface to Supabase for recording service entries, exits, and results from each microservice.

## Overview

The logger module serves as the **centralized data persistence layer** for the entire referral processing system. It tracks:

- **Request Lifecycle** - When referrals enter and leave the system
- **Service Tracking** - Entry/exit timestamps for each microservice
- **Extraction Results** - Sanitized content and extracted metadata
- **Grading Results** - LLM outputs, models used, and rulesets applied
- **PDF Storage** - Original referral documents in Supabase Storage

## Architecture

```text
┌─────────────────────┐
│  Microservices      │
│  (API, Extraction,  │
│   Grading, Report)  │
└──────────┬──────────┘
           │
           ▼
    ┌─────────────┐
    │  SupabaseDB │ ← logger/db.py
    │   Client    │
    └──────┬──────┘
           │
           ▼
┌──────────────────────┐
│  Supabase Backend    │
│  ┌──────────────┐    │
│  │  PostgreSQL  │    │
│  │   Database   │    │
│  └──────────────┘    │
│  ┌──────────────┐    │
│  │   Storage    │    │
│  │   Buckets    │    │
│  └──────────────┘    │
└──────────────────────┘
```

## Database Schema

### Tables

#### `requests`

Tracks all referral processing requests:

```sql
CREATE TABLE requests (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    filename TEXT,
    storage_path TEXT,
    status TEXT DEFAULT 'pending'
);
```

**Fields**:
- `id` - Unique identifier for the referral (ref_id)
- `created_at` - Timestamp when referral was uploaded
- `filename` - Original PDF filename
- `storage_path` - Path in Supabase Storage
- `status` - Current processing status

#### `microservices`

Tracks service entry/exit for each referral:

```sql
CREATE TABLE microservices (
    id SERIAL PRIMARY KEY,
    request_id UUID REFERENCES requests(id),
    microservice TEXT NOT NULL,
    status TEXT NOT NULL,
    timestamp TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);
```

**Fields**:
- `request_id` - Foreign key to requests table
- `microservice` - Service name (e.g., "[Extraction]", "[Grading]")
- `status` - "[ENTERING]", "[LEAVING]", or "[FAILED]"
- `timestamp` - When event occurred

**Example Entries**:

| request_id | microservice | status | timestamp |
|------------|-------------|---------|-----------|
| 550e8400-... | [Extraction] | [ENTERING] | 2025-10-19 10:30:00 |
| 550e8400-... | [Extraction] | [LEAVING] | 2025-10-19 10:30:15 |
| 550e8400-... | [Grading] | [ENTERING] | 2025-10-19 10:30:15 |
| 550e8400-... | [Grading] | [LEAVING] | 2025-10-19 10:30:45 |

#### `extraction`

Stores extraction service results:

```sql
CREATE TABLE extraction (
    id SERIAL PRIMARY KEY,
    request_id UUID REFERENCES requests(id),
    clean_data TEXT,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);
```

**Fields**:
- `request_id` - Foreign key to requests
- `clean_data` - Sanitized referral text (PII removed)
- `created_at` - When extraction completed

#### `grading`

Stores grading service results:

```sql
CREATE TABLE grading (
    id SERIAL PRIMARY KEY,
    request_id UUID REFERENCES requests(id),
    model TEXT,
    ruleset TEXT,
    output TEXT,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);
```

**Fields**:
- `request_id` - Foreign key to requests
- `model` - LLM model used (e.g., "gpt-4o-mini", "deepseek-r1:1.5b")
- `ruleset` - Clinical ruleset applied (e.g., "bariatric_surgery_v1")
- `output` - Complete LLM response with reasoning and grade
- `created_at` - When grading completed

#### `referral_changes`

Audit log for modifications (future use):

```sql
CREATE TABLE referral_changes (
    id SERIAL PRIMARY KEY,
    request_id UUID REFERENCES requests(id),
    changed_by TEXT,
    change_type TEXT,
    old_value TEXT,
    new_value TEXT,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);
```

### Storage Buckets

#### `referral-pdfs`

Stores original PDF files:

**Structure**:
```text
referral-pdfs/
  └── {ref_id}/
      └── {original_filename}.pdf
```

**Example**:
```text
referral-pdfs/
  └── 550e8400-e29b-41d4-a716-446655440000/
      └── David Kumar Document.pdf
```

## SupabaseDB Client

### Initialization

```python
from app.logger.db import SupabaseDB

# Create client instance
db = SupabaseDB()

# Automatically connects using environment variables:
# - SUPABASE_URL=https://<project>.supabase.co
# - SUPABASE_KEY=<anon_key>
```

### Methods

#### `new_request() -> str`

Create a new referral request record:

```python
ref_id = db.new_request()
print(ref_id)  # "550e8400-e29b-41d4-a716-446655440000"
```

**Use Case**: Called by API when a new referral is uploaded.

---

#### `enter_service(microservice: str, request_id: str)`

Log service entry:

```python
db.enter_service("[Extraction]", ref_id)
```

**Parameters**:
- `microservice` - Service name with brackets (e.g., "[Extraction]", "[Grading]")
- `request_id` - UUID of the referral

**Use Case**: Called at the start of each service's handler.

---

#### `leaving_service(microservice: str, request_id: str)`

Log service exit (successful completion):

```python
db.leaving_service("[Extraction]", ref_id)
```

**Use Case**: Called at the end of successful processing.

---

#### `failed_service(microservice: str, request_id: str)`

Log service failure:

```python
try:
    process_referral(data)
except Exception as e:
    db.failed_service("[Extraction]", ref_id)
    raise
```

**Use Case**: Called when processing fails with an error.

---

#### `record_extraction(request_id: str, data: str)`

Store extraction results:

```python
sanitized_content = "REDACTED patient data..."
db.record_extraction(ref_id, sanitized_content)
```

**Parameters**:
- `request_id` - UUID of the referral
- `data` - Sanitized text content

**Use Case**: Called by extraction service after sanitization.

---

#### `record_grading(request_id: str, model: str, ruleset: str, output: str)`

Store grading results:

```python
db.record_grading(
    request_id=ref_id,
    model="gpt-4o-mini",
    ruleset="bariatric_surgery_v1",
    output='{"grade": "Accept", "reasoning": "..."}'
)
```

**Parameters**:
- `request_id` - UUID of the referral
- `model` - LLM model identifier
- `ruleset` - Ruleset ID used for grading
- `output` - Complete LLM response (usually JSON string)

**Use Case**: Called by grading service after LLM completion.

---

#### `insert(table: str, data: dict)`

Generic insert method (internal use):

```python
result = db.insert("custom_table", {"field": "value"})
```

---

#### `bulk_insert(table: str, rows: list[dict])`

Batch insert multiple rows (internal use):

```python
rows = [
    {"field1": "value1", "field2": "value2"},
    {"field1": "value3", "field2": "value4"}
]
db.bulk_insert("custom_table", rows)
```

## Usage Examples

### API Gateway

```python
from app.logger.db import SupabaseDB

db = SupabaseDB()

# Create new request
ref_id = db.new_request()

# Upload PDF to storage
storage_path = f"{ref_id}/{filename}"
db.client.storage.from_("referral-pdfs").upload(
    path=storage_path,
    file=pdf_bytes,
    file_options={"content-type": "application/pdf"}
)

# Update request with metadata
db.client.table("requests").update({
    "filename": filename,
    "storage_path": storage_path,
    "status": "queued"
}).eq("id", ref_id).execute()
```

### Extraction Service

```python
from app.logger.db import SupabaseDB

db = SupabaseDB()

async def handle_referral(worker, data):
    ref_id = data.ref_id
    
    # Log entry
    db.enter_service("[Extraction]", ref_id)
    
    try:
        # Process referral
        sanitized_content = await sanitize(data.content)
        
        # Record results
        db.record_extraction(ref_id, sanitized_content)
        
        # Log exit
        db.leaving_service("[Extraction]", ref_id)
        
    except Exception as e:
        db.failed_service("[Extraction]", ref_id)
        raise
```

### Grading Service

```python
from app.logger.db import SupabaseDB

db = SupabaseDB()

async def handle_referral(worker, data):
    ref_id = data.ref_id
    
    # Log entry
    db.enter_service("[Grading]", ref_id)
    
    try:
        # Grade with LLM
        llm_output = await grade_referral(
            content=data.sanitized_content,
            ruleset_id=data.ruleset_id
        )
        
        # Record results
        db.record_grading(
            request_id=ref_id,
            model="gpt-4o-mini",
            ruleset=data.ruleset_id or "standard",
            output=llm_output
        )
        
        # Log exit
        db.leaving_service("[Grading]", ref_id)
        
    except Exception as e:
        db.failed_service("[Grading]", ref_id)
        raise
```

## Querying Data

### Get All Referrals

```python
db = SupabaseDB()

response = db.client.table("requests")\
    .select("*")\
    .order("created_at", desc=True)\
    .execute()

referrals = response.data
```

### Get Service Timeline for Referral

```python
response = db.client.table("microservices")\
    .select("*")\
    .eq("request_id", ref_id)\
    .order("timestamp")\
    .execute()

timeline = response.data
```

### Get Grading Results

```python
response = db.client.table("grading")\
    .select("*")\
    .eq("request_id", ref_id)\
    .execute()

grading_result = response.data[0] if response.data else None
```

### Download PDF

```python
storage_path = "550e8400-e29b-41d4-a716-446655440000/referral.pdf"

pdf_bytes = db.client.storage.from_("referral-pdfs")\
    .download(storage_path)
```

## Environment Configuration

Required environment variables in `.env`:

```bash
# Supabase Connection
SUPABASE_URL=https://<project-id>.supabase.co
SUPABASE_KEY=<anon-key>

# Optional: Direct database connection (for migrations)
SUPABASE_DB_URL=postgresql://postgres:<password>@<host>:6543/postgres
```

## Error Handling

The SupabaseDB client raises exceptions on failures:

```python
try:
    db.insert("table", data)
except Exception as e:
    print(f"Database error: {e}")
    # Handle error (retry, log, etc.)
```

## Performance Considerations

- **Connection Pooling**: Supabase client manages connection pool automatically
- **Async Operations**: Database calls are synchronous; wrap in executor if needed in async context
- **Batch Inserts**: Use `bulk_insert()` for multiple rows
- **Indexing**: Ensure `request_id` columns are indexed for fast lookups

## Security

- **Row Level Security (RLS)**: Configure in Supabase dashboard
- **API Keys**: Use anon key for client-side, service role key for server
- **Credentials**: Never commit keys to version control
- **Storage Policies**: Configure access rules for PDF bucket

## Monitoring

### Check Database Health

```python
try:
    db.client.table("requests").select("id").limit(1).execute()
    print("Database connected")
except Exception as e:
    print(f"Database error: {e}")
```

### View Recent Activity

```python
# Last 10 service entries
recent = db.client.table("microservices")\
    .select("*")\
    .order("timestamp", desc=True)\
    .limit(10)\
    .execute()
```

## Migration Scripts

Database migrations are stored in `src/web/migrations/`:

```sql
-- migrations/create_referral_changes_table_fixed.sql
CREATE TABLE referral_changes (
    id SERIAL PRIMARY KEY,
    request_id UUID REFERENCES requests(id),
    ...
);
```

Run migrations via Supabase dashboard or CLI.

## Future Enhancements

- [ ] Add caching layer (Redis) for frequently accessed data
- [ ] Implement database connection pooling configuration
- [ ] Add async database client option
- [ ] Create data retention policies
- [ ] Implement soft deletes for audit compliance
- [ ] Add full-text search for referral content
- [ ] Create materialized views for reporting
- [ ] Add database backup automation
- [ ] Implement change data capture (CDC) for real-time events
