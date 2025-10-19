import { useState, useEffect, useMemo } from 'react';
import type { ProcessedGradingLog } from '../types/dashboard.types';

// LocalStorage key for persisting filter state
const FILTER_STORAGE_KEY = "referral-dashboard:filters";

/**
 * Hook for managing referral filter state across all tabs (All/Graded/Manual).
 * Persists filter state to localStorage for preservation across page reloads.
 */
const useReferralFilters = () => {
  // All Referrals tab filters
  const [gradingSearchTerm, setGradingSearchTerm] = useState("");
  const [gradingPriorityFilter, setGradingPriorityFilter] = useState("");
  const [gradingEligibilityFilter, setGradingEligibilityFilter] = useState("");
  const [gradingSortOrder, setGradingSortOrder] = useState<"newest" | "oldest">("newest");
  
  // Graded Referrals tab filters (unused currently, kept for future use)
  const [gradedSearchTerm, setGradedSearchTerm] = useState("");
  const [gradedPriorityFilter, setGradedPriorityFilter] = useState("");
  const [gradedDecisionFilter, setGradedDecisionFilter] = useState("");
  const [gradedSortOrder, setGradedSortOrder] = useState<"newest" | "oldest">("newest");
  
  // Manual Review tab filters
  const [manualSearchTerm, setManualSearchTerm] = useState("");
  const [manualPriorityFilter, setManualPriorityFilter] = useState("");
  const [manualSortOrder, setManualSortOrder] = useState<"newest" | "oldest">("newest");

  // Load saved filters from localStorage on mount
  useEffect(() => {
    if (typeof window === "undefined") {
      return;
    }

    try {
      const raw = localStorage.getItem(FILTER_STORAGE_KEY);
      if (!raw) {
        return;
      }

      const saved = JSON.parse(raw);

      // Restore All Referrals filters
      if (saved.all) {
        if (typeof saved.all.searchTerm === "string") {
          setGradingSearchTerm(saved.all.searchTerm);
        }
        if (typeof saved.all.priority === "string") {
          setGradingPriorityFilter(saved.all.priority);
        }
        if (typeof saved.all.eligibility === "string") {
          setGradingEligibilityFilter(saved.all.eligibility);
        }
        if (saved.all.sortOrder === "newest" || saved.all.sortOrder === "oldest") {
          setGradingSortOrder(saved.all.sortOrder);
        }
      }

      // Restore Graded Referrals filters
      if (saved.graded) {
        if (typeof saved.graded.searchTerm === "string") {
          setGradedSearchTerm(saved.graded.searchTerm);
        }
        if (typeof saved.graded.priority === "string") {
          setGradedPriorityFilter(saved.graded.priority);
        }
        if (typeof saved.graded.decision === "string") {
          setGradedDecisionFilter(saved.graded.decision);
        }
        if (saved.graded.sortOrder === "newest" || saved.graded.sortOrder === "oldest") {
          setGradedSortOrder(saved.graded.sortOrder);
        }
      }

      // Restore Manual Review filters
      if (saved.manual) {
        if (typeof saved.manual.searchTerm === "string") {
          setManualSearchTerm(saved.manual.searchTerm);
        }
        if (typeof saved.manual.priority === "string") {
          setManualPriorityFilter(saved.manual.priority);
        }
        if (saved.manual.sortOrder === "newest" || saved.manual.sortOrder === "oldest") {
          setManualSortOrder(saved.manual.sortOrder);
        }
      }
    } catch {
      // Silently handle localStorage errors
    }
  }, []);

  // Save filter state to localStorage whenever it changes
  useEffect(() => {
    if (typeof window === "undefined") {
      return;
    }

    const payload = {
      all: {
        searchTerm: gradingSearchTerm,
        priority: gradingPriorityFilter,
        eligibility: gradingEligibilityFilter,
        sortOrder: gradingSortOrder,
      },
      graded: {
        searchTerm: gradedSearchTerm,
        priority: gradedPriorityFilter,
        decision: gradedDecisionFilter,
        sortOrder: gradedSortOrder,
      },
      manual: {
        searchTerm: manualSearchTerm,
        priority: manualPriorityFilter,
        sortOrder: manualSortOrder,
      },
    };

    try {
      localStorage.setItem(FILTER_STORAGE_KEY, JSON.stringify(payload));
    } catch {
      // Silently handle localStorage errors
    }
  }, [
    gradingSearchTerm,
    gradingPriorityFilter,
    gradingEligibilityFilter,
    gradingSortOrder,
    gradedSearchTerm,
    gradedPriorityFilter,
    gradedDecisionFilter,
    gradedSortOrder,
    manualSearchTerm,
    manualPriorityFilter,
    manualSortOrder,
  ]);

  return {
    gradingSearchTerm,
    setGradingSearchTerm,
    gradingPriorityFilter,
    setGradingPriorityFilter,
    gradingEligibilityFilter,
    setGradingEligibilityFilter,
    gradingSortOrder,
    setGradingSortOrder,
    gradedSearchTerm,
    setGradedSearchTerm,
    gradedPriorityFilter,
    setGradedPriorityFilter,
    gradedDecisionFilter,
    setGradedDecisionFilter,
    gradedSortOrder,
    setGradedSortOrder,
    manualSearchTerm,
    setManualSearchTerm,
    manualPriorityFilter,
    setManualPriorityFilter,
    manualSortOrder,
    setManualSortOrder,
  };
};

