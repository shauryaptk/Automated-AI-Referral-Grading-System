import React, { useState } from 'react'
import { Mail, AlertCircle, Loader2, Send } from 'lucide-react'
import { supabase } from '../../lib/supabase'
import healthnzLogo from '../../assets/healthnz_logo.png'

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
      // First, check if the email is in the whitelist
      const { data: approvedEmail, error: checkError } = await supabase
        .from('approved_emails')
        .select('email, is_active, role')
        .eq('email', email.toLowerCase())
        .eq('is_active', true)
        .single()

      if (checkError || !approvedEmail) {
        setError('This email is not authorized to access the admin portal. Please contact your administrator.')
        return
      }

      // If email is approved, send the magic link
      const { error } = await supabase.auth.signInWithOtp({
        email,
        options: {
          emailRedirectTo: `${window.location.origin}/dashboard`,
        },
      })
      
      if (error) throw error
      
      setEmailSent(true)
      setMessage(`Link sent to ${email}! Check your email and click the link to sign in.`)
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
      // Check whitelist again before resending
      const { data: approvedEmail, error: checkError } = await supabase
        .from('approved_emails')
        .select('email, is_active')
        .eq('email', email.toLowerCase())
        .eq('is_active', true)
        .single()

      if (checkError || !approvedEmail) {
        setError('This email is not authorized to access the admin portal.')
        return
      }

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
              <div className="mx-auto h-16 w-48 bg-[#fefff6] rounded-full flex items-center justify-center mb-4 p-2">
                <img
                  src={healthnzLogo}
                  alt="HealthNZ Logo"
                  className="h-16 w-48 object-contain"
                />
              </div>
              <h2 className="text-3xl font-bold text-[#122a4b] mb-2">
                Check Your Email
              </h2>
              <p className="text-[#122a4b]/70">
                We've sent a link to <strong>{email}</strong>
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
                    <span>Resend Link</span>
                  </>
                )}
              </button>

              <button
                onClick={() => {
                  setEmailSent(false);
                  setMessage(null);
                  setError(null);
                  setEmail("");
                }}
                className="w-full text-sm text-[#122a4b] hover:text-[#122a4b]/80 transition-colors"
              >
                Use a different email address
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#ecfafb] flex flex-col justify-center py-12 sm:px-6 lg:px-8">
      <div className="sm:mx-auto sm:w-full sm:max-w-md">
        <div className="bg-[#fefff6] py-8 px-4 shadow-xl sm:rounded-lg sm:px-10 border border-[#122a4b]/20">
          {/* Header */}
          <div className="mb-8 text-center">
            <div className="mx-auto h-16 w-48 bg-[#fefff6] rounded-full flex items-center justify-center mb-4 p-2">
              <img src={healthnzLogo} alt="HealthNZ Logo" className="h-16 w-48 object-contain" />
            </div>
            <h2 className="text-3xl font-bold text-[#122a4b] mb-2">
              Admin Portal
            </h2>
            <p className="text-[#122a4b]/70">
              Enter your email to receive a URL which will be used to sign in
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
                    <span>Send Link</span>
                  </>
                )}
              </button>
            </div>
          </form>

          {/* Info Section */}
          <div className="mt-6 p-4 bg-[#ecfafb] border border-[#122a4b]/30 rounded-md">
            <h3 className="text-sm font-medium text-[#122a4b] mb-2">Please make sure your email has been registered as a clinician email or admin email</h3>
          </div>
        </div>
      </div>
    </div>
  )
}

export default AuthComponent