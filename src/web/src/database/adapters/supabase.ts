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
    
    return {
      data: {
        session: data.session ? this.transformSession(data.session) : null
      }
    };
  }

  onAuthStateChange(callback: AuthStateChangeCallback) {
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

  private transformSession(session: any): AuthSession {
    return {
      user: this.transformUser(session.user),
      access_token: session.access_token,
      refresh_token: session.refresh_token,
      expires_at: session.expires_at,
    };
  }

  private transformUser(user: any): AuthUser {
    return {
      id: user.id,
      email: user.email,
      ...user
    };
  }
}

class SupabaseRequestsProvider implements IRequestsProvider {
  private client: SupabaseClient;
  
  constructor(client: SupabaseClient) {
    this.client = client;
  }

  async fetchRequests(): Promise<Request[]> {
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
    const { count, error } = await this.client
      .from('requests')
      .select('*', { count: 'exact', head: true });

    if (error) {
      throw new DatabaseError(`Failed to get requests count: ${error.message}`, error);
    }

    return count || 0;
  }
}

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

class SupabaseGradingProvider implements IGradingProvider {
  private client: SupabaseClient;
  
  constructor(client: SupabaseClient) {
    this.client = client;
  }

  async fetchGradingLogs(): Promise<GradingLog[]> {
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
      if (error.code === 'PGRST116') {
        throw new NotFoundError(`Grading log with id ${id} not found`, error);
      }
      throw new DatabaseError(`Failed to fetch grading log: ${error.message}`, error);
    }

    return data;
  }
}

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
    const { error } = await this.client
      .from('referral_changes')
      .insert(changes);

    if (error) {
      throw new DatabaseError(`Failed to insert changes: ${error.message}`, error);
    }
  }

  async getReferralChangeHistory(referralId: number): Promise<ReferralChangeHistory[]> {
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
      if (error.code === 'PGRST116') {
        return null;
      }
      throw new DatabaseError(`Failed to fetch user whitelist: ${error.message}`, error);
    }

    return data;
  }

  async isEmailAuthorized(email: string): Promise<boolean> {
    const user = await this.getUserWhitelist(email);
    return user !== null && user.is_active && user.status?.toLowerCase() === 'active';
  }

  async getUserRole(email: string): Promise<string | null> {
    const user = await this.getUserWhitelist(email);
    return user?.role || null;
  }

  async getAllWhitelistedUsers(): Promise<UserWhitelist[]> {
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

export class SupabaseDatabase implements IDatabase {
  private client: SupabaseClient;
  
  public auth: IAuthProvider;
  public requests: IRequestsProvider;
  public microservices: IMicroservicesProvider;
  public grading: IGradingProvider;
  public referralChanges: IReferralChangesProvider;
  public whitelist: IUserWhitelistProvider;

  constructor(url: string, anonKey: string) {
    this.client = createClient(url, anonKey);
    
    this.auth = new SupabaseAuthProvider(this.client);
    this.requests = new SupabaseRequestsProvider(this.client);
    this.microservices = new SupabaseMicroservicesProvider(this.client);
    this.grading = new SupabaseGradingProvider(this.client);
    this.referralChanges = new SupabaseReferralChangesProvider(this.client);
    this.whitelist = new SupabaseUserWhitelistProvider(this.client);
  }

  getRawClient(): SupabaseClient {
    return this.client;
  }
}