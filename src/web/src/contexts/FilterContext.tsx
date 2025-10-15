import React, { createContext, useContext, useCallback, useMemo } from 'react';
import useReferralFilters, { useFilteredReferrals } from '../hooks/useReferralFilters';
import type { ProcessedGradingLog } from '../types/dashboard.types';

interface FilterContextValue {
  allFilters: ReturnType<typeof useReferralFilters>;
  filteredAllReferrals: ProcessedGradingLog[];
  handleResetAllFilters: () => void;
  gradedFilters: ReturnType<typeof useReferralFilters>;
  filteredGradedReferrals: ProcessedGradingLog[];
  handleResetGradedFilters: () => void;
  manualFilters: ReturnType<typeof useReferralFilters>;
  filteredManualReferrals: ProcessedGradingLog[];
  handleResetManualFilters: () => void;
}

const FilterContext = createContext<FilterContextValue | null>(null);

interface FilterProviderProps {
  children: React.ReactNode;
  processedGradingLogs: ProcessedGradingLog[];
  gradedReferrals: ProcessedGradingLog[];
  manualReferrals: ProcessedGradingLog[];
}

export const FilterProvider: React.FC<FilterProviderProps> = ({ 
  children, 
  processedGradingLogs, 
  gradedReferrals, 
  manualReferrals 
}) => {
  const allFilters = useReferralFilters();
  const gradedFilters = useReferralFilters();
  const manualFilters = useReferralFilters();

  const filteredAllReferrals = useFilteredReferrals(processedGradingLogs, {
    searchTerm: allFilters.gradingSearchTerm,
    priorityFilter: allFilters.gradingPriorityFilter,
    eligibilityFilter: allFilters.gradingEligibilityFilter,
    sortOrder: allFilters.gradingSortOrder,
  });

  const filteredGradedReferrals = useFilteredReferrals(gradedReferrals, {
    searchTerm: gradedFilters.gradedSearchTerm,
    priorityFilter: gradedFilters.gradedPriorityFilter,
    decisionFilter: gradedFilters.gradedDecisionFilter,
    sortOrder: gradedFilters.gradedSortOrder,
  });

  const filteredManualReferrals = useFilteredReferrals(manualReferrals, {
    searchTerm: manualFilters.manualSearchTerm,
    priorityFilter: manualFilters.manualPriorityFilter,
    sortOrder: manualFilters.manualSortOrder,
  });

  const handleResetAllFilters = useCallback(() => {
    allFilters.setGradingSearchTerm('');
    allFilters.setGradingPriorityFilter('');
    allFilters.setGradingEligibilityFilter('');
    allFilters.setGradingSortOrder('newest');
  }, [allFilters]);

  const handleResetGradedFilters = useCallback(() => {
    gradedFilters.setGradedSearchTerm('');
    gradedFilters.setGradedPriorityFilter('');
    gradedFilters.setGradedDecisionFilter('');
    gradedFilters.setGradedSortOrder('newest');
  }, [gradedFilters]);

  const handleResetManualFilters = useCallback(() => {
    manualFilters.setManualSearchTerm('');
    manualFilters.setManualPriorityFilter('');
    manualFilters.setManualSortOrder('newest');
  }, [manualFilters]);
  
  const value = useMemo(() => ({
    allFilters,
    filteredAllReferrals,
    handleResetAllFilters,
    gradedFilters,
    filteredGradedReferrals,
    handleResetGradedFilters,
    manualFilters,
    filteredManualReferrals,
    handleResetManualFilters,
  }), [
    allFilters,
    filteredAllReferrals,
    handleResetAllFilters,
    gradedFilters,
    filteredGradedReferrals,
    handleResetGradedFilters,
    manualFilters,
    filteredManualReferrals,
    handleResetManualFilters,
  ]);

  return (
    <FilterContext.Provider value={value}>
      {children}
    </FilterContext.Provider>
  );
};

export const useFilters = () => {
  const context = useContext(FilterContext);
  if (!context) {
    throw new Error('useFilters must be used within FilterProvider');
  }
  return context;
};