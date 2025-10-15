import type { ReferralChangeHistory } from '../types/dashboard.types';
import type { Request, GradingLog, UserWhitelist } from '../types';
export interface AuthUser {
  id: string;
  email?: string;
  [key: string]: any;
}

export interface AuthSession {
  user: AuthUser;
  access_token: string;
  refresh_token?: string;
  expires_at?: number;
  [key: string]: any;
}

export interface AuthState {
  user: AuthUser | null;
  session: AuthSession | null;
}

export interface AuthStateChangeCallback {
  (event: string, session: AuthSession | null): void;
}

export interface AuthSubscription {
  unsubscribe(): void;
}

export interface IAuthProvider {
  getSession(): Promise<{ data: { session: AuthSession | null } }>;
  onAuthStateChange(callback: AuthStateChangeCallback): { data: { subscription: AuthSubscription } };
  signOut(): Promise<void>;
  signInWithOtp(options: { 
    email: string; 
    options?: { 
      emailRedirectTo?: string; 
      [key: string]: any; 
    }; 
  }): Promise<void>;
}

export interface IRequestsProvider {
  fetchRequests(): Promise<Request[]>;
  getTotalRequestsCount(): Promise<number>;
}

export interface IMicroservicesProvider {
  fetchMicroserviceData(): Promise<any[]>;
}

export interface IGradingProvider {
  fetchGradingLogs(): Promise<GradingLog[]>;
  updateGradingLog(id: number, updatedData: Record<string, unknown>): Promise<void>;
  getGradingLogById(id: number): Promise<GradingLog>;
}

export interface IReferralChangesProvider {
  insertChanges(changes: Array<{
    referral_id: number;
    changed_by: string;
    change_type: 'edit' | 'revert';
    field_name: 'eligibility_grade' | 'priority_grade' | 'reasoning' | 'description';
    old_value: string | null;
    new_value: string | null;
    change_reason?: string;
  }>): Promise<void>;
  getReferralChangeHistory(referralId: number): Promise<ReferralChangeHistory[]>;
}

export interface IUserWhitelistProvider {
  getUserWhitelist(email: string): Promise<UserWhitelist | null>;
  isEmailAuthorized(email: string): Promise<boolean>;
  getUserRole(email: string): Promise<string | null>;
  getAllWhitelistedUsers(): Promise<UserWhitelist[]>;
}

export interface IDatabase {
  auth: IAuthProvider;
  requests: IRequestsProvider;
  microservices: IMicroservicesProvider;
  grading: IGradingProvider;
  referralChanges: IReferralChangesProvider;
  whitelist: IUserWhitelistProvider;
}

export interface DatabaseConfig {
  type: 'supabase' | 'mock' | 'custom';
  supabase?: {
    url: string;
    anonKey: string;
  };
  custom?: {
    [key: string]: any;
  };
}
export class DatabaseError extends Error {
  public cause?: Error;
  
  constructor(message: string, cause?: Error) {
    super(message);
    this.name = 'DatabaseError';
    this.cause = cause;
  }
}

export class AuthenticationError extends DatabaseError {
  constructor(message: string, cause?: Error) {
    super(message, cause);
    this.name = 'AuthenticationError';
  }
}

export class NotFoundError extends DatabaseError {
  constructor(message: string, cause?: Error) {
    super(message, cause);
    this.name = 'NotFoundError';
  }
}
