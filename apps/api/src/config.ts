export type AIProviderName = 'none' | 'openai-compatible' | 'gemini'

export type AppConfig = {
  host: string
  port: number
  allowedOrigins: string[]
  provider: AIProviderName
  apiKey: string | null
  model: string | null
  baseUrl: string
  baseUrlError: string | null
  timeoutMs: number
  rateLimitMaxRequests: number
  rateLimitWindowMs: number
  maxBodyBytes: number
  supabaseUrl: string | null
  supabaseAnonKey: string | null
  supabaseServiceRoleKey: string | null
  supabaseUrlError: string | null
}

function parsePositiveInt(
  raw: string | undefined,
  fallback: number,
  min = 1,
): number {
  if (!raw || raw.trim() === '') return fallback
  const num = Number(raw)
  if (!Number.isInteger(num) || num < min) return fallback
  return num
}

function parseProvider(raw: string | undefined): AIProviderName {
  const normalized = raw?.trim().toLowerCase()
  if (normalized === 'gemini') return 'gemini'
  if (
    normalized === 'openai-compatible' ||
    normalized === 'openai'
  ) {
    return 'openai-compatible'
  }
  return 'none'
}

function validateBaseUrl(rawUrl: string): {
  baseUrl: string
  error: string | null
} {
  let parsed: URL
  try {
    parsed = new URL(rawUrl)
  } catch {
    return {
      baseUrl: rawUrl,
      error: 'AI_BASE_URL is not a valid URL. Use https:// (or http://localhost for local models).',
    }
  }

  const isLocalHost =
    parsed.hostname === 'localhost' ||
    parsed.hostname === '127.0.0.1' ||
    parsed.hostname === '[::1]'

  if (parsed.protocol === 'https:' || (parsed.protocol === 'http:' && isLocalHost)) {
    return { baseUrl: rawUrl, error: null }
  }

  return {
    baseUrl: rawUrl,
    error:
      'AI_BASE_URL must use https:// for remote endpoints (plain http:// is only allowed for localhost/127.0.0.1).',
  }
}

export function loadConfig(env: NodeJS.ProcessEnv = process.env): AppConfig {
  const provider = parseProvider(env.AI_PROVIDER)
  const apiKey = env.AI_API_KEY?.trim() || null
  const rawModel = env.AI_MODEL?.trim() || null

  const defaultModel =
    provider === 'gemini'
      ? 'gemini-2.5-flash'
      : provider === 'openai-compatible'
        ? 'gpt-4o-mini'
        : null

  const allowedOrigins = (
    env.ALLOWED_ORIGINS?.trim() ||
    'http://localhost:5173,http://127.0.0.1:5173'
  )
    .split(',')
    .map((origin) => origin.trim().replace(/\/+$/, ''))
    .filter((origin) => origin.length > 0 && origin !== '*')

  const rawBaseUrl = (
    env.AI_BASE_URL?.trim() || 'https://api.openai.com/v1'
  ).replace(/\/+$/, '')
  const validatedBase =
    provider === 'openai-compatible'
      ? validateBaseUrl(rawBaseUrl)
      : { baseUrl: rawBaseUrl, error: null }

  const rawSupabaseUrl = env.SUPABASE_URL?.trim().replace(/\/+$/, '') || null
  const validatedSupabaseUrl = rawSupabaseUrl
    ? validateBaseUrl(rawSupabaseUrl)
    : { baseUrl: '', error: null }

  return {
    host: env.HOST?.trim() || '0.0.0.0',
    port: parsePositiveInt(env.PORT, 3001),
    allowedOrigins,
    provider,
    apiKey,
    model: rawModel ?? defaultModel,
    baseUrl: validatedBase.baseUrl,
    baseUrlError: validatedBase.error,
    timeoutMs: parsePositiveInt(env.AI_TIMEOUT_MS, 20000, 1000),
    rateLimitMaxRequests: parsePositiveInt(env.RATE_LIMIT_MAX_REQUESTS, 20),
    rateLimitWindowMs: parsePositiveInt(env.RATE_LIMIT_WINDOW_MS, 60000, 1000),
    maxBodyBytes: 32 * 1024, // 32 KB strict request limit
    supabaseUrl: rawSupabaseUrl ? validatedSupabaseUrl.baseUrl : null,
    supabaseAnonKey: env.SUPABASE_ANON_KEY?.trim() || null,
    supabaseServiceRoleKey: env.SUPABASE_SERVICE_ROLE_KEY?.trim() || null,
    supabaseUrlError: rawSupabaseUrl ? validatedSupabaseUrl.error : null,
  }
}
