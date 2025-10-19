import type { ReferralChangeHistory } from '../types/dashboard.types';
import type { Request, GradingLog, UserWhitelist } from '../types';

// User object from authentication provider
export interface AuthUser {
  id: string;
  email?: string;
  [key: string]: any;
}

// Session object containing user and tokens
export interface AuthSession {
  user: AuthUser;
  access_token: string;
  refresh_token?: string;
  expires_at?: number;
  [key: string]: any;
}

// Current authentication state
export interface AuthState {
  user: AuthUser | null;
  session: AuthSession | null;
}

// Callback for auth state changes (sign in, sign out, token refresh)
export interface AuthStateChangeCallback {
  (event: string, session: AuthSession | null): void;
}

// Subscription object for auth state listener
export interface AuthSubscription {
  unsubscribe(): void;
}

// Provider interface for authentication operations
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

// Provider interface for request operations
export interface IRequestsProvider {
  fetchRequests(): Promise<Request[]>;
  getTotalRequestsCount(): Promise<number>;
}

// Provider interface for microservice log operations
export interface IMicroservicesProvider {
  fetchMicroserviceData(): Promise<any[]>;
}

// Provider interface for grading log operations
export interface IGradingProvider {
  fetchGradingLogs(): Promise<GradingLog[]>;
  updateGradingLog(id: number, updatedData: Record<string, unknown>): Promise<void>;
  getGradingLogById(id: number): Promise<GradingLog>;
}

// Provider interface for referral change history operations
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

// Provider interface for user whitelist operations
export interface IUserWhitelistProvider {
  getUserWhitelist(email: string): Promise<UserWhitelist | null>;
  isEmailAuthorized(email: string): Promise<boolean>;
  getUserRole(email: string): Promise<string | null>;
  getAllWhitelistedUsers(): Promise<UserWhitelist[]>;
}

// Main database interface combining all providers
export interface IDatabase {
  auth: IAuthProvider;
  requests: IRequestsProvider;
  microservices: IMicroservicesProvider;
  grading: IGradingProvider;
  referralChanges: IReferralChangesProvider;
  whitelist: IUserWhitelistProvider;
}

// Database configuration for factory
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

// Base error class for database operations
export class DatabaseError extends Error {
  public cause?: Error;
  
  constructor(message: string, cause?: Error) {
    super(message);
    this.name = 'DatabaseError';
    this.cause = cause;
  }
}

// Error for authentication failures
export class AuthenticationError extends DatabaseError {
  constructor(message: string, cause?: Error) {
    super(message, cause);
    this.name = 'AuthenticationError';
  }
}

// Error for not found resources
export class NotFoundError extends DatabaseError {
  constructor(message: string, cause?: Error) {
    super(message, cause);
    this.name = 'NotFoundError';
  }
}
