import { getDatabase } from '../database';
import type { UserWhitelist } from '../types';

export interface AuthorizationResult {
  isAuthorized: boolean;
  user?: UserWhitelist;
  reason?: string;
}

/**
 * Service for handling user authorization and role-based access control.
 * Singleton pattern ensures consistent authorization checks across the application.
 */
export class AuthorizationService {
  private static instance: AuthorizationService | null = null;

  // Get or create the singleton instance
  static getInstance(): AuthorizationService {
    if (!AuthorizationService.instance) {
      AuthorizationService.instance = new AuthorizationService();
    }
    return AuthorizationService.instance;
  }

  private constructor() {}

  /**
   * Check if an email is authorized to access the admin portal.
   * Validates user existence, active status, and account status.
   */
  async checkEmailAuthorization(email: string): Promise<AuthorizationResult> {
    try {
      const db = getDatabase();
      const user = await db.whitelist.getUserWhitelist(email);

      // User must exist in whitelist
      if (!user) {
        return {
          isAuthorized: false,
          reason: 'Email is not authorized to use the admin portal'
        };
      }

      // User account must be active
      if (!user.is_active) {
        return {
          isAuthorized: false,
          user,
          reason: 'User account is inactive'
        };
      }

      // User status must be "active"
      if (user.status?.toLowerCase() !== 'active') {
        return {
          isAuthorized: false,
          user,
          reason: `User status is ${user.status}`
        };
      }

      // All checks passed
      return {
        isAuthorized: true,
        user
      };
    } catch (error) {
      console.error('Error checking email authorization:', error);
      return {
        isAuthorized: false,
        reason: 'This email is not authorized to access the admin portal'
      };
    }
  }

  /**
   * Get the role assigned to a user by email.
   */
  async getUserRole(email: string): Promise<string | null> {
    try {
      const db = getDatabase();
      return await db.whitelist.getUserRole(email);
    } catch (error) {
      console.error('Error getting user role:', error);
      return null;
    }
  }

  /**
   * Check if a user has a specific role.
   */
  async userHasRole(email: string, role: string): Promise<boolean> {
    const userRole = await this.getUserRole(email);
    return userRole === role;
  }

  /**
   * Check if a user has admin role.
   */
  async isAdmin(email: string): Promise<boolean> {
    return await this.userHasRole(email, 'admin');
  }

  /**
   * Check if a user has clinician role.
   */
  async isClinician(email: string): Promise<boolean> {
    return await this.userHasRole(email, 'clinician');
  }

  /**
   * Get all whitelisted users (admin-only operation).
   */
  async getAllWhitelistedUsers(requestingUserEmail: string): Promise<UserWhitelist[]> {
    const isAdmin = await this.isAdmin(requestingUserEmail);
    
    // Only admins can retrieve all users
    if (!isAdmin) {
      throw new Error('Access denied: Admin role required');
    }

    try {
      const db = getDatabase();
      return await db.whitelist.getAllWhitelistedUsers();
    } catch (error) {
      console.error('Error getting all whitelisted users:', error);
      throw new Error('Failed to retrieve whitelisted users');
    }
  }

  /**
   * Validate OTP sign-in attempt by checking email authorization.
   */
  async validateOtpSigninAttempt(email: string): Promise<AuthorizationResult> {
    return await this.checkEmailAuthorization(email);
  }
}

// Export singleton instance for application-wide use
export const authorizationService = AuthorizationService.getInstance();