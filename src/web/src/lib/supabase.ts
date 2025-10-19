import { createClient } from '@supabase/supabase-js'

// Load Supabase credentials from environment variables
const supabaseUrl = import.meta.env.VITE_SUPABASE_URL
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY

// Ensure credentials are provided
if (!supabaseUrl || !supabaseAnonKey) {
  throw new Error('Missing Supabase environment variables')
}

// Create and export Supabase client instance
export const supabase = createClient(supabaseUrl, supabaseAnonKey)

// Type definitions for database tables
export interface Request {
  id: string
  created_at: string
}

export interface MicroserviceLog {
  id: string
  request_id: string
  microservice: string
  status: string
  created_at: string
}

export interface ExtractionLog {
  id: string
  request_id: string
  clean_data: string
  created_at: string
}

export interface GradingLog {
  id: string
  request_id: string
  model: string
  ruleset: string
  output: string
  created_at: string
}