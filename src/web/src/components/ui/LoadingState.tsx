import React from 'react';

const LoadingState: React.FC = () => {
  return (
    <div className="flex items-center justify-center h-full">
      <div className="loader"></div>
      <p className="ml-2 text-gray-500">Loading...</p>
    </div>
  );
};

export default LoadingState;