import { getDatabase } from '../database';
import { normalizePriority } from '../utils/dashboard.utils';
import type { 
  ReferralChangeHistory, 
  EditFormData,
  ProcessedGradingLog 
} from '../types/dashboard.types';

export class ReferralChangeService {
  static async saveReferralEdit(
    referralId: number,
    currentData: ProcessedGradingLog,
    newData: EditFormData,
    userId: string,
    changeReason?: string
  ): Promise<void> {
    const changes: Array<{
      field_name: 'eligibility_grade' | 'priority_grade' | 'reasoning' | 'description';
      old_value: string | null;
      new_value: string | null;
    }> = [];

    const oldEligibility = currentData.parsed?.eligibility_grade || currentData.normalizedEligibility;
    if (oldEligibility !== newData.eligibility_grade) {
      changes.push({
        field_name: 'eligibility_grade',
        old_value: oldEligibility,
        new_value: newData.eligibility_grade
      });
    }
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

    const oldReasoning = currentData.parsed?.reasoning || '';
    if (oldReasoning !== newData.reasoning) {
      changes.push({
        field_name: 'reasoning',
        old_value: oldReasoning,
        new_value: newData.reasoning
      });
    }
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

    if (changes.length === 0) {
      return;
    }

    const db = getDatabase();
    
    const updatedResult = {
      eligibility_grade: newData.eligibility_grade,
      priority_grade: normalizePriority(newData.priority_grade),
      reasoning: newData.reasoning,
      ...(newData.description !== undefined && { description: newData.description }),
      ...(currentData.parsed?.total_score && { total_score: currentData.parsed.total_score }),
      ...(currentData.parsed?.criteria_analysis && { criteria_analysis: currentData.parsed.criteria_analysis }),
      ...(currentData.parsed?.missing_information && { missing_information: currentData.parsed.missing_information })
    };

    await db.grading.updateGradingLog(referralId, {
      output: JSON.stringify(updatedResult)
    });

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

  static async getReferralChangeHistory(referralId: number): Promise<ReferralChangeHistory[]> {
    const db = getDatabase();
    return await db.referralChanges.getReferralChangeHistory(referralId);
  }

  static async revertReferralChange(
    referralId: number,
    targetChangeId: string,
    userId: string,
    revertReason?: string
  ): Promise<void> {
    console.log('Service: Starting revertReferralChange', { referralId, targetChangeId, userId });
    
    const history = await this.getReferralChangeHistory(referralId);
    
    const targetChangeIndex = history.findIndex(change => change.id === targetChangeId);
    if (targetChangeIndex === -1) {
      throw new Error('Target change not found');
    }

    const db = getDatabase();
    const currentGrading = await db.grading.getGradingLogById(referralId);
    const currentParsed = JSON.parse(currentGrading.output || '{}');

    console.log('Current state before revert:', currentParsed);

    const revertChanges: Array<{
      field_name: 'eligibility_grade' | 'priority_grade' | 'reasoning' | 'description';
      old_value: string | null;
      new_value: string | null;
    }> = [];

    const fieldsToRevert: Array<'eligibility_grade' | 'priority_grade' | 'reasoning' | 'description'> = 
      ['eligibility_grade', 'priority_grade', 'reasoning', 'description'];
    
    // Get all changes that occurred AFTER the target change (more recent changes)
    const changesAfterTarget = history.slice(0, targetChangeIndex);
    
    for (const fieldName of fieldsToRevert) {
      const currentValue = currentParsed[fieldName];
      let revertValue: string | null = null;
      
      // First, check if the target change itself modified this field
      const targetFieldChange = history[targetChangeIndex];
      if (targetFieldChange.field_name === fieldName) {
        // Revert to the old_value of the target change (what it was before that change)
        revertValue = targetFieldChange.old_value;
        console.log(`Field ${fieldName}: reverting target change from ${targetFieldChange.new_value} back to ${targetFieldChange.old_value}`);
      } else {
        // Look for the state of this field at the time of the target change
        // We need to find what the value was just before the target change
        let valueAtTargetTime = currentValue;
        
        // Go through changes after target in reverse chronological order
        for (const change of changesAfterTarget) {
          if (change.field_name === fieldName) {
            // This change happened after target, so we need to undo it
            valueAtTargetTime = change.old_value;
            console.log(`Field ${fieldName}: undoing change from ${change.old_value} to ${change.new_value}, setting to ${change.old_value}`);
            break;
          }
        }
        
        revertValue = valueAtTargetTime;
      }
      
      console.log(`Field ${fieldName}: current=${currentValue}, revert_to=${revertValue}`);
      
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

  static async revertToOriginal(
    referralId: number,
    userId: string,
    revertReason: string
  ): Promise<void> {
    const db = getDatabase();
    const currentGrading = await db.grading.getGradingLogById(referralId);
    const currentParsed = JSON.parse(currentGrading.output || '{}');

    // Always fetch original values from change history to get true original AI values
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

    const revertChanges: Array<{
      field_name: 'eligibility_grade' | 'priority_grade' | 'reasoning' | 'description';
      old_value: string | null;
      new_value: string | null;
    }> = [];

    const fieldsToCheck: Array<'eligibility_grade' | 'priority_grade' | 'reasoning' | 'description'> = ['eligibility_grade', 'priority_grade', 'reasoning', 'description'];
    
    for (const fieldName of fieldsToCheck) {
      const currentValue = currentParsed[fieldName];
      const originalValue = originalValues?.[fieldName as keyof typeof originalValues] || null;
      
      if (currentValue !== originalValue) {
        revertChanges.push({
          field_name: fieldName,
          old_value: currentValue,
          new_value: originalValue
        });
      }
    }

    if (revertChanges.length === 0) {
      return;
    }

    const updatedResult = { ...currentParsed };
    revertChanges.forEach(change => {
      if (change.new_value === null) {
        delete updatedResult[change.field_name];
      } else {
        updatedResult[change.field_name] = change.new_value;
      }
    });

    await db.grading.updateGradingLog(referralId, {
      output: JSON.stringify(updatedResult)
    });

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