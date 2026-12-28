import { useState } from 'react'
import type { FormEvent } from 'react'
import {
  getPasswordStrength,
  getSupabaseConfig,
  requestPasswordResetEmail,
  signInWithEmail,
  signUpWithEmail,
  updateAccountPassword,
  validateEmail,
  validatePassword,
} from '../../lib/supabaseClient'
import type { AuthFormMode, AuthSession } from '../../types/auth'
import { Badge } from '../ui/Badge'
import {
  BotanicalCorner,
  RibbonTape,
  SparkleDoodle,
  WhiteBlossom,
} from '../ui/Botanicals'
import { Card } from '../ui/Card'
import { CheckIcon, InfoIcon } from '../ui/Icons'

type AuthViewProps = {
  initialMode?: AuthFormMode
  recoverySession?: AuthSession | null
  onAuthenticated: (session: AuthSession) => void
  onPasswordResetDone: () => void
  onContinueLocal: () => void
}

export function AuthView({
  initialMode = 'login',
  recoverySession = null,
  onAuthenticated,
  onPasswordResetDone,
  onContinueLocal,
}: AuthViewProps) {
  const supabaseConfig = getSupabaseConfig()
  const [mode, setMode] = useState<AuthFormMode>(
    recoverySession ? 'reset' : initialMode,
  )
  const [fullName, setFullName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [consentChecked, setConsentChecked] = useState(false)
  const [showPassword, setShowPassword] = useState(false)
  const [showConfirmPassword, setShowConfirmPassword] = useState(false)
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [errorMessage, setErrorMessage] = useState<string | null>(null)
  const [successMessage, setSuccessMessage] = useState<string | null>(null)

  function switchMode(nextMode: AuthFormMode) {
    setMode(nextMode)
    setErrorMessage(null)
    setSuccessMessage(null)
    setShowPassword(false)
    setShowConfirmPassword(false)
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setErrorMessage(null)
    setSuccessMessage(null)

    if (mode === 'login') {
      const emailErr = validateEmail(email)
      if (emailErr) {
        setErrorMessage(emailErr)
        return
      }
      if (!password) {
        setErrorMessage('Please enter your password.')
        return
      }

      setIsSubmitting(true)
      const res = await signInWithEmail(email, password, supabaseConfig)
      setIsSubmitting(false)

      if (!res.ok) {
        setErrorMessage(res.message)
        return
      }
      onAuthenticated(res.data)
      return
    }

    if (mode === 'register') {
      if (fullName.trim().length < 2) {
        setErrorMessage('Please enter your full name (at least 2 characters).')
        return
      }
      const emailErr = validateEmail(email)
      if (emailErr) {
        setErrorMessage(emailErr)
        return
      }
      const passErr = validatePassword(password)
      if (passErr) {
        setErrorMessage(passErr)
        return
      }
      if (password !== confirmPassword) {
        setErrorMessage('Passwords do not match. Please re-enter them.')
        return
      }
      if (!consentChecked) {
        setErrorMessage(
          'Please confirm you have read the privacy note before creating an account.',
        )
        return
      }

      setIsSubmitting(true)
      const res = await signUpWithEmail(
        fullName,
        email,
        password,
        supabaseConfig,
      )
      setIsSubmitting(false)

      if (!res.ok) {
        setErrorMessage(res.message)
        return
      }

      if (res.data.session) {
        onAuthenticated(res.data.session)
        return
      }

      setSuccessMessage(
        'Account created ♡ Please check your email inbox to confirm your address before signing in.',
      )
      setPassword('')
      setConfirmPassword('')
      return
    }

    if (mode === 'forgot') {
      const emailErr = validateEmail(email)
      if (emailErr) {
        setErrorMessage(emailErr)
        return
      }

      setIsSubmitting(true)
      const res = await requestPasswordResetEmail(email, supabaseConfig)
      setIsSubmitting(false)

      if (!res.ok) {
        setErrorMessage(res.message)
        return
      }

      setSuccessMessage(
        'If an account exists for that email, a password reset link is on its way to your inbox.',
      )
      return
    }

    if (mode === 'reset') {
      const passErr = validatePassword(password)
      if (passErr) {
        setErrorMessage(passErr)
        return
      }
      if (password !== confirmPassword) {
        setErrorMessage('Passwords do not match.')
        return
      }
      if (!recoverySession) {
        setErrorMessage('This recovery link is missing or expired.')
        return
      }

      setIsSubmitting(true)
      const res = await updateAccountPassword(
        recoverySession.accessToken,
        password,
        supabaseConfig,
      )
      setIsSubmitting(false)

      if (!res.ok) {
        setErrorMessage(res.message)
        return
      }

      setSuccessMessage('Your password has been updated ♡ You can sign in now.')
      setPassword('')
      setConfirmPassword('')
      onPasswordResetDone()
      setMode('login')
    }
  }

  return (
    <div className="mx-auto flex min-h-[82svh] max-w-lg flex-col justify-center px-1 py-6 sm:py-10">
      <Card className="relative overflow-hidden p-6 sm:p-8">
        <RibbonTape
          tone="pink"
          className="pointer-events-none absolute -top-1 left-10 hidden h-3.5 w-20 -rotate-2 opacity-85 sm:block"
        />
        <BotanicalCorner className="pointer-events-none absolute -top-1 right-0 h-24 w-28 opacity-80" />

        {/* Brand header */}
        <div className="relative flex items-center gap-3">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-petal-pink/85 ring-1 ring-dusty-200">
            <WhiteBlossom className="h-7 w-7" />
          </div>
          <div>
            <div className="flex items-center gap-1.5">
              <p className="font-serif text-xl font-semibold tracking-tight text-burgundy-700">
                HerSpace
              </p>
              <SparkleDoodle className="h-5 w-5" />
            </div>
            <p className="text-xs text-ink-muted">
              Your cycle, your space, your pace.
            </p>
          </div>
        </div>

        <div className="relative mt-6 space-y-1.5">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="font-serif text-2xl font-medium tracking-tight text-burgundy-700 sm:text-[28px]">
              {mode === 'login'
                ? 'Welcome back ♡'
                : mode === 'register'
                  ? 'Create your space ♡'
                  : mode === 'forgot'
                    ? 'Reset your password'
                    : 'Choose a new password'}
            </h1>
            {!supabaseConfig.configured && (
              <Badge variant="butter">Local mode</Badge>
            )}
          </div>
          <p className="text-xs leading-relaxed text-ink-secondary sm:text-sm">
            {mode === 'login'
              ? 'Sign in to sync your periods, daily check-ins, and preferences across devices.'
              : mode === 'register'
                ? 'A little space to understand yourself — private, calm, and synced securely.'
                : mode === 'forgot'
                  ? 'Enter your account email and we’ll send a secure reset link.'
                  : 'Enter a new password for your HerSpace account.'}
          </p>
        </div>

        {/* Honest notice when Supabase env vars are not yet configured */}
        {!supabaseConfig.configured && (
          <div
            role="status"
            className="mt-4 flex items-start gap-2.5 rounded-2xl border border-sage-200 bg-sage-50/85 px-4 py-3 text-xs leading-relaxed text-sage-800"
          >
            <InfoIcon className="mt-0.5 h-4 w-4 shrink-0 text-sage-700" />
            <p>
              <strong>Cloud accounts aren&apos;t connected yet.</strong> Add{' '}
              <code className="font-mono">VITE_SUPABASE_URL</code> and{' '}
              <code className="font-mono">VITE_SUPABASE_ANON_KEY</code> to{' '}
              <code className="font-mono">apps/web/.env</code> to enable real
              multi-device accounts. No fake login is shown — you can continue
              using HerSpace privately on this device.
            </p>
          </div>
        )}

        <form onSubmit={handleSubmit} noValidate className="mt-6 space-y-4">
          {mode === 'register' && (
            <div>
              <label
                htmlFor="auth-full-name"
                className="block text-[11px] font-semibold tracking-wider text-ink-muted uppercase"
              >
                Full name
              </label>
              <input
                id="auth-full-name"
                type="text"
                autoComplete="name"
                maxLength={80}
                value={fullName}
                onChange={(event) => {
                  setFullName(event.target.value)
                  setErrorMessage(null)
                }}
                placeholder="e.g., Ananya Sharma"
                className="mt-1.5 min-h-[44px] w-full rounded-2xl border border-border-strong bg-canvas px-4 py-2.5 text-sm text-ink transition focus:border-burgundy-700 focus:ring-2 focus:ring-dusty-200"
              />
            </div>
          )}

          {mode !== 'reset' && (
            <div>
              <label
                htmlFor="auth-email"
                className="block text-[11px] font-semibold tracking-wider text-ink-muted uppercase"
              >
                Email
              </label>
              <input
                id="auth-email"
                type="email"
                autoComplete="email"
                value={email}
                onChange={(event) => {
                  setEmail(event.target.value)
                  setErrorMessage(null)
                }}
                placeholder="you@example.com"
                className="mt-1.5 min-h-[44px] w-full rounded-2xl border border-border-strong bg-canvas px-4 py-2.5 text-sm text-ink transition focus:border-burgundy-700 focus:ring-2 focus:ring-dusty-200"
              />
            </div>
          )}

          {mode !== 'forgot' && (
            <div>
              <div className="flex items-center justify-between gap-2">
                <label
                  htmlFor="auth-password"
                  className="text-[11px] font-semibold tracking-wider text-ink-muted uppercase"
                >
                  {mode === 'reset' ? 'New password' : 'Password'}
                </label>
                {mode === 'login' && (
                  <button
                    type="button"
                    onClick={() => switchMode('forgot')}
                    className="text-xs font-medium text-burgundy-700 underline-offset-4 hover:underline"
                  >
                    Forgot password?
                  </button>
                )}
              </div>
              <div className="relative mt-1.5">
                <input
                  id="auth-password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete={
                    mode === 'login' ? 'current-password' : 'new-password'
                  }
                  value={password}
                  onChange={(event) => {
                    setPassword(event.target.value)
                    setErrorMessage(null)
                  }}
                  placeholder={
                    mode === 'login'
                      ? 'Enter your password'
                      : 'At least 8 characters'
                  }
                  className="min-h-[44px] w-full rounded-2xl border border-border-strong bg-canvas py-2.5 pr-16 pl-4 text-sm text-ink transition focus:border-burgundy-700 focus:ring-2 focus:ring-dusty-200"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((visible) => !visible)}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  className="absolute top-1/2 right-2.5 -translate-y-1/2 rounded-xl px-2.5 py-1.5 text-xs font-semibold text-ink-secondary transition hover:bg-surface-muted hover:text-ink"
                >
                  {showPassword ? 'Hide' : 'Show'}
                </button>
              </div>
              {(mode === 'register' || mode === 'reset') && password.length > 0 && (() => {
                const strength = getPasswordStrength(password)
                return (
                  <p
                    role="status"
                    aria-live="polite"
                    className={`mt-1.5 text-[11px] font-medium ${
                      strength.score === 3
                        ? 'text-sage-800'
                        : strength.score === 2
                          ? 'text-ink-secondary'
                          : 'text-burgundy-700'
                    }`}
                  >
                    Password strength: {strength.label} — {strength.hint}
                  </p>
                )
              })()}
            </div>
          )}

          {(mode === 'register' || mode === 'reset') && (
            <div>
              <label
                htmlFor="auth-confirm-password"
                className="block text-[11px] font-semibold tracking-wider text-ink-muted uppercase"
              >
                Confirm password
              </label>
              <div className="relative mt-1.5">
                <input
                  id="auth-confirm-password"
                  type={showConfirmPassword ? 'text' : 'password'}
                  autoComplete="new-password"
                  value={confirmPassword}
                  onChange={(event) => {
                    setConfirmPassword(event.target.value)
                    setErrorMessage(null)
                  }}
                  placeholder="Re-enter your password"
                  className="min-h-[44px] w-full rounded-2xl border border-border-strong bg-canvas py-2.5 pr-16 pl-4 text-sm text-ink transition focus:border-burgundy-700 focus:ring-2 focus:ring-dusty-200"
                />
                <button
                  type="button"
                  onClick={() =>
                    setShowConfirmPassword((visible) => !visible)
                  }
                  aria-label={
                    showConfirmPassword
                      ? 'Hide confirm password'
                      : 'Show confirm password'
                  }
                  className="absolute top-1/2 right-2.5 -translate-y-1/2 rounded-xl px-2.5 py-1.5 text-xs font-semibold text-ink-secondary transition hover:bg-surface-muted hover:text-ink"
                >
                  {showConfirmPassword ? 'Hide' : 'Show'}
                </button>
              </div>
            </div>
          )}

          {mode === 'register' && (
            <label className="flex cursor-pointer items-start gap-2.5 rounded-2xl border border-border-soft bg-canvas/80 p-3.5 text-xs leading-relaxed text-ink-secondary">
              <input
                type="checkbox"
                checked={consentChecked}
                onChange={(event) => {
                  setConsentChecked(event.target.checked)
                  setErrorMessage(null)
                }}
                className="mt-0.5 h-4 w-4 shrink-0 rounded border-border-strong accent-burgundy-700"
              />
              <span>
                I understand HerSpace stores my cycle &amp; wellness logs
                privately per account with database Row-Level Security, never
                shares them with <strong>Ask AI</strong> unless I opt in, and
                provides informational estimates only (not medical advice).
              </span>
            </label>
          )}

          {errorMessage && (
            <p
              role="alert"
              className="flex items-start gap-2 rounded-2xl border border-dusty-300 bg-dusty-50 px-3.5 py-2.5 text-xs font-medium text-burgundy-700"
            >
              <InfoIcon className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{errorMessage}</span>
            </p>
          )}

          {successMessage && (
            <p
              role="status"
              aria-live="polite"
              className="flex items-start gap-2 rounded-2xl border border-sage-300 bg-sage-50 px-3.5 py-2.5 text-xs font-medium text-sage-800"
            >
              <CheckIcon className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{successMessage}</span>
            </p>
          )}

          <button
            type="submit"
            disabled={isSubmitting || !supabaseConfig.configured}
            className="min-h-[46px] w-full rounded-full bg-burgundy-700 px-6 py-3 text-sm font-semibold text-surface shadow-soft transition hover:bg-burgundy-800 disabled:cursor-not-allowed disabled:opacity-55"
          >
            {isSubmitting
              ? 'Please wait…'
              : mode === 'login'
                ? 'Sign in'
                : mode === 'register'
                  ? 'Create account'
                  : mode === 'forgot'
                    ? 'Send reset link'
                    : 'Update password'}
          </button>
        </form>

        {/* Mode switchers */}
        <div className="mt-5 flex flex-wrap items-center justify-center gap-x-2 gap-y-1 text-xs text-ink-secondary">
          {mode === 'login' && (
            <>
              <span>New to HerSpace?</span>
              <button
                type="button"
                onClick={() => switchMode('register')}
                className="font-semibold text-burgundy-700 underline-offset-4 hover:underline"
              >
                Create an account
              </button>
            </>
          )}
          {mode === 'register' && (
            <>
              <span>Already have an account?</span>
              <button
                type="button"
                onClick={() => switchMode('login')}
                className="font-semibold text-burgundy-700 underline-offset-4 hover:underline"
              >
                Sign in
              </button>
            </>
          )}
          {(mode === 'forgot' || mode === 'reset') && (
            <button
              type="button"
              onClick={() => switchMode('login')}
              className="font-semibold text-burgundy-700 underline-offset-4 hover:underline"
            >
              ← Back to sign in
            </button>
          )}
        </div>

        {/* Always allow private local-first access */}
        <div className="mt-5 border-t border-border-soft pt-4 text-center">
          <button
            type="button"
            onClick={onContinueLocal}
            className="min-h-[40px] rounded-full border border-border-strong bg-surface px-5 py-2 text-xs font-medium text-ink-secondary transition hover:bg-surface-muted hover:text-ink"
          >
            Continue privately on this device
          </button>
        </div>
      </Card>
    </div>
  )
}
