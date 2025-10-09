import React from 'react';
import { Clock, CheckCircle, XCircle, AlertCircle } from 'lucide-react';
import { getStatusIconType } from '../../utils/dashboard.utils';

interface StatusIconProps {
  status: string;
  className?: string;
}

export const StatusIcon: React.FC<StatusIconProps> = ({ status, className = "w-4 h-4" }) => {
  const iconType = getStatusIconType(status);
  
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