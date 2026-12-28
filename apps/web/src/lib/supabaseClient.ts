import type { AuthSession, AuthUser } from '../types/auth'

export const AUTH_SESSION_STORAGE_KEY = 'herspace-auth-session'

export type SupabaseConfig = {
  url: string
  anonKey: string
  configured: true
} | {
  url: null
  anonKey: null
  configured: false
}

export function isValidSupabaseUrl(raw: string): boolean {
  try {
    const parsed = new URL(raw)
    const isLocal =
      parsed.hostname === 'localhost' ||
      parsed.hostname === '127.0.0.1' ||
      parsed.hostname === '[::1]'
    return (
      parsed.protocol === 'https:' || (parsed.protocol === 'http:' && isLocal)
    )
  } catch {
    return false
  }
}

export function getSupabaseConfig(
  env: Record<string, string | undefined> = import.meta.env as Record<
    string,
    string | undefined
  >,
): SupabaseConfig {
  const url = env.VITE_SUPABASE_URL?.trim().replace(/\/+$/, '') ?? ''
  const anonKey = env.VITE_SUPABASE_ANON_KEY?.trim() ?? ''

  if (!url || !anonKey || !isValidSupabaseUrl(url)) {
    return { url: null, anonKey: null, configured: false }
  }

  return { url, anonKey, configured: true }
}

export type AuthResult<T> =
  | { ok: true; data: T }
  | { ok: false; message: string }

export function validateEmail(raw: string): string | null {
  const trimmed = raw.trim().toLowerCase()
  if (!trimmed) return 'Please enter your email address.'
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed)) {
    return 'Please enter a valid email address.'
  }
  return null
}

export function validatePassword(raw: string): string | null {
  if (!raw) return 'Please enter a password.'
  if (raw.length < 8) return 'Password must be at least 8 characters long.'
  if (raw.length > 128) return 'Password must be 128 characters or fewer.'
  return null
}

export function getPasswordStrength(raw: string): {
  label: 'Weak' | 'Fair' | 'Strong'
  score: 1 | 2 | 3
  hint: string
} {
  if (raw.length < 8) {
    return {
      label: 'Weak',
      score: 1,
      hint: 'Use at least 8 characters.',
    }
  }
  const hasLower = /[a-z]/.test(raw)
  const hasUpper = /[A-Z]/.test(raw)
  const hasNumber = /\d/.test(raw)
  const hasSymbol = /[^A-Za-z0-9]/.test(raw)
  const variety = [hasLower, hasUpper, hasNumber, hasSymbol].filter(
    Boolean,
  ).length
  if (raw.length >= 12 && variety >= 3) {
    return { label: 'Strong', score: 3, hint: 'Great password length & mix.' }
  }
  if (variety >= 2) {
    return {
      label: 'Fair',
      score: 2,
      hint: 'Add uppercase letters, numbers, or symbols to make it stronger.',
    }
  }
  return {
    label: 'Weak',
    score: 1,
    hint: 'Mix letters, numbers, or symbols for stronger protection.',
  }
}

function mapAuthUser(raw: unknown): AuthUser | null {
  if (typeof raw !== 'object' || raw === null) return null
  const record = raw as {
    id?: unknown
    email?: unknown
    user_metadata?: { full_name?: unknown }
  }
  if (typeof record.id !== 'string' || record.id.trim() === '') return null
  return {
    id: record.id,
    email: typeof record.email === 'string' ? record.email : null,
    fullName:
      typeof record.user_metadata?.full_name === 'string'
        ? record.user_metadata.full_name
        : null,
  }
}

function mapAuthSession(payload: unknown): AuthSession | null {
  if (typeof payload !== 'object' || payload === null) return null
  const raw = payload as {
    access_token?: unknown
    refresh_token?: unknown
    expires_in?: unknown
    expires_at?: unknown
    user?: unknown
  }
  if (
    typeof raw.access_token !== 'string' ||
    typeof raw.refresh_token !== 'string'
  ) {
    return null
  }
  const user = mapAuthUser(raw.user)
  if (!user) return null
  const nowSec = Math.floor(Date.now() / 1000)
  const expiresAt =
    typeof raw.expires_at === 'number'
      ? raw.expires_at
      : typeof raw.expires_in === 'number'
        ? nowSec + raw.expires_in
        : nowSec + 3600

  return {
    accessToken: raw.access_token,
    refreshToken: raw.refresh_token,
    expiresAt,
    user,
  }
}

function extractErrorMessage(payload: unknown, fallback: string): string {
  if (typeof payload !== 'object' || payload === null) return fallback
  const record = payload as {
    error_description?: unknown
    msg?: unknown
    message?: unknown
    error?: unknown
  }
  for (const field of [
    record.error_description,
    record.msg,
    record.message,
    record.error,
  ]) {
    if (typeof field === 'string' && field.trim().length > 0) {
      return field.trim()
    }
  }
  return fallback
}

