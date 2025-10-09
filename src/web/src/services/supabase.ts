import { createClient } from '@supabase/supabase-js';

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL ?? '';
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY ?? '';

export const supabase = createClient(supabaseUrl, supabaseAnonKey);

export const fetchRequests = async () => {
  const { data, error } = await supabase
    .from('requests')
    .select('*');

  if (error) throw new Error(error.message);
  return data;
};

export const fetchGradingLogs = async () => {
  const { data, error } = await supabase
    .from('grading')
    .select('*');

  if (error) throw new Error(error.message);
  return data;
};

export const updateGradingLog = async (id: string, updatedData: Record<string, unknown>) => {
  const { error } = await supabase
    .from('grading')
    .update(updatedData)
    .eq('id', id);

  if (error) throw new Error(error.message);
};