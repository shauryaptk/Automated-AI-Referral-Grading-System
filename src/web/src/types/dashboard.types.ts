// Dashboard statistics for request counts and status breakdown
export interface DashboardStats {
  totalRequests: number;
  activeRequests: number;
  completedRequests: number;
  failedRequests: number;
  totalGradingLogs?: number;
}

// Structured grading result parsed from AI output JSON
export interface ParsedGradingResult {
  eligibility_grade: string; // Accept, Decline, or Manual Review
  priority_grade: string; // P1, P2, P3, or N/A
  reasoning: string; // AI explanation for grading decision
  description?: string; // Referral description/summary
  total_score?: number; // Optional numerical score
  criteria_analysis?: string | object; // Optional detailed criteria breakdown
  missing_information?: string | object; // Optional list of missing data
}

import type { GradingLog } from './basic.types';

// Grading log with parsed and normalized values for display
export interface ProcessedGradingLog {
  log: GradingLog; // Raw database record
  parsed: ParsedGradingResult | null; // Parsed JSON output
  normalizedEligibility: string; // Standardized eligibility value
  normalizedPriority: string; // Standardized priority value
}

// Individual change record for audit trail
export interface ReferralChange {
  id: string;
  referral_id: number;
  changed_by: string; // User email who made the change
  change_type: 'edit' | 'revert';
  field_name: 'eligibility_grade' | 'priority_grade' | 'reasoning' | 'description';
  old_value: string | null;
  new_value: string | null;
  change_reason: string | null; // Optional explanation for change
  created_at: string;
}

// Change record with associated request ID for history display
export interface ReferralChangeHistory extends ReferralChange {
  request_id: string;
}

// Form data for editing a referral's grading
export interface EditFormData {
  eligibility_grade: string;
  priority_grade: string;
  reasoning: string;
  description?: string;
  change_reason?: string; // Optional reason for making the edit
}

// Change history entry formatted for display in UI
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

// Re-export basic types for convenience
export type {
  Request,
  MicroserviceLog,
  ExtractionLog,
  GradingLog,
  UserWhitelist,
} from './basic.types';