export function loadStoredSession(): AuthSession | null {
  try {
    const raw = window.localStorage.getItem(AUTH_SESSION_STORAGE_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw) as Partial<AuthSession>
    if (
      typeof parsed.accessToken !== 'string' ||
      typeof parsed.refreshToken !== 'string' ||
      typeof parsed.expiresAt !== 'number' ||
      !parsed.user?.id
    ) {
      return null
    }
    return parsed as AuthSession
  } catch {
    return null
  }
}

export function saveStoredSession(session: AuthSession | null): void {
  try {
    if (session === null) {
      window.localStorage.removeItem(AUTH_SESSION_STORAGE_KEY)
    } else {
      window.localStorage.setItem(
        AUTH_SESSION_STORAGE_KEY,
        JSON.stringify(session),
      )
    }
  } catch {
    // Non-fatal if browser storage is blocked.
  }
}

/**
 * Checks if the URL hash carries a Supabase password-recovery session
 * (`#access_token=...&refresh_token=...&type=recovery`), parses it,
 * and scrubs the sensitive token from the address bar immediately.
 */
export function consumeRecoveryHashFromUrl(): AuthSession | null {
  if (typeof window === 'undefined' || !window.location.hash) return null
  const hash = window.location.hash.replace(/^#/, '')
  const params = new URLSearchParams(hash)
  if (params.get('type') !== 'recovery') return null

  const accessToken = params.get('access_token')
  const refreshToken = params.get('refresh_token')
  if (!accessToken || !refreshToken) return null

  const expiresIn = Number(params.get('expires_in') ?? '3600')
  const expiresAt =
    Math.floor(Date.now() / 1000) +
    (Number.isFinite(expiresIn) && expiresIn > 0 ? expiresIn : 3600)

  // Scrub tokens from browser URL history right away.
  window.history.replaceState(
    null,
    '',
    `${window.location.pathname}${window.location.search}`,
  )

  return {
    accessToken,
    refreshToken,
    expiresAt,
    user: { id: 'pending-recovery', email: null, fullName: null },
  }
}

async function authFetch(
  config: SupabaseConfig,
  path: string,
  init: RequestInit,
): Promise<Response> {
  if (!config.configured) {
    throw new Error('Supabase is not configured.')
  }
  return fetch(`${config.url}${path}`, {
    ...init,
    headers: {
      'Content-Type': 'application/json',
      apikey: config.anonKey,
      ...(init.headers ?? {}),
    },
    signal: AbortSignal.timeout(12000),
  })
}

export async function signUpWithEmail(
  fullName: string,
  email: string,
  password: string,
  config: SupabaseConfig = getSupabaseConfig(),
): Promise<
  AuthResult<{ session: AuthSession | null; needsEmailConfirmation: boolean }>
> {
  if (!config.configured) {
    return {
      ok: false,
      message:
        'Cloud accounts are not configured yet. Add VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY to enable real sign-ups.',
    }
  }

  try {
    const response = await authFetch(config, '/auth/v1/signup', {
      method: 'POST',
      body: JSON.stringify({
        email: email.trim().toLowerCase(),
        password,
        data: {
          full_name: fullName.trim().slice(0, 80),
          display_name: fullName.trim().split(/\s+/)[0]?.slice(0, 40) ?? '',
        },
      }),
    })
    const payload: unknown = await response.json().catch(() => null)

    if (!response.ok) {
      return {
        ok: false,
        message: extractErrorMessage(
          payload,
          'Could not create your account. Please check your details and try again.',
        ),
      }
    }

    const session = mapAuthSession(payload)
    if (session) {
      saveStoredSession(session)
      return {
        ok: true,
        data: { session, needsEmailConfirmation: false },
      }
    }

    return {
      ok: true,
      data: { session: null, needsEmailConfirmation: true },
    }
  } catch {
    return {
      ok: false,
      message: 'Could not reach the authentication service. Please try again.',
    }
  }
}

export async function signInWithEmail(
  email: string,
  password: string,
  config: SupabaseConfig = getSupabaseConfig(),
): Promise<AuthResult<AuthSession>> {
  if (!config.configured) {
    return {
      ok: false,
      message:
        'Cloud accounts are not configured yet. Add VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY to enable real sign-in.',
    }
  }

  try {
    const response = await authFetch(
      config,
      '/auth/v1/token?grant_type=password',
      {
        method: 'POST',
        body: JSON.stringify({
          email: email.trim().toLowerCase(),
          password,
        }),
      },
    )
    const payload: unknown = await response.json().catch(() => null)

    if (!response.ok) {
      return {
        ok: false,
        message: extractErrorMessage(
          payload,
          'Invalid email or password. Please try again.',
        ),
      }
    }

    const session = mapAuthSession(payload)
    if (!session) {
      return {
        ok: false,
        message: 'Sign-in returned an incomplete session. Please try again.',
      }
    }

    saveStoredSession(session)
    return { ok: true, data: session }
  } catch {
    return {
      ok: false,
      message: 'Could not reach the authentication service. Please try again.',
    }
  }
}

export async function refreshAuthSession(
  refreshToken: string,
  config: SupabaseConfig = getSupabaseConfig(),
): Promise<AuthResult<AuthSession>> {
  if (!config.configured) {
    return { ok: false, message: 'Cloud accounts are not configured yet.' }
  }

  try {
    const response = await authFetch(
      config,
      '/auth/v1/token?grant_type=refresh_token',
      {
        method: 'POST',
        body: JSON.stringify({ refresh_token: refreshToken }),
      },
    )
    const payload: unknown = await response.json().catch(() => null)

    if (!response.ok) {
      saveStoredSession(null)
      return {
        ok: false,
        message: 'Your session expired. Please sign in again.',
      }
    }

    const session = mapAuthSession(payload)
    if (!session) {
      saveStoredSession(null)
      return { ok: false, message: 'Could not refresh session.' }
    }

    saveStoredSession(session)
    return { ok: true, data: session }
  } catch {
    return {
      ok: false,
      message: 'Could not reach the authentication service right now.',
    }
  }
}

export async function fetchCurrentAuthUser(
  accessToken: string,
  config: SupabaseConfig = getSupabaseConfig(),
): Promise<AuthResult<AuthUser>> {
  if (!config.configured) {
    return { ok: false, message: 'Cloud accounts are not configured yet.' }
  }

  try {
    const response = await authFetch(config, '/auth/v1/user', {
      method: 'GET',
      headers: { Authorization: `Bearer ${accessToken}` },
    })
    const payload: unknown = await response.json().catch(() => null)
    if (!response.ok) {
      return { ok: false, message: 'Session is invalid or expired.' }
    }
    const user = mapAuthUser(payload)
    if (!user) {
      return { ok: false, message: 'Could not read account details.' }
    }
    return { ok: true, data: user }
  } catch {
    return { ok: false, message: 'Could not reach the authentication service.' }
  }
}

export async function signOutAuth(
  accessToken: string | null,
  config: SupabaseConfig = getSupabaseConfig(),
  scope: 'local' | 'global' = 'local',
): Promise<void> {
  saveStoredSession(null)
  if (!config.configured || !accessToken) return
  try {
    await authFetch(config, `/auth/v1/logout?scope=${scope}`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${accessToken}` },
    })
  } catch {
    // Local session is already cleared even if network logout fails.
  }
}

export async function requestPasswordResetEmail(
  email: string,
  config: SupabaseConfig = getSupabaseConfig(),
): Promise<AuthResult<null>> {
  if (!config.configured) {
    return {
      ok: false,
      message:
        'Password reset requires Supabase configuration (VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY).',
    }
  }

  try {
    const redirectTo =
      typeof window !== 'undefined' ? window.location.origin : undefined
    const response = await authFetch(config, '/auth/v1/recover', {
      method: 'POST',
      body: JSON.stringify({
        email: email.trim().toLowerCase(),
        ...(redirectTo ? { redirect_to: redirectTo } : {}),
      }),
    })
    const payload: unknown = await response.json().catch(() => null)
    if (!response.ok) {
      return {
        ok: false,
        message: extractErrorMessage(
          payload,
          'Could not send password reset email. Please try again.',
        ),
      }
    }
    return { ok: true, data: null }
  } catch {
    return {
      ok: false,
      message: 'Could not reach the authentication service. Please try again.',
    }
  }
}

export async function updateAccountPassword(
  accessToken: string,
  newPassword: string,
  config: SupabaseConfig = getSupabaseConfig(),
): Promise<AuthResult<null>> {
  if (!config.configured) {
    return { ok: false, message: 'Cloud accounts are not configured yet.' }
  }

  try {
    const response = await authFetch(config, '/auth/v1/user', {
      method: 'PUT',
      headers: { Authorization: `Bearer ${accessToken}` },
      body: JSON.stringify({ password: newPassword }),
    })
    const payload: unknown = await response.json().catch(() => null)
    if (!response.ok) {
      return {
        ok: false,
        message: extractErrorMessage(
          payload,
          'Could not update password. Your reset link may have expired.',
        ),
      }
    }
    return { ok: true, data: null }
  } catch {
    return {
      ok: false,
      message: 'Could not reach the authentication service. Please try again.',
    }
  }
}

export async function supabaseRestFetch(
  config: SupabaseConfig,
  accessToken: string,
  path: string,
  init: RequestInit = {},
): Promise<Response> {
  if (!config.configured) {
    throw new Error('Supabase is not configured.')
  }
  return fetch(`${config.url}/rest/v1/${path}`, {
    ...init,
    headers: {
      'Content-Type': 'application/json',
      apikey: config.anonKey,
      Authorization: `Bearer ${accessToken}`,
      ...(init.headers ?? {}),
    },
    signal: AbortSignal.timeout(12000),
  })
}
