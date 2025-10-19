import { getDatabase, fetchDashboardStats as getStats } from '../database';
import type { DashboardStats } from '../types/dashboard.types';
import type { Request, GradingLog } from '../types';

/**
 * Fetch dashboard statistics including request counts and status breakdown.
 */
export const fetchDashboardStats = async (): Promise<DashboardStats> => {
  return await getStats();
};

/**
 * Fetch all request records from the database.
 */
export const fetchRequests = async (): Promise<Request[]> => {
  const db = getDatabase();
  return await db.requests.fetchRequests();
};

/**
 * Fetch all grading log records from the database.
 */
export const fetchGradingLogs = async (): Promise<GradingLog[]> => {
  const db = getDatabase();
  return await db.grading.fetchGradingLogs();
};
