import { getDatabase } from '../database';

/**
 * Fetch all request records from the database.
 */
export const fetchRequests = async () => {
  const db = getDatabase();
  return await db.requests.fetchRequests();
};

/**
 * Fetch all grading log records from the database.
 */
export const fetchGradingLogs = async () => {
  const db = getDatabase();
  return await db.grading.fetchGradingLogs();
};

/**
 * Update a grading log by ID with new data.
 */
export const updateGradingLog = async (id: string, updatedData: Record<string, unknown>) => {
  const db = getDatabase();
  await db.grading.updateGradingLog(parseInt(id), updatedData);
};
