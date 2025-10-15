import React from 'react';
import { format } from 'date-fns';
import type { ProcessedGradingLog } from '../../types/dashboard.types';
import { 
  PANEL_CONTAINER_CLASS,
  PANEL_PADDING_CLASS,
  getEligibilityBadgeClasses,
  getPriorityDotClass 
} from '../../utils/dashboard.utils';

interface ReferralTableProps {
  entries: ProcessedGradingLog[];
  emptyMessage: string;
  isManualTab?: boolean;
  onSelectReferral?: (referral: ProcessedGradingLog) => void;
  onEditReferral?: (referral: ProcessedGradingLog) => void;
}

const ReferralTable: React.FC<ReferralTableProps> = ({ 
  entries, 
  emptyMessage, 
  isManualTab = false,
  onSelectReferral,
  onEditReferral
}) => {
  if (entries.length === 0) {
    return (
      <div className={`${PANEL_CONTAINER_CLASS} ${PANEL_PADDING_CLASS} py-8 text-center text-sm text-slate-500`}>
        {emptyMessage}
      </div>
    );
  }

  return (
    <div className={`${PANEL_CONTAINER_CLASS} ${PANEL_PADDING_CLASS} overflow-hidden`}>
      <div className="hidden md:grid md:grid-cols-[1.1fr_1.8fr_1fr_1fr_1.1fr] gap-4 bg-slate-50/80 -mx-5 sm:-mx-6 px-5 sm:px-6 py-3 text-xs font-semibold uppercase tracking-wide text-slate-500 md:[&>span]:flex md:[&>span]:items-center">
        <span>Timestamp</span>
        <span>Referral ID</span>
        <span>Eligibility</span>
        <span>Priority</span>
        <span>Grading model</span>
      </div>
      <div className="divide-y divide-slate-100">
        {entries.map((entry) => {
          const { log, parsed, normalizedEligibility, normalizedPriority } = entry;
          const formattedTimestamp = log.created_at
            ? format(new Date(log.created_at), "MMM dd, yyyy HH:mm")
            : "—";

          return (
            <div
              key={`${log.id}-${log.output?.length || 0}-${parsed?.eligibility_grade || ''}-${parsed?.priority_grade || ''}`}
              className="w-full grid grid-cols-1 gap-2 -mx-5 sm:-mx-6 px-5 sm:px-6 py-3 text-left hover:bg-blue-50/40 focus-visible:outline focus-visible:outline-offset-2 focus-visible:outline-blue-500 md:grid-cols-[1.1fr_1.8fr_1fr_1fr_1.1fr] md:gap-4 md:items-center cursor-pointer"
              onClick={() => {
                // If in manual tab and it's a manual review, open edit modal
                if (isManualTab && normalizedEligibility === "Manual Review" && onEditReferral) {
                  onEditReferral(entry);
                } else if (onSelectReferral) {
                  // Otherwise show the view-only modal
                  onSelectReferral(entry);
                }
              }}
            >
              <span className="text-sm text-slate-500">{formattedTimestamp}</span>
              <span className="text-sm font-medium text-slate-900 break-words md:break-normal">
                {log.request_id || "—"}
              </span>
              <span>
                <span
                  className={`inline-flex items-center justify-center rounded-full px-2.5 py-1 text-xs font-medium ${getEligibilityBadgeClasses(
                    normalizedEligibility
                  )}`}
                >
                  {normalizedEligibility}
                </span>
              </span>
              <span className="flex items-center gap-2 text-sm font-medium text-slate-800">
                <span
                  className={`h-2.5 w-2.5 rounded-full ${getPriorityDotClass(
                    normalizedPriority
                  )}`}
                />
                {normalizedPriority}
              </span>
              <span className="text-sm text-slate-700 truncate">
                {log.model || "—"}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
};

export default ReferralTable;