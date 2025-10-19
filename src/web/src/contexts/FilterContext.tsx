import React, { createContext, useContext, useCallback, useMemo } from "react";
import useReferralFilters, {
  useFilteredReferrals,
} from "../hooks/useReferralFilters";
import type { ProcessedGradingLog } from "../types/dashboard.types";

interface FilterContextValue {
  allFilters: ReturnType<typeof useReferralFilters>;
  filteredAllReferrals: ProcessedGradingLog[];
  handleResetAllFilters: () => void;
  manualFilters: ReturnType<typeof useReferralFilters>;
  filteredManualReferrals: ProcessedGradingLog[];
  handleResetManualFilters: () => void;
}

const FilterContext = createContext<FilterContextValue | null>(null);

interface FilterProviderProps {
  children: React.ReactNode;
  processedGradingLogs: ProcessedGradingLog[];
  manualReferrals: ProcessedGradingLog[];
}

/**
 * Filter context provider that manages filter state for both All Referrals and Manual Referrals tabs.
 * Provides filtered data and reset handlers to consuming components.
 */
export const FilterProvider: React.FC<FilterProviderProps> = ({
  children,
  processedGradingLogs,
  manualReferrals,
}) => {
  // Separate filter state for All Referrals tab
  const allFilters = useReferralFilters();
  // Separate filter state for Manual Referrals tab
  const manualFilters = useReferralFilters();

  // Apply filters to all referrals (includes eligibility filter)
  const filteredAllReferrals = useFilteredReferrals(processedGradingLogs, {
    searchTerm: allFilters.gradingSearchTerm,
    priorityFilter: allFilters.gradingPriorityFilter,
    eligibilityFilter: allFilters.gradingEligibilityFilter,
    sortOrder: allFilters.gradingSortOrder,
  });

  // Apply filters to manual referrals (no eligibility filter needed - all are Manual Review)
  const filteredManualReferrals = useFilteredReferrals(manualReferrals, {
    searchTerm: manualFilters.manualSearchTerm,
    priorityFilter: manualFilters.manualPriorityFilter,
    sortOrder: manualFilters.manualSortOrder,
  });

  // Reset all filters for All Referrals tab to defaults
  const handleResetAllFilters = useCallback(() => {
    allFilters.setGradingSearchTerm("");
    allFilters.setGradingPriorityFilter("");
    allFilters.setGradingEligibilityFilter("");
    allFilters.setGradingSortOrder("newest");
  }, [allFilters]);

  // Reset all filters for Manual Referrals tab to defaults
  const handleResetManualFilters = useCallback(() => {
    manualFilters.setManualSearchTerm("");
    manualFilters.setManualPriorityFilter("");
    manualFilters.setManualSortOrder("newest");
  }, [manualFilters]);

  // Memoize context value to prevent unnecessary re-renders
  const value = useMemo(
    () => ({
      allFilters,
      filteredAllReferrals,
      handleResetAllFilters,
      manualFilters,
      filteredManualReferrals,
      handleResetManualFilters,
    }),
    [
      allFilters,
      filteredAllReferrals,
      handleResetAllFilters,
      manualFilters,
      filteredManualReferrals,
      handleResetManualFilters,
    ]
  );

  return (
    <FilterContext.Provider value={value}>{children}</FilterContext.Provider>
  );
};

/**
 * Hook to access filter context. Must be used within FilterProvider.
 */
export const useFilters = () => {
  const context = useContext(FilterContext);
  if (!context) {
    throw new Error("useFilters must be used within FilterProvider");
  }
  return context;
};
