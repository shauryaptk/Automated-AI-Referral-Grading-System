# Referral Processing Admin Portal

A React-based admin dashboard for viewing database logs and grading information from the referral processing system.

## Features

- **Supabase Authentication**: Secure login system for system administrators
- **Real-time Dashboard**: Live updates of system statistics and logs  
- **Request Tracking**: View all requests with detailed flow through microservices
- **Extraction Logs**: Monitor data sanitization and extraction processes
- **Grading Logs**: View AI model outputs and grading results
- **Responsive Design**: Built with Tailwind CSS and TypeScript

## Setup

### 1. Environment Configuration

Create a `.env.local` file with your Supabase credentials:

```bash
VITE_SUPABASE_URL=your_supabase_project_url
VITE_SUPABASE_ANON_KEY=your_supabase_anon_key
```

### 2. Install Dependencies

```bash
npm install
# or
pnpm install
```

### 3. Development

```bash
npm run dev
# or  
pnpm dev
```

The admin portal will be available at `http://localhost:5173`

## Authentication Setup

In your Supabase dashboard:

1. Go to Authentication > Settings
2. Configure your site URL (e.g., `http://localhost:5173`)
3. Set up email authentication
4. Create admin users through the Supabase dashboard

## Database Tables Structure

Based on the Python `SupabaseDB` class:

```sql
-- requests table
CREATE TABLE requests (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- microservices table  
CREATE TABLE microservices (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  request_id UUID REFERENCES requests(id),
  microservice TEXT NOT NULL,
  status TEXT NOT NULL,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- extraction table
CREATE TABLE extraction (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  request_id UUID REFERENCES requests(id),
  clean_data TEXT,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- grading table
CREATE TABLE grading (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  request_id UUID REFERENCES requests(id),
  model TEXT NOT NULL,
  ruleset TEXT,
  output TEXT,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);
```

## Architecture

- **React 18** with TypeScript
- **Tailwind CSS** for styling
- **Supabase** for authentication and database
- **Lucide React** for icons
- **date-fns** for date formatting
