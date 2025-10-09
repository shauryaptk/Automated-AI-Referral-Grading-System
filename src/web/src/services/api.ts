import { supabase } from './supabase';
import type { DashboardStats, ProcessedGradingLog } from '../types/dashboard.types';
import type { Request } from '../types';

export const fetchDashboardStats = async (): Promise<DashboardStats> => {
  const { count: totalRequestsCount } = await supabase
    .from('requests')
    .select('*', { count: 'exact', head: true });

  const { data: microserviceData } = await supabase
    .from('microservices')
    .select('*');

  const uniqueActiveRequests = new Set(
    (microserviceData || [])
      .filter((log) => log.status === '[ENTERING]')
      .map((log) => log.request_id)
  ).size;

  const uniqueFailedRequests = new Set(
    (microserviceData || [])
      .filter((log) => log.status === '[FAILED]')
      .map((log) => log.request_id)
  ).size;

  const uniqueCompletedRequests = new Set(
    (microserviceData || [])
      .filter((log) => log.status === '[LEAVING]')
      .map((log) => log.request_id)
  ).size;

  return {
    totalRequests: totalRequestsCount || 0,
    activeRequests: uniqueActiveRequests,
    completedRequests: uniqueCompletedRequests,
    failedRequests: uniqueFailedRequests,
  };
};

export const fetchRequests = async (): Promise<Request[]> => {
  const { data: requestsData } = await supabase
    .from('requests')
    .select('*')
    .order('created_at', { ascending: false })
    .limit(100);

  return requestsData || [];
};

export const fetchGradingLogs = async (): Promise<ProcessedGradingLog[]> => {
  const { data: gradingData } = await supabase
    .from('grading')
    .select('*')
    .order('created_at', { ascending: false })
    .limit(100);

  return gradingData || [];
};