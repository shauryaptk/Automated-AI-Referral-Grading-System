import React, { useState, memo, useCallback, useEffect } from "react";
import {
  LogOut,
  Database,
  Activity,
  Brain,
  Users,
  RefreshCw,
  BarChart,
  Check,
  Wrench,
} from "lucide-react";
import { useAuth } from "../hooks/useAuth";
import useDashboardData from "../hooks/useDashboardData";
import { useFilters } from "../contexts/FilterContext";
import { getDatabase } from "../database";
import { format } from "date-fns";
import { EmptyState, StatusIcon } from "../components/ui";
import { FilterProvider } from "../contexts/FilterContext";
import healthnzLogo from "../assets/healthnz_logo.png";
import {
  AllReferralsFilters,
  GradedReferralsFilters,
  ManualReferralsFilters,
} from "../components/dashboard/ReferralFilters";
import ReferralTable from "../components/dashboard/ReferralTable";
import ReferralDetailsModal from "../components/dashboard/ReferralDetailsModal";
import ReferralEditModal from "../components/dashboard/ReferralEditModal";
import type { ProcessedGradingLog } from "../types/dashboard.types";
import {
  PANEL_CONTAINER_CLASS,
  PANEL_LAYOUT_CLASS,
  getStatusColor,
} from "../utils/dashboard.utils";
import {
  PerformanceChart,
  MicroserviceTimingChart,
  ModelPerformanceChart,
} from "../components/charts";

interface DashboardContentProps {
  dashboardData: ReturnType<typeof useDashboardData>;
}

