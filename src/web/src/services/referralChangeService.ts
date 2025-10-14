import { getDatabase } from '../database';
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
    if (oldPriority !== newData.priority_grade) {
      changes.push({
        field_name: 'priority_grade',
        old_value: oldPriority,
        new_value: newData.priority_grade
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
      console.log('No changes detected');
      return;
    }

    try {
      const db = getDatabase();
      const updatedResult = {
        eligibility_grade: newData.eligibility_grade,
        priority_grade: newData.priority_grade,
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

    } catch (error) {
      console.error('Error saving referral changes:', error);
      throw error;
    }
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
    try {
      const history = await this.getReferralChangeHistory(referralId);
      
      const targetChangeIndex = history.findIndex(change => change.id === targetChangeId);
      if (targetChangeIndex === -1) {
        throw new Error('Target change not found');
      }

      const db = getDatabase();
      const currentGrading = await db.grading.getGradingLogById(referralId);

      const currentParsed = JSON.parse(currentGrading.output || '{}');

      const revertChanges: Array<{
        field_name: 'eligibility_grade' | 'priority_grade' | 'reasoning' | 'description';
        old_value: string | null;
        new_value: string | null;
      }> = [];

      const fieldsToRevert: Array<'eligibility_grade' | 'priority_grade' | 'reasoning' | 'description'> = ['eligibility_grade', 'priority_grade', 'reasoning', 'description'];
      
      for (const fieldName of fieldsToRevert) {
        const fieldHistory = history
          .slice(targetChangeIndex)
          .filter(change => change.field_name === fieldName);

        if (fieldHistory.length > 0) {
          const targetChange = fieldHistory[fieldHistory.length - 1];
          const currentValue = currentParsed[fieldName];
          const revertValue = targetChange.old_value;

          if (currentValue !== revertValue) {
            revertChanges.push({
              field_name: fieldName,
              old_value: currentValue,
              new_value: revertValue
            });
          }
        }
      }

      if (revertChanges.length === 0) {
        console.log('No changes to revert');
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
        change_type: 'edit' as const,
        field_name: change.field_name,
        old_value: change.old_value,
        new_value: change.new_value,
        change_reason: revertReason || `Reverted to change ${targetChangeId}`
      }));

      await db.referralChanges.insertChanges(revertRecords);

    } catch (error) {
      console.error('Error reverting referral changes:', error);
      throw error;
    }
  }

  static async revertToOriginal(
    referralId: number,
    userId: string,
    revertReason: string,
    originalData?: {
      eligibility_grade?: string;
      priority_grade?: string;
      reasoning?: string;
      description?: string;
    }
  ): Promise<void> {
    try {
      const db = getDatabase();
      const currentGrading = await db.grading.getGradingLogById(referralId);

      const currentParsed = JSON.parse(currentGrading.output || '{}');

      let originalValues = originalData;
      if (!originalValues) {
        const allChanges = await db.referralChanges.getReferralChangeHistory(referralId);
        const oldestChanges = allChanges.slice().reverse().slice(0, 10);
        originalValues = {};
        const fieldsToRevert: Array<'eligibility_grade' | 'priority_grade' | 'reasoning' | 'description'> = ['eligibility_grade', 'priority_grade', 'reasoning', 'description'];
        
        for (const fieldName of fieldsToRevert) {
          const firstChange = oldestChanges?.find(change => change.field_name === fieldName);
          if (firstChange && firstChange.old_value !== null) {
            originalValues[fieldName as keyof typeof originalValues] = firstChange.old_value;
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
        console.log('No changes to revert - already at original state');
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
        change_type: 'edit' as const,
        field_name: change.field_name,
        old_value: change.old_value,
        new_value: change.new_value,
        change_reason: revertReason
      }));

      await db.referralChanges.insertChanges(revertRecords);

    } catch (error) {
      console.error('Error reverting to original:', error);
      throw error;
    }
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