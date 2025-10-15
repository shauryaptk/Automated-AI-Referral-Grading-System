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
  description?: string;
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

export interface ReferralChange {
  id: string;
  referral_id: number;
  changed_by: string;
  change_type: 'edit' | 'revert';
  field_name: 'eligibility_grade' | 'priority_grade' | 'reasoning' | 'description';
  old_value: string | null;
  new_value: string | null;
  change_reason: string | null;
  created_at: string;
}

export interface ReferralChangeHistory extends ReferralChange {
  request_id: string;
}

export interface EditFormData {
  eligibility_grade: string;
  priority_grade: string;
  reasoning: string;
  description?: string;
  change_reason?: string;
}

export interface ChangeHistoryEntry {
  id: string;
  field_name: string;
  old_value: string | null;
  new_value: string | null;
  changed_by: string;
  change_reason: string | null;
  created_at: string;
  change_type: 'edit' | 'revert';
}

export type {
  Request,
  MicroserviceLog,
  ExtractionLog,
  GradingLog,
  UserWhitelist,
} from './basic.types';

