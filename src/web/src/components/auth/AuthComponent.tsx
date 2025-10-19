import React, { useState } from 'react'
import { Mail, AlertCircle, Loader2, Send } from 'lucide-react'
import { getDatabase } from '../../database'
import { authorizationService } from '../../services/authorizationService'
import healthnzLogo from '../../assets/healthnz_logo.png'

/**
 * Authentication component that handles magic link login for clinicians and admins.
 * Validates user authorization before sending OTP email.
 */
const AuthComponent = () => {
  // Form state management
  const [email, setEmail] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [emailSent, setEmailSent] = useState(false)

  /**
   * Handle magic link authentication submission
   */
  const handleMagicLinkAuth = async (e: React.FormEvent) => {
    e.preventDefault()
    setLoading(true)
    setError(null)

    try {
      // Validate user is authorized (clinician or admin) before sending OTP
      const authResult = await authorizationService.validateOtpSigninAttempt(email);
      
      if (!authResult.isAuthorized) {
        setError(authResult.reason || 'Email not authorized for access');
        return;
      }

      // Get Supabase database instance
      const db = getDatabase();
      
      // Send magic link via email with redirect to dashboard
      await db.auth.signInWithOtp({
        email,
        options: {
          emailRedirectTo: `${window.location.origin}/dashboard`,
        },
      })
      
      // Show success screen
      setEmailSent(true)
    } catch (error) {
      setError(error instanceof Error ? error.message : 'An unexpected error occurred')
    } finally {
      setLoading(false)
    }
  }

  /**
   * Resend magic link to the same email address
   */
  const handleResendLink = async () => {
    if (!email) {
      setError('Please enter your email address')
      return
    }

    setLoading(true)
    setError(null)

    try {
      // Revalidate authorization before resending
      const authResult = await authorizationService.validateOtpSigninAttempt(email);
      
      if (!authResult.isAuthorized) {
        setError(authResult.reason || 'Email not authorized for access');
        return;
      }

      const db = getDatabase();
      
      // Resend OTP magic link
      await db.auth.signInWithOtp({
        email,
        options: {
          emailRedirectTo: `${window.location.origin}/dashboard`,
        },
      })
      
    } catch (error) {
      setError(error instanceof Error ? error.message : 'An unexpected error occurred')
    } finally {
      setLoading(false)
    }
  }

  // Show success screen after email is sent
  if (emailSent) {
    return (
      <div className="min-h-screen bg-[#122a4b] flex flex-col justify-center py-12 px-6">
        <div className="w-full max-w-md mx-auto">
          {/* Logo */}
          <div className="text-center mb-8">
            <div className="mx-auto w-100 h-20">
              <img
              src={healthnzLogo}
              alt="Health New Zealand Logo"
              className="w-full h-full object-contain"
              />
            </div>
          </div>

          {/* Success Content - Confirm email sent and provide instructions */}
          <div className="text-center mb-8">
            <p className="text-white/90 text-lg mb-2">
              Link sent to
            </p>
            <p className="text-white font-semibold text-xl mb-6">
              {email}
            </p>
            <p className="text-white/70 text-sm">
              Check your email and click the link to sign in
            </p>
          </div>

          {/* Error */}
          {error && (
            <div className="mb-6 p-4 bg-red-500/20 border border-red-500/30 rounded-lg flex items-center space-x-3">
              <AlertCircle className="h-5 w-5 text-red-300 flex-shrink-0" />
              <p className="text-red-100">{error}</p>
            </div>
          )}

          {/* Actions */}
          <div className="space-y-3">
            {/* Resend magic link button */}
            <button
              onClick={handleResendLink}
              disabled={loading}
              className="w-full flex justify-center items-center space-x-2 py-3 px-6 bg-white/10 border border-white/20 rounded-lg text-white text-sm font-medium hover:bg-white/15 focus:outline-none focus:ring-2 focus:ring-white/30 disabled:opacity-50 disabled:cursor-not-allowed transition-all duration-200"
            >
              {loading ? (
                <Loader2 className="h-5 w-5 animate-spin" />
              ) : (
                <>
                  <Send className="h-4 w-4" />
                  <span>Resend Link</span>
                </>
              )}
            </button>

            {/* Reset form to try different email */}
            <button
              onClick={() => {
                setEmailSent(false);
                setError(null);
                setEmail("");
              }}
              className="w-full text-white/60 hover:text-white/90 transition-colors text-center py-2 text-sm"
            >
              Use a different email
            </button>
          </div>
        </div>
      </div>
    );
  }

  // Main login form screen
  return (
    <div className="min-h-screen bg-[#122a4b] flex flex-col justify-center py-12 px-6">
      <div className="w-full max-w-md mx-auto">
        {/* Logo and Header */}
        <div className="text-center mb-8">
          <div className="mx-auto w-100 h-20">
            <img
              src={healthnzLogo}
              alt="Health New Zealand Logo"
              className="w-full h-full object-contain"
            />
          </div>
        </div>

        {/* Login Form */}
        <form onSubmit={handleMagicLinkAuth} className="space-y-6">
          {/* Email Field with inline submit button */}
          <div>
            <div className="relative">
              {/* Email icon */}
              <div className="absolute inset-y-0 left-0 pl-4 flex items-center pointer-events-none">
                <Mail className="h-5 w-5 text-white/50" />
              </div>
              {/* Email input with custom styling for autofill */}
              <input
                id="email"
                name="email"
                type="email"
                autoComplete="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="block w-full pl-12 pr-16 py-4 bg-white/10 border border-white/20 rounded-lg placeholder-white/50 text-white focus:outline-none focus:ring-2 focus:ring-white/30 focus:border-white/40 transition-all duration-200"
                placeholder="Enter your email address"
                style={{
                  WebkitTextFillColor: 'white',
                  WebkitBoxShadow: '0 0 0 1000px rgba(255, 255, 255, 0.1) inset',
                  WebkitBackgroundClip: 'text',
                } as React.CSSProperties}
              />
              {/* Inline submit button */}
              <div className="absolute inset-y-0 right-0 pr-3 flex items-center">
                <button
                  type="submit"
                  disabled={loading}
                  className="text-white/70 hover:text-white disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
                >
                  {loading ? (
                    <Loader2 className="h-5 w-5 animate-spin" />
                  ) : (
                    <Send className="h-5 w-5" />
                  )}
                </button>
              </div>
            </div>
            
            {/* Error Message */}
            {error && (
              <div className="mt-3 p-4 bg-red-500/20 border border-red-500/30 rounded-lg flex items-center space-x-3">
                <AlertCircle className="h-5 w-5 text-red-300 flex-shrink-0" />
                <p className="text-red-100">{error}</p>
              </div>
            )}
          </div>
        </form>

        {/* Info Section - Authorization requirement notice */}
        <div className="mt-8 p-4 bg-white/5 border border-white/10 rounded-lg">
          <p className="text-white/70 text-center text-sm">
            Please ensure your email is registered as a clinician or admin email
          </p>
        </div>
      </div>
    </div>
  );
}

export default AuthComponent