import type { IDatabase, DatabaseConfig } from './interfaces';
import { SupabaseDatabase } from './adapters/supabase';
import { MockDatabase } from './adapters/mock';

/**
 * Factory for creating and managing database instances.
 * Supports Supabase and Mock database adapters.
 */
export class DatabaseFactory {
  private static instance: IDatabase | null = null;

  // Get singleton database instance
  static getDatabase(): IDatabase {
    if (this.instance) {
      return this.instance;
    }

    const config = this.getConfigFromEnvironment();
    this.instance = this.createDatabase(config);
    
    return this.instance;
  }

  // Create database instance based on config type
  static createDatabase(config: DatabaseConfig): IDatabase {
    switch (config.type) {
      case 'supabase':
        if (!config.supabase?.url || !config.supabase?.anonKey) {
          console.warn('Supabase configuration incomplete, falling back to mock database');
          return new MockDatabase();
        }
        try {
          return new SupabaseDatabase(config.supabase.url, config.supabase.anonKey);
        } catch (error) {
          console.error('Failed to initialize Supabase database, falling back to mock:', error);
          return new MockDatabase();
        }

      case 'mock':
        return new MockDatabase();

      case 'custom':
        throw new Error('Custom database providers not yet implemented');

      default:
        throw new Error(`Unknown database type: ${config.type}`);
    }
  }

  // Reset singleton instance (useful for testing)
  static reset() {
    this.instance = null;
  }

  // Manually set database instance (useful for testing)
  static setInstance(database: IDatabase) {
    this.instance = database;
  }

  // Read database configuration from environment variables
  private static getConfigFromEnvironment(): DatabaseConfig {
    const supabaseUrl = import.meta.env.VITE_SUPABASE_URL;
    const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY;
    const databaseType = import.meta.env.VITE_DATABASE_TYPE;

    console.log('Database Configuration:', {
      hasSupabaseUrl: !!supabaseUrl,
      hasSupabaseKey: !!supabaseAnonKey,
      explicitType: databaseType,
    });

    // Use mock database if explicitly configured
    if (databaseType === 'mock') {
      console.log('Using MOCK database (explicit)');
      return { type: 'mock' };
    }

    // Use Supabase if credentials are available
    if (supabaseUrl && supabaseAnonKey) {
      console.log('Using SUPABASE database (auto-detected)');
      return {
        type: 'supabase',
        supabase: {
          url: supabaseUrl,
          anonKey: supabaseAnonKey,
        },
      };
    }

    // Fall back to mock database
    console.warn('No valid database configuration found, using mock database');
    return { type: 'mock' };
  }
}

// Export singleton getter for convenience
export const getDatabase = () => DatabaseFactory.getDatabase();

// Reset and recreate database instance
export const refreshDatabase = () => {
  DatabaseFactory.reset();
  return DatabaseFactory.getDatabase();
};

/**
 * Fetch dashboard statistics from database.
 * Calculates active, completed, and failed requests from microservice logs.
 */
export const fetchDashboardStats = async () => {
  const db = getDatabase();
  
  const [totalRequests, microserviceData] = await Promise.all([
    db.requests.getTotalRequestsCount(),
    db.microservices.fetchMicroserviceData(),
  ]);

  // Count unique request IDs with ENTERING status
  const uniqueActiveRequests = new Set(
    (microserviceData || [])
      .filter((log) => log.status === '[ENTERING]')
      .map((log) => log.request_id)
  ).size;

  // Count unique request IDs with FAILED status
  const uniqueFailedRequests = new Set(
    (microserviceData || [])
      .filter((log) => log.status === '[FAILED]')
      .map((log) => log.request_id)
  ).size;

  // Count unique request IDs with LEAVING status
  const uniqueCompletedRequests = new Set(
    (microserviceData || [])
      .filter((log) => log.status === '[LEAVING]')
      .map((log) => log.request_id)
  ).size;

  return {
    totalRequests,
    activeRequests: uniqueActiveRequests,
    completedRequests: uniqueCompletedRequests,
    failedRequests: uniqueFailedRequests,
  };
};