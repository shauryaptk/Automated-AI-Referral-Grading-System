import React from 'react';
import useDashboardData from '../../hooks/useDashboardData';
import type { ProcessedGradingLog } from '@/types';
import { useParams } from 'react-router-dom';
import Badge from '../ui/Badge';

/**
 * Component that displays detailed information for a specific referral.
 * Shows eligibility, priority, and reasoning from the grading analysis.
 */
const ReferralDetails: React.FC = () => {
  // Extract referral ID from URL parameters
  const { referralId } = useParams<{ referralId: string }>();
  // Get all processed grading logs from dashboard data
  const { processedGradingLogs } = useDashboardData();

  // Find the specific referral log matching the URL parameter
  const referralLog = processedGradingLogs.find((log: ProcessedGradingLog) => log.log.id === referralId);

  // Show error state if referral not found
  if (!referralLog) {
    return <div>No details available for this referral.</div>;
  }

  // Extract parsed grading data for display
  const { parsed } = referralLog;

  return (
    <div className="p-6">
      <h2 className="text-xl font-semibold">Referral Details</h2>
      <div className="mt-4">
        {/* Display request ID */}
        <div>
          <strong>Referral ID:</strong> {referralLog.log.request_id}
        </div>
        {/* Display eligibility grade with status badge */}
        <div>
          <strong>Status:</strong> <Badge status={parsed?.eligibility_grade ?? ''}>{parsed?.eligibility_grade ?? 'N/A'}</Badge>
        </div>
        {/* Display priority grade with status badge */}
        <div>
          <strong>Priority:</strong> <Badge status={parsed?.priority_grade ?? ''}>{parsed?.priority_grade ?? 'N/A'}</Badge>
        </div>
        {/* Display AI reasoning for the grading decision */}
        <div>
          <strong>Reasoning:</strong> {parsed?.reasoning || 'No reasoning provided'}
        </div>
      </div>
    </div>
  );
};

export default ReferralDetails;