import React from 'react';
import { PANEL_LAYOUT_CLASS } from '../../utils/dashboard.utils';

// All Referrals Filter Component
interface AllReferralsFiltersProps {
  searchTerm: string;
  onSearchChange: (value: string) => void;
  priorityFilter: string;
  onPriorityChange: (value: string) => void;
  eligibilityFilter: string;
  onEligibilityChange: (value: string) => void;
  sortOrder: "newest" | "oldest";
  onSortOrderChange: (value: "newest" | "oldest") => void;
  onReset: () => void;
}

export const AllReferralsFilters: React.FC<AllReferralsFiltersProps> = ({
  searchTerm,
  onSearchChange,
  priorityFilter,
  onPriorityChange,
  eligibilityFilter,
  onEligibilityChange,
  sortOrder,
  onSortOrderChange,
  onReset,
}) => (
  <div className={`${PANEL_LAYOUT_CLASS} space-y-5`}>
    <div className="flex flex-col sm:flex-row gap-3">
      <div className="flex-1">
        <label
          htmlFor="grading-search"
          className="block text-xs font-semibold text-gray-600 uppercase tracking-wide mb-2"
        >
          Search referrals
        </label>
        <input
          id="grading-search"
          type="search"
          value={searchTerm}
          onChange={(event) => onSearchChange(event.target.value)}
          placeholder="Search by request, model, ruleset, or reasoning"
          className="w-full rounded-md border border-gray-300 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-200"
        />
      </div>
      <div className="sm:w-48">
        <span className="block text-xs font-semibold text-gray-600 uppercase tracking-wide mb-2 invisible">
          Reset filters
        </span>
        <button
          type="button"
          onClick={onReset}
          className="w-full rounded-md border border-gray-300 px-3 py-2 text-sm font-medium text-gray-700 hover:bg-gray-100 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-200"
        >
          Reset filters
        </button>
      </div>
    </div>

    <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
      <div>
        <label
          htmlFor="grading-priority-filter"
          className="block text-xs font-semibold text-gray-600 uppercase tracking-wide mb-2"
        >
          Priority tag
        </label>
        <select
          id="grading-priority-filter"
          value={priorityFilter}
          onChange={(event) => onPriorityChange(event.target.value)}
          className="w-full rounded-md border border-gray-300 px-3 py-2 text-sm bg-white focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-200"
        >
          <option value="">All priorities</option>
          <option value="P1">P1 - Urgent</option>
          <option value="P2">P2 - Semi-urgent</option>
          <option value="P3">P3 - Routine</option>
          <option value="Other">Other / Unknown</option>
        </select>
      </div>

      <div>
        <label
          htmlFor="grading-eligibility-filter"
          className="block text-xs font-semibold text-gray-600 uppercase tracking-wide mb-2"
        >
          Eligibility
        </label>
        <select
          id="grading-eligibility-filter"
          value={eligibilityFilter}
          onChange={(event) => onEligibilityChange(event.target.value)}
          className="w-full rounded-md border border-gray-300 px-3 py-2 text-sm bg-white focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-200"
        >
          <option value="">All outcomes</option>
          <option value="Accept">Accept</option>
          <option value="Decline">Decline</option>
          <option value="Manual Review">Manual Review</option>
          <option value="Other">Other / Unknown</option>
        </select>
      </div>

      <div>
        <label
          htmlFor="grading-sort-order"
          className="block text-xs font-semibold text-gray-600 uppercase tracking-wide mb-2"
        >
          Sort by
        </label>
        <select
          id="grading-sort-order"
          value={sortOrder}
          onChange={(event) => onSortOrderChange(event.target.value as "newest" | "oldest")}
          className="w-full rounded-md border border-gray-300 px-3 py-2 text-sm bg-white focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-200"
        >
          <option value="newest">Newest first</option>
          <option value="oldest">Oldest first</option>
        </select>
      </div>
    </div>
  </div>
);

// Graded Referrals Filter Component
interface GradedReferralsFiltersProps {
  searchTerm: string;
  onSearchChange: (value: string) => void;
  priorityFilter: string;
  onPriorityChange: (value: string) => void;
  decisionFilter: string;
  onDecisionChange: (value: string) => void;
  sortOrder: "newest" | "oldest";
  onSortOrderChange: (value: "newest" | "oldest") => void;
  onReset: () => void;
}

