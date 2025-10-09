import { supabase } from '../lib/supabase';
import type { 
  ReferralChange, 
  ReferralChangeHistory, 
  EditFormData,
  ProcessedGradingLog 
} from '../types/dashboard.types';

/**
 * Service for managing referral changes and history tracking
 */
export class ReferralChangeService {
  /**
   * Save a referral edit and track the changes
   */
  static async saveReferralEdit(
    referralId: number,
    currentData: ProcessedGradingLog,
    newData: EditFormData,
    userId: string,
    changeReason?: string
  ): Promise<void> {
    const changes: Array<{
      field_name: string;
      old_value: string | null;
      new_value: string | null;
    }> = [];

    // Compare eligibility
    const oldEligibility = currentData.parsed?.eligibility_grade || currentData.normalizedEligibility;
    if (oldEligibility !== newData.eligibility_grade) {
      changes.push({
        field_name: 'eligibility_grade',
        old_value: oldEligibility,
        new_value: newData.eligibility_grade
      });
    }

    // Compare priority
    const oldPriority = currentData.parsed?.priority_grade || currentData.normalizedPriority;
    if (oldPriority !== newData.priority_grade) {
      changes.push({
        field_name: 'priority_grade',
        old_value: oldPriority,
        new_value: newData.priority_grade
      });
    }

    // Compare reasoning
    const oldReasoning = currentData.parsed?.reasoning || '';
    if (oldReasoning !== newData.reasoning) {
      changes.push({
        field_name: 'reasoning',
        old_value: oldReasoning,
        new_value: newData.reasoning
      });
    }

    // Compare description if it exists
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
      // Note: Supabase doesn't support manual transactions in client-side code
      // We'll handle this as atomic operations

      // Update the grading record
      const updatedResult = {
        eligibility_grade: newData.eligibility_grade,
        priority_grade: newData.priority_grade,
        reasoning: newData.reasoning,
        ...(newData.description !== undefined && { description: newData.description }),
        // Preserve other existing fields
        ...(currentData.parsed?.total_score && { total_score: currentData.parsed.total_score }),
        ...(currentData.parsed?.criteria_analysis && { criteria_analysis: currentData.parsed.criteria_analysis }),
        ...(currentData.parsed?.missing_information && { missing_information: currentData.parsed.missing_information })
      };

      const { error: updateError } = await supabase
        .from('grading')
        .update({
          output: JSON.stringify(updatedResult)
        })
        .eq('id', referralId);

      if (updateError) {
        throw updateError;
      }

      // Insert change records
      const changeRecords = changes.map(change => ({
        referral_id: referralId,
        changed_by: userId,
        change_type: 'edit' as const,
        field_name: change.field_name,
        old_value: change.old_value,
        new_value: change.new_value,
        change_reason: changeReason
      }));

      const { error: changeError } = await supabase
        .from('referral_changes')
        .insert(changeRecords);

      if (changeError) {
        throw changeError;
      }

    } catch (error) {
      console.error('Error saving referral changes:', error);
      throw error;
    }
  }

  /**
   * Get change history for a specific referral
   */
  static async getReferralChangeHistory(referralId: number): Promise<ReferralChangeHistory[]> {
    const { data, error } = await supabase
      .from('referral_change_history')
      .select('*')
      .eq('referral_id', referralId)
      .order('created_at', { ascending: false });

    if (error) {
      throw new Error(`Failed to fetch change history: ${error.message}`);
    }

    return data || [];
  }

  /**
   * Revert a referral to a previous state
   */
  static async revertReferralChange(
    referralId: number,
    targetChangeId: string,
    userId: string,
    revertReason?: string
  ): Promise<void> {
    try {
      // Get the change history to find the target state
      const history = await this.getReferralChangeHistory(referralId);
      
      // Find the target change and all changes after it that need to be reverted
      const targetChangeIndex = history.findIndex(change => change.id === targetChangeId);
      if (targetChangeIndex === -1) {
        throw new Error('Target change not found');
      }

      // Get current referral data
      const { data: currentGrading, error: gradingError } = await supabase
        .from('grading')
        .select('*')
        .eq('id', referralId)
        .single();

      if (gradingError || !currentGrading) {
        throw new Error('Failed to fetch current grading data');
      }

      const currentParsed = JSON.parse(currentGrading.output);

      // Calculate what the values should be after revert
      const revertChanges: Array<{
        field_name: string;
        old_value: string | null;
        new_value: string | null;
      }> = [];

      // For each field, find what it should revert to
      const fieldsToRevert = ['eligibility_grade', 'priority_grade', 'reasoning', 'description'];
      
      for (const fieldName of fieldsToRevert) {
        // Find the most recent change for this field that is at or before our target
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

      // Update the grading record
      const updatedResult = { ...currentParsed };
      revertChanges.forEach(change => {
        if (change.new_value === null) {
          delete updatedResult[change.field_name];
        } else {
          updatedResult[change.field_name] = change.new_value;
        }
      });

      const { error: updateError } = await supabase
        .from('grading')
        .update({
          output: JSON.stringify(updatedResult)
        })
        .eq('id', referralId);

      if (updateError) {
        throw updateError;
      }

      // Insert revert change records
      const revertRecords = revertChanges.map(change => ({
        referral_id: referralId,
        changed_by: userId,
        change_type: 'revert' as const,
        field_name: change.field_name,
        old_value: change.old_value,
        new_value: change.new_value,
        change_reason: revertReason || `Reverted to change ${targetChangeId}`
      }));

      const { error: changeError } = await supabase
        .from('referral_changes')
        .insert(revertRecords);

      if (changeError) {
        throw changeError;
      }

    } catch (error) {
      console.error('Error reverting referral changes:', error);
      throw error;
    }
  }

  /**
   * Revert a referral to its original state
   */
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
      // Get current referral data
      const { data: currentGrading, error: gradingError } = await supabase
        .from('grading')
        .select('*')
        .eq('id', referralId)
        .single();

      if (gradingError || !currentGrading) {
        throw new Error('Failed to fetch current grading data');
      }

      const currentParsed = JSON.parse(currentGrading.output);

      // Get the original values from the first change records or provided originalData
      let originalValues = originalData;
      if (!originalValues) {
        // Find the oldest changes to determine original values
        const { data: oldestChanges, error: historyError } = await supabase
          .from('referral_changes')
          .select('*')
          .eq('referral_id', referralId)
          .order('created_at', { ascending: true })
          .limit(10);

        if (historyError) {
          throw new Error('Failed to fetch change history');
        }

        // Build original values from oldest changes
        originalValues = {};
        const fieldsToRevert = ['eligibility_grade', 'priority_grade', 'reasoning', 'description'];
        
        for (const fieldName of fieldsToRevert) {
          const firstChange = oldestChanges?.find(change => change.field_name === fieldName);
          if (firstChange && firstChange.old_value !== null) {
            originalValues[fieldName as keyof typeof originalValues] = firstChange.old_value;
          }
        }
      }

      // Calculate what needs to be reverted
      const revertChanges: Array<{
        field_name: string;
        old_value: string | null;
        new_value: string | null;
      }> = [];

      const fieldsToCheck = ['eligibility_grade', 'priority_grade', 'reasoning', 'description'];
      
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

      // Update the grading record
      const updatedResult = { ...currentParsed };
      revertChanges.forEach(change => {
        if (change.new_value === null) {
          delete updatedResult[change.field_name];
        } else {
          updatedResult[change.field_name] = change.new_value;
        }
      });

      const { error: updateError } = await supabase
        .from('grading')
        .update({
          output: JSON.stringify(updatedResult)
        })
        .eq('id', referralId);

      if (updateError) {
        throw updateError;
      }

      // Insert revert change records
      const revertRecords = revertChanges.map(change => ({
        referral_id: referralId,
        changed_by: userId,
        change_type: 'revert' as const,
        field_name: change.field_name,
        old_value: change.old_value,
        new_value: change.new_value,
        change_reason: revertReason
      }));

      const { error: changeError } = await supabase
        .from('referral_changes')
        .insert(revertRecords);

      if (changeError) {
        throw changeError;
      }

    } catch (error) {
      console.error('Error reverting to original:', error);
      throw error;
    }
  }

  /**
   * Get a summary of changes between two points in time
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
    let query = supabase
      .from('referral_changes')
      .select('field_name, changed_by')
      .eq('referral_id', referralId);

    if (fromDate) {
      query = query.gte('created_at', fromDate);
    }
    if (toDate) {
      query = query.lte('created_at', toDate);
    }

    const { data, error } = await query;

    if (error) {
      throw new Error(`Failed to fetch changes summary: ${error.message}`);
    }

    const changes = data || [];
    const changesByField: Record<string, number> = {};
    const changesByUser: Record<string, number> = {};

    changes.forEach(change => {
      changesByField[change.field_name] = (changesByField[change.field_name] || 0) + 1;
      changesByUser[change.changed_by] = (changesByUser[change.changed_by] || 0) + 1;
    });

    return {
      totalChanges: changes.length,
      changesByField,
      changesByUser
    };
  }
}