import React, { useState } from 'react'
import { Mail, AlertCircle, Loader2, Send, CheckCircle } from 'lucide-react'
import { supabase } from '../lib/supabase'

const AuthComponent = () => {
  const [email, setEmail] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [message, setMessage] = useState<string | null>(null)
  const [emailSent, setEmailSent] = useState(false)

  const handleMagicLinkAuth = async (e: React.FormEvent) => {
    e.preventDefault()
    setLoading(true)
    setError(null)
    setMessage(null)

    try {
      const { error } = await supabase.auth.signInWithOtp({
        email,
        options: {
          emailRedirectTo: `${window.location.origin}/dashboard`,
        },
      })
      
      if (error) throw error
      
      setEmailSent(true)
      setMessage(`Magic link sent to ${email}! Check your email and click the link to sign in.`)
    } catch (error) {
      setError(error instanceof Error ? error.message : 'An unexpected error occurred')
    } finally {
      setLoading(false)
    }
  }

  const handleResendLink = async () => {
    if (!email) {
      setError('Please enter your email address')
      return
    }

    setLoading(true)
    setError(null)

    try {
      const { error } = await supabase.auth.signInWithOtp({
        email,
        options: {
          emailRedirectTo: `${window.location.origin}/dashboard`,
        },
      })
      
      if (error) throw error
      
      setMessage('New magic link sent! Check your email.')
    } catch (error) {
      setError(error instanceof Error ? error.message : 'An unexpected error occurred')
    } finally {
      setLoading(false)
    }
  }

  if (emailSent) {
    return (
      <div className="min-h-screen bg-[#ecfafb] flex flex-col justify-center py-12 sm:px-6 lg:px-8">
        <div className="sm:mx-auto sm:w-full sm:max-w-md">
          <div className="bg-[#fefff6] py-8 px-4 shadow-xl sm:rounded-lg sm:px-10 border border-[#122a4b]/20">
            {/* Success Header */}
            <div className="mb-8 text-center">
              <div className="mx-auto h-12 w-12 bg-[#122a4b] rounded-full flex items-center justify-center mb-4">
                <CheckCircle className="h-6 w-6 text-white" />
              </div>
              <h2 className="text-3xl font-bold text-[#122a4b] mb-2">
                Check Your Email
              </h2>
              <p className="text-[#122a4b]/70">
                We've sent a magic link to <strong>{email}</strong>
              </p>
            </div>

            {/* Message */}
            {message && (
              <div className="mb-4 p-3 bg-[#ecfafb] border border-[#122a4b]/30 rounded-md">
                <p className="text-sm text-[#122a4b]">{message}</p>
              </div>
            )}

            {/* Error */}
            {error && (
              <div className="mb-4 p-3 bg-red-50 border border-red-200 rounded-md flex items-center space-x-2">
                <AlertCircle className="h-4 w-4 text-red-500 flex-shrink-0" />
                <p className="text-sm text-red-700">{error}</p>
              </div>
            )}

            {/* Instructions */}
            <div className="mb-6 p-4 bg-[#ecfafb] border border-[#122a4b]/30 rounded-md">
              <h3 className="text-sm font-medium text-[#122a4b] mb-2">Next steps:</h3>
              <ol className="text-xs text-[#122a4b]/70 space-y-1">
                <li>1. Check your email inbox for a message from Supabase</li>
                <li>2. Click the "Sign In" button in the email</li>
                <li>3. You'll be automatically signed in and redirected</li>
              </ol>
            </div>

            {/* Actions */}
            <div className="space-y-4">
              <button
                onClick={handleResendLink}
                disabled={loading}
                className="w-full flex justify-center items-center space-x-2 py-2 px-4 border border-[#122a4b]/30 rounded-md shadow-sm text-sm font-medium text-[#122a4b] bg-[#fefff6] hover:bg-[#ecfafb] focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-[#122a4b] disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
              >
                {loading ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <>
                    <Send className="h-4 w-4" />
                    <span>Resend Magic Link</span>
                  </>
                )}
              </button>

              <button
                onClick={() => {
                  setEmailSent(false)
                  setMessage(null)
                  setError(null)
                  setEmail('')
                }}
                className="w-full text-sm text-[#122a4b] hover:text-[#122a4b]/80 transition-colors"
              >
                Use a different email address
              </button>
            </div>
          </div>
        </div>
      </div>
    )
  }

  return (
    <div className="min-h-screen bg-[#ecfafb] flex flex-col justify-center py-12 sm:px-6 lg:px-8">
      <div className="sm:mx-auto sm:w-full sm:max-w-md">
        <div className="bg-[#fefff6] py-8 px-4 shadow-xl sm:rounded-lg sm:px-10 border border-[#122a4b]/20">
          {/* Header */}
          <div className="mb-8 text-center">
            <div className="mx-auto h-12 w-12 bg-[#122a4b] rounded-full flex items-center justify-center mb-4">
              <Send className="h-6 w-6 text-white" />
            </div>
            <h2 className="text-3xl font-bold text-[#122a4b] mb-2">
              Admin Portal
            </h2>
            <p className="text-[#122a4b]/70">
              Enter your email to receive a magic link for passwordless sign in
            </p>
          </div>

          {/* Messages */}
          {error && (
            <div className="mb-4 p-3 bg-red-50 border border-red-200 rounded-md flex items-center space-x-2">
              <AlertCircle className="h-4 w-4 text-red-500 flex-shrink-0" />
              <p className="text-sm text-red-700">{error}</p>
            </div>
          )}

          {/* Form */}
          <form onSubmit={handleMagicLinkAuth} className="space-y-6">
            {/* Email Field */}
            <div>
              <label htmlFor="email" className="block text-sm font-medium text-[#122a4b] mb-2">
                Email address
              </label>
              <div className="relative">
                <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
                  <Mail className="h-4 w-4 text-[#122a4b]/50" />
                </div>
                <input
                  id="email"
                  name="email"
                  type="email"
                  autoComplete="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="block w-full pl-10 pr-3 py-2 border border-[#122a4b]/30 rounded-md shadow-sm placeholder-[#122a4b]/50 bg-[#fefff6] text-[#122a4b] focus:outline-none focus:ring-2 focus:ring-[#122a4b] focus:border-[#122a4b]"
                  placeholder="Enter your email"
                />
              </div>
            </div>

            {/* Submit Button */}
            <div>
              <button
                type="submit"
                disabled={loading}
                className="w-full flex justify-center items-center space-x-2 py-2 px-4 border border-transparent rounded-md shadow-sm text-sm font-medium text-white bg-[#122a4b] hover:bg-[#122a4b]/90 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-[#122a4b] disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
              >
                {loading ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <>
                    <Send className="h-4 w-4" />
                    <span>Send Magic Link</span>
                  </>
                )}
              </button>
            </div>
          </form>

          {/* Info Section */}
          <div className="mt-6 p-4 bg-[#ecfafb] border border-[#122a4b]/30 rounded-md">
            <h3 className="text-sm font-medium text-[#122a4b] mb-2">How it works:</h3>
            <ul className="text-xs text-[#122a4b]/70 space-y-1">
              <li>• No password required - just your email address</li>
              <li>• We'll send you a secure link to sign in</li>
              <li>• Click the link to access the admin portal</li>
              <li>• Links expire after 1 hour for security</li>
            </ul>
          </div>

          {/* Development Note */}
          {process.env.NODE_ENV === 'development' && (
            <div className="mt-4 p-3 bg-yellow-50 border border-yellow-200 rounded-md">
              <p className="text-xs text-yellow-800">
                <strong>Dev Note:</strong> Make sure email templates are configured in your Supabase dashboard
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}

export default AuthComponent