/**
 * Hook that filters and sorts referrals based on search term, priority, eligibility, and sort order.
 * Memoizes searchable text and filtered results for performance.
 */
export const useFilteredReferrals = (
  referrals: ProcessedGradingLog[],
  filters: {
    searchTerm: string;
    priorityFilter: string;
    eligibilityFilter?: string;
    decisionFilter?: string;
    sortOrder: 'newest' | 'oldest';
  }
) => {
  // Pre-compute searchable text for each referral (memoized)
  const searchableData = useMemo(() => {
    return referrals.map(referralEntry => ({
      entry: referralEntry,
      searchableText: [
        referralEntry.log?.request_id,
        referralEntry.log?.model,
        referralEntry.log?.ruleset,
        referralEntry.log?.output,
        referralEntry.parsed?.eligibility_grade,
        referralEntry.parsed?.priority_grade,
        referralEntry.parsed?.reasoning,
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase()
    }));
  }, [referrals]);

  // Filter and sort referrals based on current filter values
  return useMemo(() => {
    const searchQuery = filters.searchTerm.trim().toLowerCase();

    // Apply all active filters
    const filtered = searchableData.filter(({
      entry: { normalizedEligibility, normalizedPriority },
      searchableText
    }) => {
      // Filter by priority if selected
      if (filters.priorityFilter && normalizedPriority !== filters.priorityFilter) {
        return false;
      }

      // Filter by eligibility if selected
      if (
        filters.eligibilityFilter &&
        normalizedEligibility !== filters.eligibilityFilter
      ) {
        return false;
      }

      // Filter by decision if selected (alternative to eligibility)
      if (filters.decisionFilter && normalizedEligibility !== filters.decisionFilter) {
        return false;
      }

      // Filter by search query if present
      if (searchQuery && !searchableText.includes(searchQuery)) {
        return false;
      }

      return true;
    }).map(({ entry }) => entry);

    // Sort by date (newest or oldest first)
    const sortedResults = [...filtered].sort((firstEntry, secondEntry) => {
      const firstDate = firstEntry.log?.created_at ? new Date(firstEntry.log.created_at).getTime() : 0;
      const secondDate = secondEntry.log?.created_at ? new Date(secondEntry.log.created_at).getTime() : 0;

      const firstDateInvalid = Number.isNaN(firstDate) || firstDate === 0;
      const secondDateInvalid = Number.isNaN(secondDate) || secondDate === 0;

      // Handle invalid dates - push to end
      if (firstDateInvalid && secondDateInvalid) {
        return 0;
      }
      if (firstDateInvalid) {
        return 1;
      }
      if (secondDateInvalid) {
        return -1;
      }

      // Sort by selected order (newest = descending, oldest = ascending)
      return filters.sortOrder === 'newest' ? secondDate - firstDate : firstDate - secondDate;
    });

    return sortedResults;
  }, [searchableData, filters]);
};

export default useReferralFilters;
