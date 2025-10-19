import React from 'react';

/**
 * Loading state component with spinner and text.
 * Displayed while data is being fetched.
 */
const LoadingState: React.FC = () => {
  return (
    <div className="flex items-center justify-center h-full">
      {/* Animated loading spinner */}
      <div className="loader"></div>
      <p className="ml-2 text-gray-500">Loading...</p>
    </div>
  );
};

export default LoadingState;