export type AIProviderName = 'none' | 'openai-compatible' | 'gemini'

export type AppConfig = {
  port: number
  allowedOrigins: string[]
  provider: AIProviderName
  apiKey: string | null
  model: string | null
  baseUrl: string
  timeoutMs: number
  rateLimitMaxRequests: number
  rateLimitWindowMs: number
  maxBodyBytes: number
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
    .map((origin) => origin.trim())
    .filter((origin) => origin.length > 0)

  const baseUrl = (
    env.AI_BASE_URL?.trim() || 'https://api.openai.com/v1'
  ).replace(/\/+$/, '')

  return {
    port: parsePositiveInt(env.PORT, 3001),
    allowedOrigins,
    provider,
    apiKey,
    model: rawModel ?? defaultModel,
    baseUrl,
    timeoutMs: parsePositiveInt(env.AI_TIMEOUT_MS, 20000, 1000),
    rateLimitMaxRequests: parsePositiveInt(env.RATE_LIMIT_MAX_REQUESTS, 20),
    rateLimitWindowMs: parsePositiveInt(env.RATE_LIMIT_WINDOW_MS, 60000, 1000),
    maxBodyBytes: 32 * 1024, // 32 KB strict request limit
  }
}
