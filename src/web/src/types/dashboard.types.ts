export interface DashboardStats {
  totalRequests: number;
  activeRequests: number;
  completedRequests: number;
  failedRequests: number;
  totalGradingLogs?: number;
}

export interface ParsedGradingResult {
  eligibility_grade: string;
  priority_grade: string;
  reasoning: string;
  total_score?: number;
  criteria_analysis?: string | object;
  missing_information?: string | object;
}

import type { GradingLog } from './basic.types';

export interface ProcessedGradingLog {
  log: GradingLog;
  parsed: ParsedGradingResult | null;
  normalizedEligibility: string;
  normalizedPriority: string;
}

export type {
  Request,
  MicroserviceLog,
  ExtractionLog,
  GradingLog,
} from '../lib/supabase';

