import { getDatabase } from '../database';
import { normalizePriority } from '../utils/dashboard.utils';
import type { 
  ReferralChangeHistory, 
  EditFormData,
  ProcessedGradingLog 
} from '../types/dashboard.types';

/**
 * Service for managing referral changes with full audit trail support.
 * Tracks all edits and reverts with user attribution and change history.
 */
export class ReferralChangeService {
  /**
   * Save a referral edit with change tracking.
   * Compares current and new data to identify changes, updates the grading log, and records audit trail.
   */
  static async saveReferralEdit(
    referralId: number,
    currentData: ProcessedGradingLog,
    newData: EditFormData,
    userId: string,
    changeReason?: string
  ): Promise<void> {
    // Track all field changes
    const changes: Array<{
      field_name: 'eligibility_grade' | 'priority_grade' | 'reasoning' | 'description';
      old_value: string | null;
      new_value: string | null;
    }> = [];

    // Check eligibility grade change
    const oldEligibility = currentData.parsed?.eligibility_grade || currentData.normalizedEligibility;
    if (oldEligibility !== newData.eligibility_grade) {
      changes.push({
        field_name: 'eligibility_grade',
        old_value: oldEligibility,
        new_value: newData.eligibility_grade
      });
    }
    
    // Check priority grade change (normalize both values for comparison)
    const oldPriority = currentData.parsed?.priority_grade || currentData.normalizedPriority;
    
    const normalizedOldPriority = normalizePriority(oldPriority);
    const normalizedNewPriority = normalizePriority(newData.priority_grade);
    
    if (normalizedOldPriority !== normalizedNewPriority) {
      changes.push({
        field_name: 'priority_grade',
        old_value: normalizedOldPriority,
        new_value: normalizedNewPriority
      });
    }

    // Check reasoning change
    const oldReasoning = currentData.parsed?.reasoning || '';
    if (oldReasoning !== newData.reasoning) {
      changes.push({
        field_name: 'reasoning',
        old_value: oldReasoning,
        new_value: newData.reasoning
      });
    }
    
    // Check description change (optional field)
    if (newData.description !== undefined) {
      const oldDescription = currentData.parsed?.description || '';
      if (oldDescription !== newData.description) {
        changes.push({
          field_name: 'description',
          old_value: oldDescription,
          new_value: newData.description
        });
      }
    }

    // No changes detected, nothing to save
    if (changes.length === 0) {
      return;
    }

    const db = getDatabase();
    
    // Build updated result preserving other fields
    const updatedResult = {
      eligibility_grade: newData.eligibility_grade,
      priority_grade: normalizePriority(newData.priority_grade),
      reasoning: newData.reasoning,
      ...(newData.description !== undefined && { description: newData.description }),
      ...(currentData.parsed?.total_score && { total_score: currentData.parsed.total_score }),
      ...(currentData.parsed?.criteria_analysis && { criteria_analysis: currentData.parsed.criteria_analysis }),
      ...(currentData.parsed?.missing_information && { missing_information: currentData.parsed.missing_information })
    };

    // Update grading log in database
    await db.grading.updateGradingLog(referralId, {
      output: JSON.stringify(updatedResult)
    });

    // Record all changes in audit trail
    const changeRecords = changes.map(change => ({
      referral_id: referralId,
      changed_by: userId,
      change_type: 'edit' as const,
      field_name: change.field_name,
      old_value: change.old_value,
      new_value: change.new_value,
      change_reason: changeReason
    }));

    await db.referralChanges.insertChanges(changeRecords);
  }

  /**
   * Get complete change history for a referral ordered by creation date (newest first).
   */
  static async getReferralChangeHistory(referralId: number): Promise<ReferralChangeHistory[]> {
    const db = getDatabase();
    return await db.referralChanges.getReferralChangeHistory(referralId);
  }

