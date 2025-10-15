import { getDatabase } from '../database';
import type { UserWhitelist } from '../types';

export interface AuthorizationResult {
  isAuthorized: boolean;
  user?: UserWhitelist;
  reason?: string;
}

export class AuthorizationService {
  private static instance: AuthorizationService | null = null;

  static getInstance(): AuthorizationService {
    if (!AuthorizationService.instance) {
      AuthorizationService.instance = new AuthorizationService();
    }
    return AuthorizationService.instance;
  }

  private constructor() {}

  async checkEmailAuthorization(email: string): Promise<AuthorizationResult> {
    try {
      const db = getDatabase();
      const user = await db.whitelist.getUserWhitelist(email);

      if (!user) {
        return {
          isAuthorized: false,
          reason: 'Email is not authorized to use the admin portal'
        };
      }

      if (!user.is_active) {
        return {
          isAuthorized: false,
          user,
          reason: 'User account is inactive'
        };
      }

      if (user.status?.toLowerCase() !== 'active') {
        return {
          isAuthorized: false,
          user,
          reason: `User status is ${user.status}`
        };
      }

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

  async getUserRole(email: string): Promise<string | null> {
    try {
      const db = getDatabase();
      return await db.whitelist.getUserRole(email);
    } catch (error) {
      console.error('Error getting user role:', error);
      return null;
    }
  }

  async userHasRole(email: string, role: string): Promise<boolean> {
    const userRole = await this.getUserRole(email);
    return userRole === role;
  }

  async isAdmin(email: string): Promise<boolean> {
    return await this.userHasRole(email, 'admin');
  }

  async isClinician(email: string): Promise<boolean> {
    return await this.userHasRole(email, 'clinician');
  }

  async getAllWhitelistedUsers(requestingUserEmail: string): Promise<UserWhitelist[]> {
    const isAdmin = await this.isAdmin(requestingUserEmail);
    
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

  async validateOtpSigninAttempt(email: string): Promise<AuthorizationResult> {
    return await this.checkEmailAuthorization(email);
  }
}

export const authorizationService = AuthorizationService.getInstance();