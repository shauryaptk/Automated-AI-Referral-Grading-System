import React, { useState, useEffect } from 'react';
import { format } from 'date-fns';
import { 
  History, 
  User, 
  Clock, 
  RotateCcw, 
  ChevronDown, 
  ChevronRight,
  AlertTriangle,
  FileText,
  CheckCircle2,
  XCircle,
  RefreshCw
} from 'lucide-react';
import { useAuth } from '../../hooks/useAuth';
import { ReferralChangeService } from '../../services/referralChangeService';
import type { ReferralChangeHistory } from '../../types/dashboard.types';
import { ConfirmationModal, TextInputModal } from '../ui';

interface ReferralChangeHistoryProps {
  referralId: number;
  onRevert?: (changeId: string, isOriginal: boolean) => Promise<void>; // Make it async
  className?: string;
}

interface ChangeGroup {
  timestamp: string;
  changes: ReferralChangeHistory[];
  changedBy: string;
  changeReason: string | null;
  changeType: 'edit' | 'revert';
}

const ReferralChangeHistoryComponent: React.FC<ReferralChangeHistoryProps> = ({
  referralId,
  onRevert,
  className = ''
}) => {
  const { user } = useAuth();
  const [history, setHistory] = useState<ReferralChangeHistory[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [expandedGroups, setExpandedGroups] = useState<Set<string>>(new Set());
  const [reverting, setReverting] = useState<string | null>(null);
  const [showConfirmRevert, setShowConfirmRevert] = useState<{
    isOpen: boolean;
    changeId: string;
    isOriginal: boolean;
  }>({ isOpen: false, changeId: '', isOriginal: false });
  const [showReasonModal, setShowReasonModal] = useState<{
    isOpen: boolean;
    changeId: string;
    isOriginal: boolean;
  }>({ isOpen: false, changeId: '', isOriginal: false });

  useEffect(() => {
    loadHistory();
  }, [referralId]);

  const loadHistory = async () => {
    try {
      setLoading(true);
      setError(null);
      const historyData = await ReferralChangeService.getReferralChangeHistory(referralId);
      setHistory(historyData);
    } catch (err) {
      console.error('Failed to load change history:', err);
      setError('Failed to load change history');
    } finally {
      setLoading(false);
    }
  };

  const handleRevert = async (changeId: string, isOriginal = false) => {
    if (!user?.email) {
      return;
    }

    setShowConfirmRevert({ 
      isOpen: true, 
      changeId, 
      isOriginal 
    });
  };

  const handleConfirmRevert = () => {
    setShowConfirmRevert({ isOpen: false, changeId: '', isOriginal: false });
    setShowReasonModal({ 
      isOpen: true, 
      changeId: showConfirmRevert.changeId, 
      isOriginal: showConfirmRevert.isOriginal 
    });
  };

  const handleRevertWithReason = async (reason: string) => {
    try {
      setReverting(showReasonModal.changeId);
      setShowReasonModal({ isOpen: false, changeId: '', isOriginal: false });
      
      console.log('Revert operation starting:', {
        referralId,
        changeId: showReasonModal.changeId,
        isOriginal: showReasonModal.isOriginal,
        userEmail: user?.email,
        reason
      });

      let revertResult;
      
      if (showReasonModal.isOriginal) {
        console.log('Reverting to original state...');
        revertResult = await ReferralChangeService.revertToOriginal(
          referralId,
          user?.email || '',
          reason
        );
      } else {
        console.log('Reverting specific change...');
        revertResult = await ReferralChangeService.revertReferralChange(
          referralId,
          showReasonModal.changeId,
          user?.email || '',
          reason
        );
      }

      console.log('Revert operation completed:', revertResult);

      // Force a complete refresh of both history and parent data
      await Promise.all([
        loadHistory(),
        onRevert?.(showReasonModal.changeId, showReasonModal.isOriginal)
      ]);

      console.log('Data refresh completed after revert');
      
    } catch (err) {
      console.error('Failed to revert changes:', err);
      
      // Show user-friendly error message
      setError(
        err instanceof Error 
          ? `Revert failed: ${err.message}` 
          : 'Failed to revert changes. Please try again.'
      );
      
      // Clear error after a few seconds
      setTimeout(() => setError(null), 5000);
      
    } finally {
      setReverting(null);
    }
  };

  const toggleGroupExpansion = (groupKey: string) => {
    const newExpanded = new Set(expandedGroups);
    if (newExpanded.has(groupKey)) {
      newExpanded.delete(groupKey);
    } else {
      newExpanded.add(groupKey);
    }
    setExpandedGroups(newExpanded);
  };

  const groupedChanges = React.useMemo(() => {
    const groupMap = new Map<string, ChangeGroup>();

    history.forEach(change => {
      const groupKey = `${change.created_at.substring(0, 16)}-${change.changed_by}-${change.change_type}`;
      
      if (!groupMap.has(groupKey)) {
        groupMap.set(groupKey, {
          timestamp: change.created_at,
          changes: [],
          changedBy: change.changed_by,
          changeReason: change.change_reason,
          changeType: change.change_type
        });
      }

      groupMap.get(groupKey)!.changes.push(change);
    });

    return Array.from(groupMap.values()).sort((a, b) => 
      new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime()
    );
  }, [history]);

  const getFieldDisplayName = (fieldName: string) => {
    switch (fieldName) {
      case 'eligibility_grade': return 'Eligibility';
      case 'priority_grade': return 'Priority';
      case 'reasoning': return 'Reasoning';
      case 'description': return 'Description';
      default: return fieldName;
    }
  };

  const getChangeTypeIcon = (changeType: 'edit' | 'revert') => {
    if (changeType === 'revert') {
      return <RotateCcw className="w-4 h-4 text-orange-600" />;
    }
    return <FileText className="w-4 h-4 text-blue-600" />;
  };

  const getValueDisplayColor = (value: string | null, isOld = false) => {
    if (value === null) return 'text-gray-400';
    
    if (value === 'Accept' || value === 'Eligible') return 'text-green-700';
    if (value === 'Decline' || value === 'Not Eligible') return 'text-red-700';
    if (value.startsWith('P1')) return 'text-red-600';
    if (value.startsWith('P2')) return 'text-yellow-600';
    if (value.startsWith('P3')) return 'text-green-600';
    
    return isOld ? 'text-gray-600' : 'text-gray-900';
  };

  if (loading) {
    return (
      <div className={`${className} animate-pulse`}>
        <div className="flex items-center gap-2 mb-4">
          <div className="w-5 h-5 bg-gray-200 rounded" />
          <div className="w-32 h-4 bg-gray-200 rounded" />
        </div>
        {Array.from({ length: 3 }).map((_, i) => (
          <div key={i} className="mb-4 p-4 border border-gray-200 rounded-lg">
            <div className="w-48 h-4 bg-gray-200 rounded mb-2" />
            <div className="w-full h-3 bg-gray-200 rounded" />
          </div>
        ))}
      </div>
    );
  }

  if (error) {
    return (
      <div className={`${className} text-center py-8`}>
        <AlertTriangle className="w-8 h-8 text-red-500 mx-auto mb-2" />
        <p className="text-red-600 font-medium">{error}</p>
        <button
          onClick={loadHistory}
          className="mt-2 text-sm text-blue-600 hover:text-blue-700"
        >
          Try again
        </button>
      </div>
    );
  }

  if (groupedChanges.length === 0) {
    return (
      <div className={`${className} text-center py-8`}>
        <History className="w-8 h-8 text-gray-400 mx-auto mb-2" />
        <p className="text-gray-500 font-medium">No change history available</p>
        <p className="text-sm text-gray-400">Changes will appear here when edits are made.</p>
      </div>
    );
  }

  return (
    <div className={className}>
      <div className="flex items-center justify-between mb-4">
        <div className="flex items-center gap-2">
          <History className="w-5 h-5 text-blue-600" />
          <h3 className="text-lg font-semibold text-gray-900">Change History</h3>
        </div>
        
        {history.length > 0 && (
          <button
            onClick={() => handleRevert('original', true)}
            disabled={!!reverting}
            className="flex items-center gap-2 px-3 py-1.5 text-sm font-medium text-blue-600 hover:text-blue-700 hover:bg-blue-50 rounded-lg transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
          >
            <RefreshCw className="w-4 h-4" />
            Revert to Original
          </button>
        )}
      </div>

      <div className="space-y-4">
        {groupedChanges.map((group, groupIndex) => {
          const groupKey = `${group.timestamp}-${group.changedBy}`;
          const isExpanded = expandedGroups.has(groupKey);
          const isReverted = reverting === group.changes[0]?.id;

          return (
            <div
              key={groupKey}
              className="border border-gray-200 rounded-lg bg-white shadow-sm"
            >
              <div className="px-4 py-3 border-b border-gray-100">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-3">
                    <button
                      onClick={() => toggleGroupExpansion(groupKey)}
                      className="text-gray-500 hover:text-gray-700"
                    >
                      {isExpanded ? (
                        <ChevronDown className="w-4 h-4" />
                      ) : (
                        <ChevronRight className="w-4 h-4" />
                      )}
                    </button>
                    
                    {getChangeTypeIcon(group.changeType)}
                    
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-medium text-gray-900">
                          {group.changeType === 'revert' ? 'Reverted' : 'Modified'} {group.changes.length} field{group.changes.length !== 1 ? 's' : ''}
                        </span>
                        {group.changeType === 'revert' && (
                          <span className="px-2 py-1 text-xs font-medium bg-orange-100 text-orange-700 rounded-full">
                            REVERT
                          </span>
                        )}
                      </div>
                      <div className="flex items-center gap-4 text-sm text-gray-500 mt-1">
                        <div className="flex items-center gap-1">
                          <User className="w-3 h-3" />
                          <span>{group.changedBy}</span>
                        </div>
                        <div className="flex items-center gap-1">
                          <Clock className="w-3 h-3" />
                          <span>{format(new Date(group.timestamp), 'MMM dd, yyyy HH:mm')}</span>
                        </div>
                      </div>
                    </div>
                  </div>

                  {groupIndex > 0 && group.changeType !== 'revert' && (
                    <button
                      onClick={() => handleRevert(group.changes[0].id)}
                      disabled={isReverted}
                      className="flex items-center gap-1 px-3 py-1 text-sm font-medium text-orange-600 hover:text-orange-700 hover:bg-orange-50 rounded-lg transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                    >
                      <RotateCcw className="w-3 h-3" />
                      {isReverted ? 'Reverting...' : 'Revert to this'}
                    </button>
                  )}
                </div>

                {group.changeReason && (
                  <div className="mt-2 text-sm text-gray-600 italic">
                    "{group.changeReason}"
                  </div>
                )}
              </div>

              {isExpanded && (
                <div className="px-4 py-3">
                  <div className="space-y-3">
                    {group.changes.map((change) => (
                      <div
                        key={change.id}
                        className="flex items-start gap-3 p-3 bg-gray-50 rounded-lg"
                      >
                        <div className="w-24 text-xs font-semibold text-gray-500 uppercase tracking-wide">
                          {getFieldDisplayName(change.field_name)}
                        </div>
                        
                        <div className="flex-1 space-y-2">
                          {change.old_value !== null && (
                            <div className="flex items-center gap-2">
                              <XCircle className="w-4 h-4 text-red-500 flex-shrink-0" />
                              <div className="flex-1">
                                <div className="text-xs text-gray-500 mb-1">From:</div>
                                <div className={`text-sm ${getValueDisplayColor(change.old_value, true)} line-through`}>
                                  {change.old_value || '(empty)'}
                                </div>
                              </div>
                            </div>
                          )}
                          
                          {change.new_value !== null && (
                            <div className="flex items-center gap-2">
                              <CheckCircle2 className="w-4 h-4 text-green-500 flex-shrink-0" />
                              <div className="flex-1">
                                <div className="text-xs text-gray-500 mb-1">To:</div>
                                <div className={`text-sm font-medium ${getValueDisplayColor(change.new_value)}`}>
                                  {change.new_value || '(empty)'}
                                </div>
                              </div>
                            </div>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          );
        })}
      </div>
      
      {/* Confirmation Modal */}
      <ConfirmationModal
        isOpen={showConfirmRevert.isOpen}
        onClose={() => setShowConfirmRevert({ isOpen: false, changeId: '', isOriginal: false })}
        onConfirm={handleConfirmRevert}
        title={showConfirmRevert.isOriginal ? 'Revert to Original' : 'Revert Changes'}
        message={showConfirmRevert.isOriginal 
          ? 'This will undo all changes and restore the original AI analysis. Are you sure?'
          : 'This will undo all changes made after this point. Are you sure you want to continue?'
        }
        confirmText="Continue"
        type="warning"
      />
      
      {/* Reason Input Modal */}
      <TextInputModal
        isOpen={showReasonModal.isOpen}
        onClose={() => setShowReasonModal({ isOpen: false, changeId: '', isOriginal: false })}
        onSubmit={handleRevertWithReason}
        title="Reason for Revert"
        message="Please provide a reason for this revert. This will be recorded in the change history."
        placeholder="e.g., 'Incorrect information provided', 'New evidence available', etc."
        submitText="Revert"
        isLoading={!!reverting}
      />
    </div>
  );
};

export default ReferralChangeHistoryComponent;
