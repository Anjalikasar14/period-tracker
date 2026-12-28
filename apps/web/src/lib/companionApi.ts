import {
  MAX_CONTEXT_HISTORY_TURNS,
  type CompanionChatResult,
  type CompanionMessage,
  type CompanionPermissions,
  type CompanionPersonalContext,
  type CompanionSafetyNotice,
  type CompanionStatusResponse,
  type CompanionUsedContextSummary,
} from '../types/companion'

function resolveApiBaseUrl(): string {
  const configured = import.meta.env.VITE_API_BASE_URL as string | undefined
  if (!configured || configured.trim() === '') return ''
  return configured.trim().replace(/\/+$/, '')
}

export async function fetchCompanionStatus(): Promise<CompanionStatusResponse> {
  const baseUrl = resolveApiBaseUrl()
  try {
    const response = await fetch(`${baseUrl}/api/companion/status`, {
      method: 'GET',
      headers: { Accept: 'application/json' },
      signal: AbortSignal.timeout(8000),
    })
    if (!response.ok) {
      return {
        configured: false,
        provider: 'unreachable',
        model: null,
        message: `Backend API responded with HTTP ${response.status}. Make sure apps/api is running.`,
      }
    }
    return (await response.json()) as CompanionStatusResponse
  } catch {
    return {
      configured: false,
      provider: 'unreachable',
      model: null,
      message:
        'AI backend server (apps/api) is not running or unreachable right now. Start it on port 3001 to connect.',
    }
  }
}

type SendMessageInput = {
  accessToken: string | null
  message: string
  history: readonly CompanionMessage[]
  permissions: CompanionPermissions
  context: CompanionPersonalContext
}

export async function sendCompanionMessage(
  input: SendMessageInput,
): Promise<CompanionChatResult> {
  const baseUrl = resolveApiBaseUrl()
  const compactHistory = input.history
    .slice(-MAX_CONTEXT_HISTORY_TURNS)
    .map((msg) => ({
      role: msg.role,
      // Keep outgoing history turns within backend validation caps even for long AI replies.
      content: msg.content.slice(0, msg.role === 'assistant' ? 4000 : 2000),
    }))

  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  }
  if (input.accessToken) {
    headers.Authorization = `Bearer ${input.accessToken}`
  }

  let response: Response
  try {
    response = await fetch(`${baseUrl}/api/companion/chat`, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        message: input.message,
        history: compactHistory,
        permissions: input.permissions,
        context: input.context,
      }),
      signal: AbortSignal.timeout(25000),
    })
  } catch (error) {
    const isTimeout =
      error instanceof Error &&
      (error.name === 'TimeoutError' || error.name === 'AbortError')
    return {
      ok: false,
      code: 'NETWORK_ERROR',
      message: isTimeout
        ? 'The Ask AI backend took too long to respond. Please try again.'
        : 'Could not reach the Ask AI backend (apps/api). Make sure the API server is running on port 3001.',
    }
  }

  let payload: Record<string, unknown>
  try {
    payload = (await response.json()) as Record<string, unknown>
  } catch {
    return {
      ok: false,
      code: 'PROVIDER_ERROR',
      message: `Unexpected unreadable response (HTTP ${response.status}) from the AI backend.`,
    }
  }

  if (response.ok && typeof payload.reply === 'string') {
    return {
      ok: true,
      reply: payload.reply,
      safetyNotice:
        (payload.safetyNotice as CompanionSafetyNotice | null | undefined) ??
        null,
      provider:
        typeof payload.provider === 'string' ? payload.provider : 'unknown',
      model: typeof payload.model === 'string' ? payload.model : null,
      usedContextSummary: (payload.usedContextSummary as CompanionUsedContextSummary) ?? {
        includedPeriodHistory: false,
        includedDailyLogs: false,
        includedProfile: false,
      },
      disclaimer:
        typeof payload.disclaimer === 'string' ? payload.disclaimer : '',
    }
  }

  const rawCode = typeof payload.code === 'string' ? payload.code : 'UNKNOWN'
  const mappedCode =
    rawCode === 'UNAUTHORIZED' ||
    rawCode === 'AUTH_NOT_CONFIGURED' ||
    rawCode === 'PROVIDER_NOT_CONFIGURED' ||
    rawCode === 'RATE_LIMITED' ||
    rawCode === 'VALIDATION_ERROR' ||
    rawCode === 'PROVIDER_ERROR'
      ? rawCode
      : 'UNKNOWN'

  return {
    ok: false,
    code: mappedCode,
    message:
      typeof payload.message === 'string'
        ? payload.message
        : `Request failed (HTTP ${response.status}).`,
    safetyNotice:
      (payload.safetyNotice as CompanionSafetyNotice | null | undefined) ?? null,
  }
}
