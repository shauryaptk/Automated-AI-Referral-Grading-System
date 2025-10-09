import React from 'react';
import useDashboardData from '../../hooks/useDashboardData';
import type { ProcessedGradingLog } from '@/types';
import { useParams } from 'react-router-dom';
import Badge from '../ui/Badge';

const ReferralDetails: React.FC = () => {
  const { referralId } = useParams<{ referralId: string }>();
  const { processedGradingLogs } = useDashboardData();

  const referralLog = processedGradingLogs.find((log: ProcessedGradingLog) => log.log.id === referralId);

  if (!referralLog) {
    return <div>No details available for this referral.</div>;
  }

  const { parsed } = referralLog;

  return (
    <div className="p-6">
      <h2 className="text-xl font-semibold">Referral Details</h2>
      <div className="mt-4">
        <div>
          <strong>Referral ID:</strong> {referralLog.log.request_id}
        </div>
        <div>
          <strong>Status:</strong> <Badge status={parsed?.eligibility_grade ?? ''}>{parsed?.eligibility_grade ?? 'N/A'}</Badge>
        </div>
        <div>
          <strong>Priority:</strong> <Badge status={parsed?.priority_grade ?? ''}>{parsed?.priority_grade ?? 'N/A'}</Badge>
        </div>
        <div>
          <strong>Reasoning:</strong> {parsed?.reasoning || 'No reasoning provided'}
        </div>
      </div>
    </div>
  );
};

export default ReferralDetails;