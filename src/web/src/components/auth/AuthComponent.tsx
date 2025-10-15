import React, { useState } from 'react'
import { Mail, AlertCircle, Loader2, Send } from 'lucide-react'
import { getDatabase } from '../../database'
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
      const db = getDatabase();
      
      await db.auth.signInWithOtp({
        email,
        options: {
          emailRedirectTo: `${window.location.origin}/dashboard`,
        },
      })
      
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
      const db = getDatabase();
      
      await db.auth.signInWithOtp({
        email,
        options: {
          emailRedirectTo: `${window.location.origin}/dashboard`,
        },
      })
      
      setMessage('New magic link sent! Check your email.')
    } catch (error) {
      setError(error instanceof Error ? error.message : 'An unexpected error occurred')
    } finally {
      setLoading(false)
    }
  }

  if (emailSent) {
    return (
      <div className="min-h-screen bg-[#122a4b] flex flex-col justify-center py-12 px-6">
        <div className="w-full max-w-md mx-auto">
          {/* Logo */}
          <div className="text-center mb-12">
            <div className="mx-auto w-80 h-28 mb-8">
              <img
              src={healthnzLogo}
              alt="Health New Zealand Logo"
              className="w-full h-full object-contain"
              />
            </div>
          </div>

          {/* Success Content */}
          <div className="text-center mb-8">
            <div className="w-16 h-16 bg-green-500 rounded-full flex items-center justify-center mx-auto mb-6">
              <Mail className="h-8 w-8 text-white" />
            </div>
            <h1 className="text-4xl font-bold text-white mb-4">
              Check Your Email
            </h1>
            <p className="text-white/80 text-lg mb-2">
              We've sent a magic link to
            </p>
            <p className="text-white font-semibold text-lg">
              {email}
            </p>
          </div>

          {/* Message */}
          {message && (
            <div className="mb-6 p-4 bg-green-500/20 border border-green-500/30 rounded-lg">
              <p className="text-green-100 text-center">{message}</p>
            </div>
          )}

          {/* Error */}
          {error && (
            <div className="mb-6 p-4 bg-red-500/20 border border-red-500/30 rounded-lg flex items-center space-x-3">
              <AlertCircle className="h-5 w-5 text-red-300 flex-shrink-0" />
              <p className="text-red-100">{error}</p>
            </div>
          )}

          {/* Actions */}
          <div className="space-y-4">
            <button
              onClick={handleResendLink}
              disabled={loading}
              className="w-full flex justify-center items-center space-x-3 py-4 px-6 bg-white/10 border border-white/20 rounded-lg text-white font-medium hover:bg-white/15 focus:outline-none focus:ring-2 focus:ring-white/30 disabled:opacity-50 disabled:cursor-not-allowed transition-all duration-200"
            >
              {loading ? (
                <Loader2 className="h-5 w-5 animate-spin" />
              ) : (
                <>
                  <Send className="h-5 w-5" />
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
              className="w-full text-white/70 hover:text-white transition-colors text-center py-2"
            >
              Use a different email address
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#122a4b] flex flex-col justify-center py-12 px-6">
      <div className="w-full max-w-md mx-auto">
        {/* Logo and Header */}
        <div className="text-center mb-2">
          <div className="mx-auto w-100 h-40">
            <img
              src={healthnzLogo}
              alt="Health New Zealand Logo"
              className="w-full h-full object-contain"
            />
          </div>
        </div>

        {/* Login Form */}
        <form onSubmit={handleMagicLinkAuth} className="space-y-6">
          {/* Email Field */}
          <div>
            <div className="relative">
              <div className="absolute inset-y-0 left-0 pl-4 flex items-center pointer-events-none">
                <Mail className="h-5 w-5 text-white/50" />
              </div>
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

        {/* Info Section */}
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