  /**
   * Revert referral to a specific historical change point.
   * Restores field values to their state at the target change.
   */
  static async revertReferralChange(
    referralId: number,
    targetChangeId: string,
    userId: string,
    revertReason?: string
  ): Promise<void> {
    console.log('Service: Starting revertReferralChange', { referralId, targetChangeId, userId });
    
    const history = await this.getReferralChangeHistory(referralId);
    
    // Find the target change in history
    const targetChangeIndex = history.findIndex(change => change.id === targetChangeId);
    if (targetChangeIndex === -1) {
      throw new Error('Target change not found');
    }

    const db = getDatabase();
    const currentGrading = await db.grading.getGradingLogById(referralId);
    const currentParsed = JSON.parse(currentGrading.output || '{}');

    console.log('Current state before revert:', currentParsed);
    console.log('Target change:', history[targetChangeIndex]);
    console.log('Full history:', history);

    const revertChanges: Array<{
      field_name: 'eligibility_grade' | 'priority_grade' | 'reasoning' | 'description';
      old_value: string | null;
      new_value: string | null;
    }> = [];

    const fieldsToRevert: Array<'eligibility_grade' | 'priority_grade' | 'reasoning' | 'description'> = 
      ['eligibility_grade', 'priority_grade', 'reasoning', 'description'];
    
    // Get the state that should exist at the target change time
    // We need to reconstruct what the state was AFTER the target change was applied
    const targetChangeTime = history[targetChangeIndex];
    
    // For each field, find the value at the target change point
    for (const fieldName of fieldsToRevert) {
      const currentValue = currentParsed[fieldName];
      let revertValue = currentValue;
      
      // Find what the value should be by working backwards from current state
      // to the target change time
      
      // Step 1: Start with current value and undo all changes that happened AFTER target
      const changesAfterTarget = history.slice(0, targetChangeIndex);
      
      for (const change of changesAfterTarget) {
        if (change.field_name === fieldName) {
          // Undo this change by reverting to its old_value
          revertValue = change.old_value;
          console.log(`Field ${fieldName}: Undoing change ${change.id}, setting to ${change.old_value}`);
        }
      }
      
      // Step 2: If the target change itself affects this field, 
      // the final value should be the new_value of the target change
      if (targetChangeTime.field_name === fieldName) {
        revertValue = targetChangeTime.new_value;
        console.log(`Field ${fieldName}: Target change affects this field, final value should be ${targetChangeTime.new_value}`);
      }
      
      console.log(`Field ${fieldName}: current=${currentValue}, should_be=${revertValue}`);
      
      // Only create a revert change if the value actually needs to change
      if (currentValue !== revertValue) {
        revertChanges.push({
          field_name: fieldName,
          old_value: currentValue,
          new_value: revertValue
        });
      }
    }

    console.log('Revert changes to apply:', revertChanges);

    if (revertChanges.length === 0) {
      console.log('No changes needed - already at target state');
      return;
    }

    // Apply the changes to the grading log
    const updatedResult = { ...currentParsed };
    revertChanges.forEach(change => {
      if (change.new_value === null) {
        delete updatedResult[change.field_name];
      } else {
        updatedResult[change.field_name] = change.new_value;
      }
    });

    console.log('Updated result after revert:', updatedResult);

    await db.grading.updateGradingLog(referralId, {
      output: JSON.stringify(updatedResult)
    });

    // Record the revert changes
    const revertRecords = revertChanges.map(change => ({
      referral_id: referralId,
      changed_by: userId,
      change_type: 'revert' as const,
      field_name: change.field_name,
      old_value: change.old_value,
      new_value: change.new_value,
      change_reason: revertReason || `Reverted to change ${targetChangeId}`
    }));

    await db.referralChanges.insertChanges(revertRecords);
    
    console.log('Service: revertReferralChange completed successfully');
  }

