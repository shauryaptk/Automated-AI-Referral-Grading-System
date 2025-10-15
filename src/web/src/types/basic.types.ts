export interface Request {
  id: string;
  created_at?: string;
  updated_at?: string;
}

export interface GradingLog {
  id: string;
  request_id?: string;
  model?: string;
  ruleset?: string;
  output?: string;
  created_at?: string;
}

export interface MicroserviceLog {
  id: string;
  request_id: string;
  microservice: string;
  status: string;
  created_at?: string;
}

export interface ExtractionLog {
  id: string;
  request_id: string;
  clean_data?: string;
  created_at?: string;
}

export interface UserWhitelist {
  id: number;
  email: string;
  role: string;
  is_active: boolean;
  created_at: string;
  notes?: string;
  status: string;
}
