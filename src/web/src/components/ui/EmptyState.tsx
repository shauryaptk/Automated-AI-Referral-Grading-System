import React from 'react';
import { PANEL_CONTAINER_CLASS } from '../../utils/dashboard.utils';

interface EmptyStateProps {
  title: string;
  description: string;
  icon: React.ReactNode;
}

const EmptyState: React.FC<EmptyStateProps> = ({ title, description, icon }) => (
  <div className={`${PANEL_CONTAINER_CLASS} flex flex-col items-center justify-center gap-3 px-6 py-10 text-center`}>
    <div className="rounded-full bg-blue-50 text-blue-500 p-3 shadow-sm">{icon}</div>
    <h3 className="text-sm font-semibold text-slate-900">{title}</h3>
    <p className="max-w-sm text-sm text-slate-500">{description}</p>
  </div>
);

export default EmptyState;