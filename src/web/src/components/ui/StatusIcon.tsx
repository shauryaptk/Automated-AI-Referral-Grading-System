import React from 'react';
import { Clock, CheckCircle, XCircle, AlertCircle } from 'lucide-react';
import { getStatusIconType } from '../../utils/dashboard.utils';

interface StatusIconProps {
  status: string;
  className?: string;
}

/**
 * Status icon component that displays appropriate icon based on status.
 * Maps status strings to corresponding Lucide icons (clock, check, X, alert).
 */
export const StatusIcon: React.FC<StatusIconProps> = ({ status, className = "w-4 h-4" }) => {
  // Get icon type from utility function based on status string
  const iconType = getStatusIconType(status);
  
  // Return corresponding icon component
  switch (iconType) {
    case 'clock':
      return <Clock className={className} />;
    case 'checkCircle':
      return <CheckCircle className={className} />;
    case 'xCircle':
      return <XCircle className={className} />;
    case 'alertCircle':
      return <AlertCircle className={className} />;
  }
};

export default StatusIcon;