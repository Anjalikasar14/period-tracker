import type { AppConfig } from './config.js'

export type VerifiedAuthUser = {
  id: string
  email: string | null
}

export type AuthVerifyResult =
  | { ok: true; user: VerifiedAuthUser }
  | { ok: false; statusCode: 401 | 502 | 503 | 504; code: string; message: string }

export type DeleteUserResult =
  | { ok: true }
  | { ok: false; statusCode: 502 | 503 | 504; code: string; message: string }

export type SupabaseAuthAdapter = {
  isConfigured: boolean
  canDeleteAccounts: boolean
  verifyAccessToken: (accessToken: string) => Promise<AuthVerifyResult>
  deleteUser: (userId: string) => Promise<DeleteUserResult>
}

export function extractBearerToken(
  authorizationHeader: string | undefined,
): string | null {
  if (!authorizationHeader) return null
  const match = authorizationHeader.match(/^Bearer\s+(\S+)$/i)
  if (!match) return null
  const token = match[1].trim()
  return token.length > 0 ? token : null
}

/**
 * Server-side Supabase Auth verifier & Admin account deleter.
 * Never logs JWTs, service-role keys, or personal user records.
 * Never trusts a client-supplied user ID — always verifies the token with Supabase first.
 */
export function createSupabaseAuthAdapter(
  config: AppConfig,
): SupabaseAuthAdapter {
  const baseUrl = config.supabaseUrl
  const anonKey = config.supabaseAnonKey
  const serviceRoleKey = config.supabaseServiceRoleKey

  const isConfigured = Boolean(baseUrl && anonKey && !config.supabaseUrlError)
  const canDeleteAccounts = Boolean(isConfigured && serviceRoleKey)

  return {
    isConfigured,
    canDeleteAccounts,

    async verifyAccessToken(accessToken: string): Promise<AuthVerifyResult> {
      if (!isConfigured || !baseUrl || !anonKey) {
        return {
          ok: false,
          statusCode: 503,
          code: 'AUTH_NOT_CONFIGURED',
          message:
            'Cloud authentication is not configured on the server yet. Set SUPABASE_URL and SUPABASE_ANON_KEY in apps/api/.env.',
        }
      }

      let response: Response
      try {
        response = await fetch(`${baseUrl}/auth/v1/user`, {
          method: 'GET',
          headers: {
            apikey: anonKey,
            Authorization: `Bearer ${accessToken}`,
          },
          signal: AbortSignal.timeout(10000),
        })
      } catch (error) {
        const isTimeout =
          error instanceof Error &&
          (error.name === 'TimeoutError' || error.name === 'AbortError')
        return {
          ok: false,
          statusCode: isTimeout ? 504 : 502,
          code: 'AUTH_PROVIDER_ERROR',
          message: isTimeout
            ? 'Authentication check timed out. Please try again.'
            : 'Could not reach the authentication service.',
        }
      }

      if (response.status === 401 || response.status === 403) {
        return {
          ok: false,
          statusCode: 401,
          code: 'UNAUTHORIZED',
          message: 'Your session is invalid or expired. Please sign in again.',
        }
      }

      if (!response.ok) {
        return {
          ok: false,
          statusCode: 502,
          code: 'AUTH_PROVIDER_ERROR',
          message: 'Authentication verification failed.',
        }
      }

      let payload: unknown
      try {
        payload = await response.json()
      } catch {
        return {
          ok: false,
          statusCode: 502,
          code: 'AUTH_PROVIDER_ERROR',
          message: 'Authentication service returned an unreadable response.',
        }
      }

      if (
        typeof payload !== 'object' ||
        payload === null ||
        typeof (payload as { id?: unknown }).id !== 'string' ||
        (payload as { id: string }).id.trim() === ''
      ) {
        return {
          ok: false,
          statusCode: 401,
          code: 'UNAUTHORIZED',
          message: 'Could not verify account identity.',
        }
      }

      const raw = payload as { id: string; email?: unknown }
      return {
        ok: true,
        user: {
          id: raw.id,
          email: typeof raw.email === 'string' ? raw.email : null,
        },
      }
    },

    async deleteUser(userId: string): Promise<DeleteUserResult> {
      if (!canDeleteAccounts || !baseUrl || !serviceRoleKey) {
        return {
          ok: false,
          statusCode: 503,
          code: 'ACCOUNT_DELETE_NOT_CONFIGURED',
          message:
            'Server-side account deletion is not configured yet. Set SUPABASE_SERVICE_ROLE_KEY in apps/api/.env.',
        }
      }

      const headers: Record<string, string> = {
        apikey: serviceRoleKey,
      }
      // New Supabase sb_secret_ keys are not JWTs — send them only in `apikey`.
      // Legacy service_role JWT keys continue sending Authorization: Bearer.
      if (!serviceRoleKey.startsWith('sb_secret_')) {
        headers.Authorization = `Bearer ${serviceRoleKey}`
      }

      let response: Response
      try {
        response = await fetch(
          `${baseUrl}/auth/v1/admin/users/${encodeURIComponent(userId)}`,
          {
            method: 'DELETE',
            headers,
            signal: AbortSignal.timeout(10000),
          },
        )
      } catch (error) {
        const isTimeout =
          error instanceof Error &&
          (error.name === 'TimeoutError' || error.name === 'AbortError')
        return {
          ok: false,
          statusCode: isTimeout ? 504 : 502,
          code: 'AUTH_PROVIDER_ERROR',
          message: isTimeout
            ? 'Account deletion timed out. Please try again.'
            : 'Could not reach the authentication service to delete this account.',
        }
      }

      if (!response.ok) {
        return {
          ok: false,
          statusCode: 502,
          code: 'AUTH_PROVIDER_ERROR',
          message: `Account deletion failed (HTTP ${response.status}).`,
        }
      }

      return { ok: true }
    },
  }
}
