import React from 'react';

interface TabProps {
  label: string;
  isActive: boolean;
  onClick: () => void;
}

/**
 * Individual tab button component.
 * Highlights active tab with blue color and bottom border.
 */
const Tab: React.FC<TabProps> = ({ label, isActive, onClick }) => {
  return (
    <button
      className={`py-2 px-4 text-sm font-medium ${isActive ? 'text-blue-600 border-b-2 border-blue-600' : 'text-gray-500 hover:text-blue-600'}`}
      onClick={onClick}
    >
      {label}
    </button>
  );
};

interface TabsProps {
  tabs: string[];
  activeTab: string;
  onTabChange: (tab: string) => void;
}

/**
 * Tabs component for switching between different views.
 * Renders a row of clickable tab buttons with active state highlighting.
 */
const Tabs: React.FC<TabsProps> = ({ tabs, activeTab, onTabChange }) => {
  return (
    <div className="flex space-x-4 border-b">
      {/* Render tab buttons from array of tab labels */}
      {tabs.map((tab) => (
        <Tab
          key={tab}
          label={tab}
          isActive={tab === activeTab}
          onClick={() => onTabChange(tab)}
        />
      ))}
    </div>
  );
};

export default Tabs;