  /**
   * Revert referral back to original AI-generated values.
   * Finds the original values from the first edit changes in history.
   */
  static async revertToOriginal(
    referralId: number,
    userId: string,
    revertReason: string
  ): Promise<void> {
    const db = getDatabase();
    const currentGrading = await db.grading.getGradingLogById(referralId);
    const currentParsed = JSON.parse(currentGrading.output || '{}');

    // Fetch change history to determine original AI values
    const allChanges = await db.referralChanges.getReferralChangeHistory(referralId);
    let originalValues: {
      eligibility_grade?: string;
      priority_grade?: string;
      reasoning?: string;
      description?: string;
    } = {};
    
    if (allChanges.length === 0) {
      // No changes exist, current state IS the original AI state
      originalValues = {
        eligibility_grade: currentParsed.eligibility_grade,
        priority_grade: currentParsed.priority_grade,
        reasoning: currentParsed.reasoning,
        description: currentParsed.description
      };
    } else {
      // Find original values from the oldest EDIT changes only (ignore revert records)
      const editChanges = allChanges.filter(change => change.change_type === 'edit');
      const oldestEditChanges = editChanges.slice().reverse(); // Oldest first
      
      const fieldsToRevert: Array<'eligibility_grade' | 'priority_grade' | 'reasoning' | 'description'> = 
        ['eligibility_grade', 'priority_grade', 'reasoning', 'description'];
      
      for (const fieldName of fieldsToRevert) {
        // Find the first edit for each field to get original AI value
        const firstEditChange = oldestEditChanges.find(change => change.field_name === fieldName);
        if (firstEditChange && firstEditChange.old_value !== null) {
          // Use the old_value from the first EDIT change - this is the original AI value
          originalValues[fieldName as keyof typeof originalValues] = firstEditChange.old_value;
        } else {
          // Field was never edited, use current value as original
          originalValues[fieldName as keyof typeof originalValues] = currentParsed[fieldName];
        }
      }
    }

    // Build list of changes needed to restore original values
    const revertChanges: Array<{
      field_name: 'eligibility_grade' | 'priority_grade' | 'reasoning' | 'description';
      old_value: string | null;
      new_value: string | null;
    }> = [];

    const fieldsToCheck: Array<'eligibility_grade' | 'priority_grade' | 'reasoning' | 'description'> = ['eligibility_grade', 'priority_grade', 'reasoning', 'description'];
    
    for (const fieldName of fieldsToCheck) {
      const currentValue = currentParsed[fieldName];
      const originalValue = originalValues?.[fieldName as keyof typeof originalValues] || null;
      
      // Only revert if value differs from original
      if (currentValue !== originalValue) {
        revertChanges.push({
          field_name: fieldName,
          old_value: currentValue,
          new_value: originalValue
        });
      }
    }

    // No changes needed
    if (revertChanges.length === 0) {
      return;
    }

    // Apply original values
    const updatedResult = { ...currentParsed };
    revertChanges.forEach(change => {
      if (change.new_value === null) {
        delete updatedResult[change.field_name];
      } else {
        updatedResult[change.field_name] = change.new_value;
      }
    });

    // Update grading log
    await db.grading.updateGradingLog(referralId, {
      output: JSON.stringify(updatedResult)
    });

    // Record revert in audit trail
    const revertRecords = revertChanges.map(change => ({
      referral_id: referralId,
      changed_by: userId,
      change_type: 'revert' as const,
      field_name: change.field_name,
      old_value: change.old_value,
      new_value: change.new_value,
      change_reason: revertReason
    }));

    // This line was missing in your code:
    await db.referralChanges.insertChanges(revertRecords);
  }

  /**
   * Get summary statistics for referral changes within optional date range.
   * Returns total changes, breakdown by field, and breakdown by user.
   */
  static async getChangesSummary(
    referralId: number,
    fromDate?: string,
    toDate?: string
  ): Promise<{
    totalChanges: number;
    changesByField: Record<string, number>;
    changesByUser: Record<string, number>;
  }> {
    const db = getDatabase();
    const allChanges = await db.referralChanges.getReferralChangeHistory(referralId);
    
    // Filter changes by date range if provided
    let filteredChanges = allChanges;
    if (fromDate || toDate) {
      filteredChanges = allChanges.filter(change => {
        const changeDate = new Date(change.created_at);
        const fromDateTime = fromDate ? new Date(fromDate) : null;
        const toDateTime = toDate ? new Date(toDate) : null;
        
        if (fromDateTime && changeDate < fromDateTime) return false;
        if (toDateTime && changeDate > toDateTime) return false;
        return true;
      });
    }

    // Aggregate changes by field and by user
    const changesByField: Record<string, number> = {};
    const changesByUser: Record<string, number> = {};

    filteredChanges.forEach(change => {
      changesByField[change.field_name] = (changesByField[change.field_name] || 0) + 1;
      changesByUser[change.changed_by] = (changesByUser[change.changed_by] || 0) + 1;
    });

    return {
      totalChanges: filteredChanges.length,
      changesByField,
      changesByUser
    };
  }
}