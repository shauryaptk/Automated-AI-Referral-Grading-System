import React from 'react';
import { PANEL_CONTAINER_CLASS } from '../../utils/dashboard.utils';

interface ReferralTableSkeletonProps {
  rows?: number;
}

/**
 * Skeleton loading state for referral table.
 * Displays animated placeholder rows while data is loading.
 */
const ReferralTableSkeleton: React.FC<ReferralTableSkeletonProps> = ({ rows = 6 }) => (
  <div className={`${PANEL_CONTAINER_CLASS} overflow-hidden`}>
    {/* Table header (hidden on mobile) */}
    <div className="hidden md:grid md:grid-cols-[1.1fr_1.8fr_1fr_1fr_1.1fr] gap-4 bg-slate-50/80 px-5 py-3 text-xs font-semibold uppercase tracking-wide text-slate-500 md:[&>span]:flex md:[&>span]:items-center">
      <span>Timestamp</span>
      <span>Referral ID</span>
      <span>Eligibility</span>
      <span>Priority</span>
      <span>Grading model</span>
    </div>
    {/* Skeleton rows with animated placeholders */}
    <div className="divide-y divide-gray-200">
      {Array.from({ length: rows }).map((_, index) => (
        <div
          key={`referral-skeleton-${index}`}
          className="grid grid-cols-1 gap-2 px-5 py-3 md:grid-cols-[1.1fr_1.8fr_1fr_1fr_1.1fr] md:gap-4"
        >
          {/* Animated placeholder bars matching table columns */}
          <div className="h-3 w-2/3 rounded bg-slate-200/80 animate-pulse md:w-3/5" />
          <div className="h-3 w-full rounded bg-slate-200/80 animate-pulse" />
          <div className="h-6 w-28 rounded-full bg-slate-200/80 animate-pulse" />
          <div className="h-3 w-24 rounded bg-slate-200/80 animate-pulse" />
          <div className="h-3 w-1/2 rounded bg-slate-200/80 animate-pulse" />
        </div>
      ))}
    </div>
  </div>
);

export default ReferralTableSkeleton;