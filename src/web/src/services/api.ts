import { getDatabase, fetchDashboardStats as getStats } from '../database';
import type { DashboardStats } from '../types/dashboard.types';
import type { Request, GradingLog } from '../types';

export const fetchDashboardStats = async (): Promise<DashboardStats> => {
  return await getStats();
};

export const fetchRequests = async (): Promise<Request[]> => {
  const db = getDatabase();
  return await db.requests.fetchRequests();
};

export const fetchGradingLogs = async (): Promise<GradingLog[]> => {
  const db = getDatabase();
  return await db.grading.fetchGradingLogs();
};
