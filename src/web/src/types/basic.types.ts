// Core database entity representing a referral request
export interface Request {
  id: string;
  created_at?: string;
  updated_at?: string;
}

// Log entry for AI grading results on a referral
export interface GradingLog {
  id: string;
  request_id?: string;
  model?: string;
  ruleset?: string;
  output?: string; // JSON string containing grading result
  created_at?: string;
}

// Log entry tracking microservice processing status
export interface MicroserviceLog {
  id: string;
  request_id: string;
  microservice: string;
  status: string; // [ENTERING], [LEAVING], or [FAILED]
  created_at?: string;
}

// Log entry for data extraction from referral documents
export interface ExtractionLog {
  id: string;
  request_id: string;
  clean_data?: string; // Extracted and cleaned referral data
  created_at?: string;
}

// User whitelist entry for admin portal access control
export interface UserWhitelist {
  id: number;
  email: string;
  role: string; // admin or clinician
  is_active: boolean;
  created_at: string;
  notes?: string;
  status: string; // active, inactive, etc.
}
