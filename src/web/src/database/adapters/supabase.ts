import { createClient, SupabaseClient } from '@supabase/supabase-js';
import type { 
  IDatabase,
  IAuthProvider,
  IRequestsProvider,
  IMicroservicesProvider,
  IGradingProvider,
  IReferralChangesProvider,
  IUserWhitelistProvider,
  AuthUser,
  AuthSession,
  AuthStateChangeCallback
} from '../interfaces';
import { DatabaseError, NotFoundError } from '../interfaces';
import type { 
  ReferralChangeHistory 
} from '../../types/dashboard.types';
import type { Request, GradingLog, UserWhitelist } from '../../types';

/**
 * Supabase implementation of authentication provider.
 * Handles session management, auth state changes, and OTP sign-in.
 */
class SupabaseAuthProvider implements IAuthProvider {
  private client: SupabaseClient;
  
  constructor(client: SupabaseClient) {
    this.client = client;
  }

  async getSession() {
    const { data, error } = await this.client.auth.getSession();
    if (error) {
      throw new DatabaseError(`Failed to get session: ${error.message}`, error);
    }
    
    // Transform Supabase session to our interface format
    return {
      data: {
        session: data.session ? this.transformSession(data.session) : null
      }
    };
  }

  onAuthStateChange(callback: AuthStateChangeCallback) {
    // Listen for auth state changes and transform session before callback
    const { data } = this.client.auth.onAuthStateChange(
      (event, session) => {
        callback(event, session ? this.transformSession(session) : null);
      }
    );
    
    return { data };
  }

  async signOut() {
    const { error } = await this.client.auth.signOut();
    if (error) {
      throw new DatabaseError(`Failed to sign out: ${error.message}`, error);
    }
  }

  async signInWithOtp(options: { 
    email: string; 
    options?: { 
      emailRedirectTo?: string; 
      [key: string]: any; 
    }; 
  }) {
    const { error } = await this.client.auth.signInWithOtp(options);
    if (error) {
      throw new DatabaseError(`Failed to sign in with OTP: ${error.message}`, error);
    }
  }

  // Transform Supabase session to our AuthSession interface
  private transformSession(session: any): AuthSession {
    return {
      user: this.transformUser(session.user),
      access_token: session.access_token,
      refresh_token: session.refresh_token,
      expires_at: session.expires_at,
    };
  }

  // Transform Supabase user to our AuthUser interface
  private transformUser(user: any): AuthUser {
    return {
      id: user.id,
      email: user.email,
      ...user
    };
  }
}

/**
 * Supabase implementation of requests provider.
 * Fetches request data and counts from the requests table.
 */
class SupabaseRequestsProvider implements IRequestsProvider {
  private client: SupabaseClient;
  
  constructor(client: SupabaseClient) {
    this.client = client;
  }

  async fetchRequests(): Promise<Request[]> {
    // Fetch latest 100 requests ordered by creation date
    const { data, error } = await this.client
      .from('requests')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(100);

    if (error) {
      throw new DatabaseError(`Failed to fetch requests: ${error.message}`, error);
    }

    return data || [];
  }

  async getTotalRequestsCount(): Promise<number> {
    // Get total count without fetching data (head: true)
    const { count, error } = await this.client
      .from('requests')
      .select('*', { count: 'exact', head: true });

    if (error) {
      throw new DatabaseError(`Failed to get requests count: ${error.message}`, error);
    }

    return count || 0;
  }
}

/**
 * Supabase implementation of microservices provider.
 * Fetches microservice log data for pipeline tracking.
 */
class SupabaseMicroservicesProvider implements IMicroservicesProvider {
  private client: SupabaseClient;
  
  constructor(client: SupabaseClient) {
    this.client = client;
  }

  async fetchMicroserviceData(): Promise<any[]> {
    const { data, error } = await this.client
      .from('microservices')
      .select('*');

    if (error) {
      throw new DatabaseError(`Failed to fetch microservice data: ${error.message}`, error);
    }

    return data || [];
  }
}

/**
 * Supabase implementation of grading provider.
 * Handles CRUD operations for grading logs (referral decisions).
 */
class SupabaseGradingProvider implements IGradingProvider {
  private client: SupabaseClient;
  
  constructor(client: SupabaseClient) {
    this.client = client;
  }

  async fetchGradingLogs(): Promise<GradingLog[]> {
    // Fetch latest 100 grading logs ordered by creation date
    const { data, error } = await this.client
      .from('grading')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(100);

    if (error) {
      throw new DatabaseError(`Failed to fetch grading logs: ${error.message}`, error);
    }

    return data || [];
  }

