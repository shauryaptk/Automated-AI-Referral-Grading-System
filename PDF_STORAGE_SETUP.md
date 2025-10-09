# PDF Storage and Viewing Setup

## How It Works

### Backend Flow

1. **PDF Upload** (`POST /referrals`):

   - Receives PDF file from Electron app
   - Extracts text for processing
   - Uploads PDF to Supabase Storage at path: `{ref_id}/{filename}`
   - Stores metadata in `requests` table (filename, storage_path, status)
   - Publishes message to RabbitMQ for processing

2. **PDF Retrieval** (`GET /referrals/{ref_id}/pdf`):
   - Looks up storage_path from database
   - Generates a signed URL (valid for 1 hour)
   - Returns signed URL to frontend

### Frontend Flow

1. User clicks **Show PDF** button in the grading details modal
2. `PDFViewer` component fetches signed URL from API
3. PDF is displayed in an iframe alongside grading results
4. User can download the PDF using the download button

## Features

- ✅ PDFs are securely stored in Supabase Storage
- ✅ Private bucket with authentication required
- ✅ Signed URLs with 1-hour expiration
- ✅ Side-by-side view of PDF and grading results
- ✅ Download functionality
- ✅ Responsive design
- ✅ Error handling with user-friendly messages

## Testing

### 1. Upload a referral via Electron app

```bash
# Start the Electron app
cd electron-app
npm install
npm start
```

### 2. Verify PDF is stored

Check Supabase Dashboard → Storage → referral-pdfs bucket

### 3. View PDF in web dashboard

```bash
# Start the web frontend
cd src/web
npm install
npm run dev
```

Navigate to the dashboard, click on any referral row, and click **Show PDF**.

## Troubleshooting

### PDF not showing

1. **Check API endpoint**: `curl http://localhost:8000/referrals/{ref_id}/pdf`
2. **Verify storage**: Check Supabase Dashboard → Storage
3. **Check policies**: Ensure storage policies are correctly set
4. **Check browser console**: Look for CORS or network errors

### Upload failing

1. **Check Supabase credentials**: Verify `SUPABASE_URL` and `SUPABASE_KEY` in `.env`
2. **Check bucket exists**: Ensure `referral-pdfs` bucket is created
3. **Check policies**: Verify upload policy is configured
4. **Check API logs**: `docker compose logs -f api`

### Signed URL expired

- Signed URLs are valid for 1 hour
- The component automatically fetches a new URL when opened
- If viewing for > 1 hour, close and reopen the modal

## Architecture

```
Electron App
    ↓ (PDF upload)
FastAPI (/referrals)
    ↓ (store PDF)
Supabase Storage (referral-pdfs bucket)
    ↓ (metadata)
Supabase DB (requests table)
    ↓ (processing)
RabbitMQ → Extraction → Grading → Reporting
    ↓ (results)
Web Dashboard
    ↓ (view PDF)
FastAPI (/referrals/{ref_id}/pdf)
    ↓ (signed URL)
Supabase Storage
    ↓ (PDF file)
Browser (iframe display)
```
