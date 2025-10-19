import React, { lazy, Suspense } from 'react'
import { AuthProvider } from './contexts/AuthContext'
import { useAuth } from './hooks/useAuth'
import AuthComponent from './components/auth/AuthComponent'
import ErrorBoundary from './components/error-handling/ErrorBoundary'
import './App.css'

// Lazy load Dashboard for code splitting and better initial load performance
const Dashboard = lazy(() => import('./pages/Dashboard'));

/**
 * Main application content component that handles authentication state.
 * Shows loading spinner, auth screen, or dashboard based on user state.
 */
const AppContent: React.FC = () => {
  const { user, loading } = useAuth()

  // Show loading spinner while checking authentication status
  if (loading) {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600"></div>
      </div>
    )
  }

  // Show authentication screen if user not logged in
  if (!user) {
    return <AuthComponent />
  }

  // Show dashboard with suspense fallback for lazy-loaded component
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-gray-50 flex items-center justify-center">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600"></div>
        </div>
      }
    >
      <Dashboard />
    </Suspense>
  )
}

/**
 * Root application component with error boundary and authentication provider.
 */
const App: React.FC = () => {
  return (
    // Catch and display errors gracefully
    <ErrorBoundary>
      {/* Provide authentication context to entire app */}
      <AuthProvider>
        <AppContent />
      </AuthProvider>
    </ErrorBoundary>
  )
}

export default App
