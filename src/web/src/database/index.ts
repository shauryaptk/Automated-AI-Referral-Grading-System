export { DatabaseFactory, getDatabase, fetchDashboardStats } from './factory';

export type {
  IDatabase,
  IAuthProvider,
  IRequestsProvider,
  IMicroservicesProvider,
  IGradingProvider,
  IReferralChangesProvider,
  AuthUser,
  AuthSession,
  AuthState,
  AuthStateChangeCallback,
  AuthSubscription,
  DatabaseConfig,
} from './interfaces';

export {
  DatabaseError,
  AuthenticationError,
  NotFoundError,
} from './interfaces';

export { SupabaseDatabase } from './adapters/supabase';
export { MockDatabase } from './adapters/mock';
