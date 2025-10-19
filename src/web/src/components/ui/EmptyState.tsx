import React from 'react';
import { PANEL_CONTAINER_CLASS } from '../../utils/dashboard.utils';

interface EmptyStateProps {
  title: string;
  description: string;
  icon: React.ReactNode;
}

/**
 * Empty state component displayed when no data is available.
 * Shows an icon, title, and description in a centered layout.
 */
const EmptyState: React.FC<EmptyStateProps> = ({ title, description, icon }) => (
  <div className={`${PANEL_CONTAINER_CLASS} flex flex-col items-center justify-center gap-3 px-6 py-10 text-center`}>
    {/* Icon with blue circular background */}
    <div className="rounded-full bg-blue-50 text-blue-500 p-3 shadow-sm">{icon}</div>
    <h3 className="text-sm font-semibold text-slate-900">{title}</h3>
    <p className="max-w-sm text-sm text-slate-500">{description}</p>
  </div>
);

export default EmptyState;