const DashboardContent: React.FC<DashboardContentProps> = memo(
  ({ dashboardData }) => {
    const { user, signOut } = useAuth();
    const [activeTab, setActiveTab] = useState("all-referrals");
    const [selectedReferral, setSelectedReferral] =
      useState<ProcessedGradingLog | null>(null);
    const [editingReferral, setEditingReferral] =
      useState<ProcessedGradingLog | null>(null);

    const {
      loading,
      microserviceLogs,
      processedGradingLogs,
      gradingAnalytics,
      fetchData,
      fetchGradingLogsForTimeRange,
      updateGradingLogInState,
      stateVersion,
    } = dashboardData;

    const {
      allFilters,
      filteredAllReferrals,
      handleResetAllFilters,
      gradedFilters,
      filteredGradedReferrals,
      handleResetGradedFilters,
      manualFilters,
      filteredManualReferrals,
      handleResetManualFilters,
    } = useFilters();

    const handleSelectReferral = useCallback(
      (referral: ProcessedGradingLog) => {
        setSelectedReferral(referral);
      },
      []
    );

    const handleEditReferral = useCallback((referral: ProcessedGradingLog) => {
      setEditingReferral(referral);
    }, []);

    const handleSaveEdit = useCallback(
      async (eligibility: string, priority: string, reasoning: string) => {
        if (!editingReferral) {
          return;
        }

        try {
          const db = getDatabase();
          const updatedResult = {
            eligibility_grade: eligibility,
            priority_grade: priority,
            reasoning: reasoning,
            description: editingReferral.parsed?.description || "",
          };

          const updatedOutput = JSON.stringify(updatedResult);

          await db.grading.updateGradingLog(parseInt(editingReferral.log.id), {
            output: updatedOutput,
          });

          updateGradingLogInState(
            parseInt(editingReferral.log.id),
            updatedOutput
          );
          setEditingReferral(null);
        } catch {
          alert("An error occurred while saving. Please try again");
        }
      },
      [editingReferral, updateGradingLogInState]
    );

    const handleResetAllFiltersWithClear = useCallback(() => {
      handleResetAllFilters();
      setSelectedReferral(null);
    }, [handleResetAllFilters]);

    const handleResetGradedFiltersWithClear = useCallback(() => {
      handleResetGradedFilters();
      setSelectedReferral(null);
    }, [handleResetGradedFilters]);

    const handleResetManualFiltersWithClear = useCallback(() => {
      handleResetManualFilters();
      setSelectedReferral(null);
    }, [handleResetManualFilters]);

    const handleReferralUpdate = useCallback(
      async (updatedReferral: ProcessedGradingLog) => {
        updateGradingLogInState(
          parseInt(updatedReferral.log.id),
          updatedReferral.log.output || ""
        );
        setSelectedReferral(updatedReferral);
      },
      [updateGradingLogInState]
    );

    useEffect(() => {
      if (selectedReferral && processedGradingLogs.length > 0) {
        const updatedReferral = processedGradingLogs.find(
          (referral) => referral.log.id === selectedReferral.log.id
        );

        if (updatedReferral) {
          const hasDataChanges =
            updatedReferral.parsed?.eligibility_grade !==
              selectedReferral.parsed?.eligibility_grade ||
            updatedReferral.parsed?.priority_grade !==
              selectedReferral.parsed?.priority_grade ||
            updatedReferral.parsed?.reasoning !==
              selectedReferral.parsed?.reasoning ||
            updatedReferral.parsed?.description !==
              selectedReferral.parsed?.description ||
            updatedReferral.normalizedEligibility !==
              selectedReferral.normalizedEligibility ||
            updatedReferral.normalizedPriority !==
              selectedReferral.normalizedPriority;

          const hasObjectReferenceChange = updatedReferral !== selectedReferral;

          if (hasDataChanges || hasObjectReferenceChange) {
            setSelectedReferral(updatedReferral);
          }
        }
      }
    }, [processedGradingLogs, selectedReferral?.log.id]);

    const renderLoadingState = () => {
      if (activeTab === "overview") {
        return (
          <div className="space-y-4">
            {Array.from({ length: 5 }).map((_, skeletonIndex) => (
              <div
                key={`overview-skeleton-${skeletonIndex}`}
                className="flex items-center justify-between rounded-lg bg-gray-50 p-4"
              >
                <div className="flex items-center gap-3">
                  <div className="h-10 w-10 rounded-full bg-gray-200 animate-pulse" />
                  <div className="space-y-2">
                    <div className="h-3 w-28 rounded bg-gray-200 animate-pulse" />
                    <div className="h-3 w-20 rounded bg-gray-200 animate-pulse" />
                  </div>
                </div>
                <div className="h-3 w-24 rounded bg-gray-200 animate-pulse" />
              </div>
            ))}
          </div>
        );
      }

      return (
        <div className="space-y-4">
          <div className="rounded-lg border border-gray-200 bg-white p-4">
            <div className="grid grid-cols-1 gap-3 animate-pulse md:grid-cols-3">
              {Array.from({ length: 3 }).map((_, filterIndex) => (
                <div
                  key={`filter-skeleton-${filterIndex}`}
                  className="space-y-2"
                >
                  <div className="h-3 w-24 rounded bg-gray-200" />
                  <div className="h-9 w-full rounded bg-gray-200" />
                </div>
              ))}
            </div>
          </div>
        </div>
      );
    };

    return (
      <div className="min-h-screen bg-gradient-to-br from-slate-50 via-blue-50/40 to-white text-slate-900">
        <header className="bg-[#122a4b] border-b border-[#122a4b]/20 shadow-sm">
          <div className="max-w-8xl mx-auto px-4 sm:px-6 lg:px-8">
            <div className="flex justify-between items-center py-4">
              <div className="flex items-center space-x-6">
                <img
                  src={healthnzLogo}
                  alt="Health New Zealand Logo"
                  className="h-18 w-auto object-contain p-4"
                />
              </div>
              <div className="flex items-center space-x-4">
                <button
                  onClick={fetchData}
                  className="flex items-center space-x-2 rounded-xl bg-white/10 border border-white/20 px-3 py-2 text-sm font-medium text-white shadow-sm transition-all hover:bg-white/15 focus-visible:outline focus-visible:outline-offset-2 focus-visible:outline-white/30"
                  disabled={loading}
                >
                  <RefreshCw
                    className={`w-4 h-4 ${loading ? "animate-spin" : ""}`}
                  />
                  <span>Refresh</span>
                </button>
                <div className="flex items-center space-x-2 rounded-full border border-white/20 bg-white/10 px-3 py-2 text-sm text-white shadow-sm">
                  <Users className="w-4 h-4" />
                  <span className="font-medium">{user?.email}</span>
                </div>
                <button
                  onClick={signOut}
                  className="flex items-center space-x-2 rounded-xl bg-white text-[#122a4b] px-3 py-2 text-sm font-medium shadow-sm transition-all hover:bg-white/95 focus-visible:outline focus-visible:outline-offset-2 focus-visible:outline-white/30"
                >
                  <LogOut className="w-4 h-4" />
                  <span>Sign Out</span>
                </button>
              </div>
            </div>
          </div>
        </header>

        <main className="mx-auto max-w-375 px-4 sm:px-6 lg:px-8 py-10 space-y-8">
          <div className={`${PANEL_CONTAINER_CLASS} overflow-hidden p-0`}>
            <div className="border-b border-slate-200 bg-slate-50/70">
              <nav className="-mb-px flex flex-wrap">
                {[
                  { id: "all-referrals", name: "All Referrals", icon: Brain },
                  {
                    id: "graded-referrals",
                    name: "Graded Referrals",
                    icon: Check,
                  },
                  {
                    id: "manual-referrals",
                    name: "Manual Referrals",
                    icon: Wrench,
                  },
                  {
                    id: "performance-metrics",
                    name: "Performance Metrics",
                    icon: BarChart,
                  },
                  {
                    id: "overview",
                    name: "Overview",
                    icon: Activity,
                    hidden: true,
                  },
                  {
                    id: "extraction",
                    name: "Extraction Logs",
                    icon: Database,
                    hidden: true,
                  },
                ].map((tabConfig) => {
                  const TabIcon = tabConfig.icon;
                  const isActive = activeTab === tabConfig.id;
                  const baseClasses =
                    "flex flex-1 items-center justify-center gap-2 px-6 py-4 text-sm font-medium border-b-2 transition-colors focus-visible:outline focus-visible:outline-offset-2 focus-visible:outline-[#122a4b]";
                  const stateClasses = isActive
                    ? "border-[#122a4b] bg-white text-[#122a4b]"
                    : "border-transparent text-slate-500 hover:bg-white/70 hover:text-[#122a4b]";
                  const hiddenClasses = tabConfig.hidden ? "hidden" : "";

                  return (
                    <button
                      key={tabConfig.id}
                      onClick={() => setActiveTab(tabConfig.id)}
                      className={`${baseClasses} ${stateClasses} ${hiddenClasses}`}
                      aria-hidden={tabConfig.hidden}
                      tabIndex={tabConfig.hidden ? -1 : 0}
                    >
                      <TabIcon className="w-4 h-4" />
                      <span>{tabConfig.name}</span>
                    </button>
                  );
                })}
              </nav>
            </div>

            <div className="p-6">
              {loading ? (
                renderLoadingState()
              ) : (
                <>
                  {activeTab === "all-referrals" && (
                    <div className="space-y-6">
                      <div className="flex items-center justify-between">
                        <h2 className="text-xl font-semibold text-gray-900">
                          All Referrals
                        </h2>
                        <p className="text-xs text-gray-500 hidden sm:block">
                          Click any referral to view full reasoning and grading
                          details.
                        </p>
                      </div>
                      <div className="space-y-4">
                        <AllReferralsFilters
                          searchTerm={allFilters.gradingSearchTerm}
                          onSearchChange={allFilters.setGradingSearchTerm}
                          priorityFilter={allFilters.gradingPriorityFilter}
                          onPriorityChange={allFilters.setGradingPriorityFilter}
                          eligibilityFilter={
                            allFilters.gradingEligibilityFilter
                          }
                          onEligibilityChange={
                            allFilters.setGradingEligibilityFilter
                          }
                          sortOrder={allFilters.gradingSortOrder}
                          onSortOrderChange={allFilters.setGradingSortOrder}
                          onReset={handleResetAllFiltersWithClear}
                        />
                        <ReferralTable
                          entries={filteredAllReferrals}
                          emptyMessage="No referrals match the current filters."
                          onSelectReferral={handleSelectReferral}
                        />
                      </div>
                    </div>
                  )}

                  {activeTab === "graded-referrals" && (
                    <div className="space-y-6">
                      <div className="flex items-center justify-between">
                        <h2 className="text-xl font-semibold text-gray-900">
                          Graded Referrals
                        </h2>
                        <p className="text-xs text-gray-500 hidden sm:block">
                          Referrals automatically resolved by the model.
                        </p>
                      </div>
                      <div className="space-y-4">
                        <GradedReferralsFilters
                          searchTerm={gradedFilters.gradedSearchTerm}
                          onSearchChange={gradedFilters.setGradedSearchTerm}
                          priorityFilter={gradedFilters.gradedPriorityFilter}
                          onPriorityChange={
                            gradedFilters.setGradedPriorityFilter
                          }
                          decisionFilter={gradedFilters.gradedDecisionFilter}
                          onDecisionChange={
                            gradedFilters.setGradedDecisionFilter
                          }
                          sortOrder={gradedFilters.gradedSortOrder}
                          onSortOrderChange={gradedFilters.setGradedSortOrder}
                          onReset={handleResetGradedFiltersWithClear}
                        />
                        <ReferralTable
                          entries={filteredGradedReferrals}
                          emptyMessage="No graded referrals are available yet."
                          onSelectReferral={handleSelectReferral}
                        />
                      </div>
                    </div>
                  )}

                  {activeTab === "manual-referrals" && (
                    <div className="space-y-6">
                      <div className="flex items-center justify-between">
                        <h2 className="text-xl font-semibold text-gray-900">
                          Manual Referrals
                        </h2>
                        <p className="text-xs text-gray-500 hidden sm:block">
                          These referrals need a human decision.
                        </p>
                      </div>
                      <div className="space-y-4">
                        <ManualReferralsFilters
                          searchTerm={manualFilters.manualSearchTerm}
                          onSearchChange={manualFilters.setManualSearchTerm}
                          priorityFilter={manualFilters.manualPriorityFilter}
                          onPriorityChange={
                            manualFilters.setManualPriorityFilter
                          }
                          sortOrder={manualFilters.manualSortOrder}
                          onSortOrderChange={manualFilters.setManualSortOrder}
                          onReset={handleResetManualFiltersWithClear}
                        />
                        <ReferralTable
                          entries={filteredManualReferrals}
                          emptyMessage="There are currently no referrals requiring manual review."
                          isManualTab={true}
                          onSelectReferral={handleSelectReferral}
                          onEditReferral={handleEditReferral}
                        />
                      </div>
                    </div>
                  )}

                  {activeTab === "performance-metrics" && (
                    <div className="space-y-6">
                      <div className="flex items-center justify-between">
                        <h2 className="text-xl font-semibold text-gray-900">
                          Performance Metrics
                        </h2>
                        <p className="text-xs text-gray-500 hidden sm:block">
                          Monitor performance of automation over time.
                        </p>
                      </div>
                      {gradingAnalytics.total === 0 && (
                        <EmptyState
                          icon={<BarChart className="w-5 h-5" />}
                          title="No performance data yet"
                          description="Metrics will populate once referrals have been processed by the grading service."
                        />
                      )}

                      {/* Main layout */}
                      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                        {/* Stats stacked vertically in single panel */}
                        <div className="lg:col-span-1">
                          <div className={PANEL_LAYOUT_CLASS}>
                            <h3 className="text-lg font-semibold text-gray-900 mb-4">
                              Key Metrics
                            </h3>
                            <div className="space-y-3">
                              <div>
                                <p className="text-xs font-semibold uppercase tracking-wide text-gray-500">
                                  Total referrals processed
                                </p>
                                <p className="mt-1 text-xl font-bold text-[#122a4b]">
                                  {gradingAnalytics.total}
                                </p>
                              </div>

                              <div>
                                <p className="text-xs font-semibold uppercase tracking-wide text-gray-500">
                                  P1 - Urgent Referrals
                                </p>
                                <p className="mt-1 text-xl font-bold text-red-600">
                                  {gradingAnalytics.total > 0
                                    ? (
                                        (gradingAnalytics.priorityCounts.P1 /
                                          gradingAnalytics.total) *
                                        100
                                      ).toFixed(1)
                                    : "0.0"}
                                  %
                                </p>
                              </div>

                              <div>
                                <p className="text-xs font-semibold uppercase tracking-wide text-gray-500">
                                  Manual Grading
                                </p>
                                <p className="mt-1 text-xl font-bold text-grey-700">
                                  {(
                                    gradingAnalytics.manualReviewRate * 100
                                  ).toFixed(1)}
                                  %
                                </p>
                              </div>
                            </div>
                          </div>
                        </div>

                        {/* Priority Distribution with Lines */}
                        <div className="lg:col-span-2">
                          <div className={PANEL_LAYOUT_CLASS}>
                            <h3 className="text-lg font-semibold text-gray-900 mb-4">
                              Priority Distribution
                            </h3>
                            <div className="space-y-4">
                              {[
                                {
                                  label: "P1 - Urgent",
                                  value: gradingAnalytics.priorityCounts.P1,
                                  classes: "bg-red-500",
                                },
                                {
                                  label: "P2 - Semi-urgent",
                                  value: gradingAnalytics.priorityCounts.P2,
                                  classes: "bg-yellow-500",
                                },
                                {
                                  label: "P3 - Routine",
                                  value: gradingAnalytics.priorityCounts.P3,
                                  classes: "bg-green-500",
                                },
                                {
                                  label: "Other / Unknown",
                                  value: gradingAnalytics.priorityCounts.Other,
                                  classes: "bg-gray-400",
                                },
                              ].map((item) => {
                                const total = gradingAnalytics.total || 1;
                                const percentage = (
                                  (item.value / total) *
                                  100
                                ).toFixed(1);
                                return (
                                  <div key={item.label} className="space-y-1">
                                    <div className="flex items-center justify-between text-xs font-semibold text-gray-600 uppercase tracking-wide">
                                      <span>{item.label}</span>
                                      <span>{percentage}%</span>
                                    </div>
                                    <div className="h-2.5 rounded-full bg-gray-100 overflow-hidden">
                                      <div
                                        className={`h-full ${item.classes}`}
                                        style={{
                                          width: `${Math.min(
                                            100,
                                            (item.value / total) * 100
                                          )}%`,
                                        }}
                                      />
                                    </div>
                                  </div>
                                );
                              })}
                            </div>
                          </div>
                        </div>
                      </div>
                      {/* Performance Over Time Chart */}
                      <PerformanceChart
                        processedGradingLogs={processedGradingLogs}
                        fetchGradingLogsForTimeRange={
                          fetchGradingLogsForTimeRange
                        }
                        panelClassName={PANEL_LAYOUT_CLASS}
                      />
                      <ModelPerformanceChart
                        processedGradingLogs={processedGradingLogs}
                        fetchGradingLogsForTimeRange={
                          fetchGradingLogsForTimeRange
                        }
                        panelClassName={PANEL_LAYOUT_CLASS}
                      />
                      <MicroserviceTimingChart
                        microserviceLogs={microserviceLogs}
                        panelClassName={PANEL_LAYOUT_CLASS}
                      />
                    </div>
                  )}

                  {activeTab === "overview" && (
                    <div className="space-y-6">
                      <h2 className="text-xl font-semibold text-gray-900">
                        Recent Activity
                      </h2>
                      {microserviceLogs.length === 0 ? (
                        <EmptyState
                          icon={<Activity className="w-5 h-5" />}
                          title="No recent activity"
                          description="When microservices process referrals, their latest events will appear here."
                        />
                      ) : (
                        <div className="space-y-4">
                          {microserviceLogs.slice(0, 10).map((activityLog) => (
                            <div
                              key={activityLog.id}
                              className={`${PANEL_CONTAINER_CLASS} flex items-center justify-between px-5 py-4 transition-transform hover:-translate-y-0.5`}
                            >
                              <div className="flex items-center space-x-3">
                                <StatusIcon status={activityLog.status} />
                                <span className="font-medium">
                                  {activityLog.microservice}
                                </span>
                                <span
                                  className={`rounded-full px-2 py-1 text-xs ${getStatusColor(
                                    activityLog.status
                                  )}`}
                                >
                                  {activityLog.status}
                                </span>
                              </div>
                              <div className="text-sm text-slate-500">
                                Request: {activityLog.request_id} •{" "}
                                {activityLog.created_at
                                  ? format(
                                      new Date(activityLog.created_at),
                                      "MMM dd, HH:mm:ss"
                                    )
                                  : "Unknown time"}
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  )}
                </>
              )}
            </div>
          </div>
        </main>

        <ReferralDetailsModal
          key={
            selectedReferral?.log.id
              ? `${selectedReferral.log.id}-${stateVersion}`
              : "empty"
          }
          referral={selectedReferral}
          onClose={() => setSelectedReferral(null)}
          onReferralUpdate={handleReferralUpdate}
        />
        <ReferralEditModal
          referral={editingReferral}
          onClose={() => setEditingReferral(null)}
          onSave={handleSaveEdit}
        />
      </div>
    );
  }
);

const DashboardPage: React.FC = () => {
  const dashboardData = useDashboardData();
  const {
    processedGradingLogs,
    gradedReferrals,
    manualReferrals,
    stateVersion,
  } = dashboardData;

  return (
    <FilterProvider
      key={`filter-provider-${stateVersion}`}
      processedGradingLogs={processedGradingLogs}
      gradedReferrals={gradedReferrals}
      manualReferrals={manualReferrals}
    >
      <DashboardContent
        key={`dashboard-content-${stateVersion}`}
        dashboardData={dashboardData}
      />
    </FilterProvider>
  );
};

export default DashboardPage;
