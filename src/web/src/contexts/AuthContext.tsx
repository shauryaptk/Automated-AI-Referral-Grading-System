import React, { createContext, useEffect, useState } from 'react'
import { getDatabase, type AuthUser, type AuthSession } from '../database'
import { authorizationService } from '../services/authorizationService'

interface AuthContextType {
  user: AuthUser | null
  session: AuthSession | null
  loading: boolean
  userRole: string | null
  isAdmin: boolean
  isClinician: boolean
  signOut: () => Promise<void>
}

const AuthContext = createContext<AuthContextType | undefined>(undefined)

export { AuthContext }

interface AuthProviderProps {
  children: React.ReactNode
}

/**
 * Authentication provider that manages user session, role, and authorization.
 * Checks email whitelist and sets user role on sign-in.
 */
export const AuthProvider: React.FC<AuthProviderProps> = ({ children }) => {
  const [user, setUser] = useState<AuthUser | null>(null)
  const [session, setSession] = useState<AuthSession | null>(null)
  const [loading, setLoading] = useState(true)
  const [userRole, setUserRole] = useState<string | null>(null)
  const [isAdmin, setIsAdmin] = useState(false)
  const [isClinician, setIsClinician] = useState(false)

  // Check if user email is authorized and set role
  const checkUserAuthorization = async (user: AuthUser | null) => {
    if (!user?.email) {
      setUserRole(null)
      setIsAdmin(false)
      setIsClinician(false)
      return true
    }

    try {
      const authResult = await authorizationService.checkEmailAuthorization(user.email)
      
      // Sign out if user is not authorized
      if (!authResult.isAuthorized) {
        console.warn('User not authorized:', authResult.reason)
        const db = getDatabase()
        await db.auth.signOut()
        setUser(null)
        setSession(null)
        setUserRole(null)
        setIsAdmin(false)
        setIsClinician(false)
        return false
      }

      // Set user role and role flags
      const role = authResult.user?.role || null
      setUserRole(role)
      setIsAdmin(role === 'admin')
      setIsClinician(role === 'clinician')
      return true
    } catch (error) {
      console.error('Error checking user authorization:', error)
      setUserRole(null)
      setIsAdmin(false)
      setIsClinician(false)
      return false
    }
  }

  useEffect(() => {
    const db = getDatabase()
    
    // Get initial session on mount and check authorization
    const getInitialSession = async () => {
      try {
        const { data: { session } } = await db.auth.getSession()
        const user = session?.user ?? null
        
        const isAuthorized = await checkUserAuthorization(user)
        
        if (isAuthorized) {
          setSession(session)
          setUser(user)
        } else {
          setSession(null)
          setUser(null)
        }
        
        setLoading(false)
      } catch (error) {
        console.error('Failed to get initial session:', error)
        setLoading(false)
      }
    }

    getInitialSession()
    
    // Listen for auth state changes (sign in, sign out, token refresh)
    const { data: { subscription } } = db.auth.onAuthStateChange(
      async (_event, session) => {
        const user = session?.user ?? null
        
        const isAuthorized = await checkUserAuthorization(user)
        
        if (isAuthorized) {
          setSession(session)
          setUser(user)
        } else {
          setSession(null)
          setUser(null)
        }
        
        setLoading(false)
      }
    )

    // Cleanup subscription on unmount
    return () => subscription.unsubscribe()
  }, [])

  // Sign out and clear role state
  const signOut = async () => {
    const db = getDatabase()
    await db.auth.signOut()
    setUserRole(null)
    setIsAdmin(false)
    setIsClinician(false)
  }

  const value: AuthContextType = {
    user,
    session,
    loading,
    userRole,
    isAdmin,
    isClinician,
    signOut,
  }

  return (
    <AuthContext.Provider value={value}>
      {children}
    </AuthContext.Provider>
  )
}