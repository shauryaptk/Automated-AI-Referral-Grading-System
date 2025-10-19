import React from 'react';

interface BadgeProps {
  status: string;
  children: React.ReactNode;
}

/**
 * Reusable badge component that displays status with color-coded styling.
 * Used for eligibility decisions (Accept/Decline/Manual Review).
 */
const Badge: React.FC<BadgeProps> = ({ status, children }) => {
  // Return appropriate color classes based on status type
  const getBadgeClasses = (status: string) => {
    switch (status) {
      case 'Accept':
        return 'bg-green-100 text-green-700';
      case 'Decline':
        return 'bg-red-100 text-red-700';
      case 'Manual Review':
        return 'bg-yellow-100 text-yellow-700';
      default:
        return 'bg-gray-100 text-gray-700';
    }
  };

  return (
    // Render pill-shaped badge with status-based colors
    <span className={`inline-flex items-center px-2 py-1 rounded-full text-xs font-medium ${getBadgeClasses(status)}`}>
      {children}
    </span>
  );
};

export default Badge;