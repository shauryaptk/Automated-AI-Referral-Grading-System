import { getDatabase } from '../database';

export const fetchRequests = async () => {
  const db = getDatabase();
  return await db.requests.fetchRequests();
};

export const fetchGradingLogs = async () => {
  const db = getDatabase();
  return await db.grading.fetchGradingLogs();
};

export const updateGradingLog = async (id: string, updatedData: Record<string, unknown>) => {
  const db = getDatabase();
  await db.grading.updateGradingLog(parseInt(id), updatedData);
};