export const GradedReferralsFilters: React.FC<GradedReferralsFiltersProps> = ({
  searchTerm,
  onSearchChange,
  priorityFilter,
  onPriorityChange,
  decisionFilter,
  onDecisionChange,
  sortOrder,
  onSortOrderChange,
  onReset,
}) => (
  <div className={`${PANEL_LAYOUT_CLASS} space-y-5`}>
    <div className="flex flex-col sm:flex-row gap-3">
      <div className="flex-1">
        <label
          htmlFor="graded-search"
          className="block text-xs font-semibold text-gray-600 uppercase tracking-wide mb-2"
        >
          Search graded referrals
        </label>
        <input
          id="graded-search"
          type="search"
          value={searchTerm}
          onChange={(event) => onSearchChange(event.target.value)}
          placeholder="Search by request, model, ruleset, or reasoning"
          className="w-full rounded-md border border-gray-300 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-200"
        />
      </div>
      <div className="sm:w-48">
        <span className="block text-xs font-semibold text-gray-600 uppercase tracking-wide mb-2 invisible">
          Reset filters
        </span>
        <button
          type="button"
          onClick={onReset}
          className="w-full rounded-md border border-gray-300 px-3 py-2 text-sm font-medium text-gray-700 hover:bg-gray-100 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-200"
        >
          Reset filters
        </button>
      </div>
    </div>

    <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
      <div>
        <label
          htmlFor="graded-priority-filter"
          className="block text-xs font-semibold text-gray-600 uppercase tracking-wide mb-2"
        >
          Priority tag
        </label>
        <select
          id="graded-priority-filter"
          value={priorityFilter}
          onChange={(event) => onPriorityChange(event.target.value)}
          className="w-full rounded-md border border-gray-300 px-3 py-2 text-sm bg-white focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-200"
        >
          <option value="">All priorities</option>
          <option value="P1">P1 - Urgent</option>
          <option value="P2">P2 - Semi-urgent</option>
          <option value="P3">P3 - Routine</option>
          <option value="Other">Other / Unknown</option>
        </select>
      </div>

      <div>
        <label
          htmlFor="graded-decision-filter"
          className="block text-xs font-semibold text-gray-600 uppercase tracking-wide mb-2"
        >
          Decision
        </label>
        <select
          id="graded-decision-filter"
          value={decisionFilter}
          onChange={(event) => onDecisionChange(event.target.value)}
          className="w-full rounded-md border border-gray-300 px-3 py-2 text-sm bg-white focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-200"
        >
          <option value="">All decisions</option>
          <option value="Accept">Accept</option>
          <option value="Decline">Decline</option>
        </select>
      </div>

      <div>
        <label
          htmlFor="graded-sort-order"
          className="block text-xs font-semibold text-gray-600 uppercase tracking-wide mb-2"
        >
          Sort by
        </label>
        <select
          id="graded-sort-order"
          value={sortOrder}
          onChange={(event) => onSortOrderChange(event.target.value as "newest" | "oldest")}
          className="w-full rounded-md border border-gray-300 px-3 py-2 text-sm bg-white focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-200"
        >
          <option value="newest">Newest first</option>
          <option value="oldest">Oldest first</option>
        </select>
      </div>
    </div>
  </div>
);

// Manual Referrals Filter Component
interface ManualReferralsFiltersProps {
  searchTerm: string;
  onSearchChange: (value: string) => void;
  priorityFilter: string;
  onPriorityChange: (value: string) => void;
  sortOrder: "newest" | "oldest";
  onSortOrderChange: (value: "newest" | "oldest") => void;
  onReset: () => void;
}

export const ManualReferralsFilters: React.FC<ManualReferralsFiltersProps> = ({
  searchTerm,
  onSearchChange,
  priorityFilter,
  onPriorityChange,
  sortOrder,
  onSortOrderChange,
  onReset,
}) => (
  <div className={`${PANEL_LAYOUT_CLASS} space-y-5`}>
    <div className="flex flex-col sm:flex-row gap-3">
      <div className="flex-1">
        <label
          htmlFor="manual-search"
          className="block text-xs font-semibold text-gray-600 uppercase tracking-wide mb-2"
        >
          Search manual referrals
        </label>
        <input
          id="manual-search"
          type="search"
          value={searchTerm}
          onChange={(event) => onSearchChange(event.target.value)}
          placeholder="Search by request, model, or reasoning"
          className="w-full rounded-md border border-gray-300 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-200"
        />
      </div>
      <div className="sm:w-48">
        <span className="block text-xs font-semibold text-gray-600 uppercase tracking-wide mb-2 invisible">
          Reset filters
        </span>
        <button
          type="button"
          onClick={onReset}
          className="w-full rounded-md border border-gray-300 px-3 py-2 text-sm font-medium text-gray-700 hover:bg-gray-100 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-200"
        >
          Reset filters
        </button>
      </div>
    </div>

    <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
      <div>
        <label
          htmlFor="manual-priority-filter"
          className="block text-xs font-semibold text-gray-600 uppercase tracking-wide mb-2"
        >
          Priority tag
        </label>
        <select
          id="manual-priority-filter"
          value={priorityFilter}
          onChange={(event) => onPriorityChange(event.target.value)}
          className="w-full rounded-md border border-gray-300 px-3 py-2 text-sm bg-white focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-200"
        >
          <option value="">All priorities</option>
          <option value="P1">P1 - Urgent</option>
          <option value="P2">P2 - Semi-urgent</option>
          <option value="P3">P3 - Routine</option>
          <option value="Other">Other / Unknown</option>
        </select>
      </div>

      <div>
        <label
          htmlFor="manual-sort-order"
          className="block text-xs font-semibold text-gray-600 uppercase tracking-wide mb-2"
        >
          Sort by
        </label>
        <select
          id="manual-sort-order"
          value={sortOrder}
          onChange={(event) => onSortOrderChange(event.target.value as "newest" | "oldest")}
          className="w-full rounded-md border border-gray-300 px-3 py-2 text-sm bg-white focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-200"
        >
          <option value="newest">Newest first</option>
          <option value="oldest">Oldest first</option>
        </select>
      </div>
    </div>
  </div>
);