  async updateGradingLog(id: number, updatedData: Record<string, unknown>): Promise<void> {
    const { error } = await this.client
      .from('grading')
      .update(updatedData)
      .eq('id', id);

    if (error) {
      throw new DatabaseError(`Failed to update grading log: ${error.message}`, error);
    }
  }

  async getGradingLogById(id: number): Promise<GradingLog> {
    const { data, error } = await this.client
      .from('grading')
      .select('*')
      .eq('id', id)
      .single();

    if (error) {
      // PGRST116 is Supabase's "no rows returned" error code
      if (error.code === 'PGRST116') {
        throw new NotFoundError(`Grading log with id ${id} not found`, error);
      }
      throw new DatabaseError(`Failed to fetch grading log: ${error.message}`, error);
    }

    return data;
  }
}

/**
 * Supabase implementation of referral changes provider.
 * Tracks edit history and change reasons for audit trail.
 */
class SupabaseReferralChangesProvider implements IReferralChangesProvider {
  private client: SupabaseClient;
  
  constructor(client: SupabaseClient) {
    this.client = client;
  }

  async insertChanges(changes: Array<{
    referral_id: number;
    changed_by: string;
    change_type: 'edit';
    field_name: 'eligibility_grade' | 'priority_grade' | 'reasoning' | 'description';
    old_value: string | null;
    new_value: string | null;
    change_reason?: string;
  }>): Promise<void> {
    // Insert change records for audit trail
    const { error } = await this.client
      .from('referral_changes')
      .insert(changes);

    if (error) {
      throw new DatabaseError(`Failed to insert changes: ${error.message}`, error);
    }
  }

  async getReferralChangeHistory(referralId: number): Promise<ReferralChangeHistory[]> {
    // Fetch change history ordered by most recent first
    const { data, error } = await this.client
      .from('referral_change_history')
      .select('*')
      .eq('referral_id', referralId)
      .order('created_at', { ascending: false });

    if (error) {
      throw new DatabaseError(`Failed to fetch change history: ${error.message}`, error);
    }

    return data || [];
  }
}

/**
 * Supabase implementation of user whitelist provider.
 * Manages email authorization and role assignment.
 */
class SupabaseUserWhitelistProvider implements IUserWhitelistProvider {
  private client: SupabaseClient;
  
  constructor(client: SupabaseClient) {
    this.client = client;
  }

  async getUserWhitelist(email: string): Promise<UserWhitelist | null> {
    const { data, error } = await this.client
      .from('email_whitelist_management')
      .select('*')
      .eq('email', email)
      .single();

    if (error) {
      // PGRST116 is Supabase's "no rows returned" error code - user not in whitelist
      if (error.code === 'PGRST116') {
        return null;
      }
      throw new DatabaseError(`Failed to fetch user whitelist: ${error.message}`, error);
    }

    return data;
  }

  async isEmailAuthorized(email: string): Promise<boolean> {
    // Check if user exists, is active, and has active status
    const user = await this.getUserWhitelist(email);
    return user !== null && user.is_active && user.status?.toLowerCase() === 'active';
  }

  async getUserRole(email: string): Promise<string | null> {
    const user = await this.getUserWhitelist(email);
    return user?.role || null;
  }

  async getAllWhitelistedUsers(): Promise<UserWhitelist[]> {
    // Fetch all whitelisted users ordered by creation date
    const { data, error } = await this.client
      .from('email_whitelist_management')
      .select('*')
      .order('created_at', { ascending: false });

    if (error) {
      throw new DatabaseError(`Failed to fetch all whitelisted users: ${error.message}`, error);
    }

    return data || [];
  }
}

/**
 * Main Supabase database adapter implementing IDatabase interface.
 * Initializes all provider instances with a single Supabase client.
 */
export class SupabaseDatabase implements IDatabase {
  private client: SupabaseClient;
  
  public auth: IAuthProvider;
  public requests: IRequestsProvider;
  public microservices: IMicroservicesProvider;
  public grading: IGradingProvider;
  public referralChanges: IReferralChangesProvider;
  public whitelist: IUserWhitelistProvider;

  constructor(url: string, anonKey: string) {
    // Create Supabase client with provided credentials
    this.client = createClient(url, anonKey);
    
    // Initialize all provider instances with the client
    this.auth = new SupabaseAuthProvider(this.client);
    this.requests = new SupabaseRequestsProvider(this.client);
    this.microservices = new SupabaseMicroservicesProvider(this.client);
    this.grading = new SupabaseGradingProvider(this.client);
    this.referralChanges = new SupabaseReferralChangesProvider(this.client);
    this.whitelist = new SupabaseUserWhitelistProvider(this.client);
  }

  // Expose raw Supabase client for advanced use cases
  getRawClient(): SupabaseClient {
    return this.client;
  }
}