import http from 'node:http'
import type { AppConfig } from './config.js'
import { filterContextByPermissions } from './contextFilter.js'
import type { CompanionAIProvider } from './providers/types.js'
import {
  ProviderNotConfiguredError,
  ProviderRequestError,
} from './providers/types.js'
import { RateLimiter } from './rateLimit.js'
import {
  COMPANION_DISCLAIMER,
  buildSystemPrompt,
  detectSafetyNotice,
} from './safety.js'
import type {
  CompanionChatSuccessResponse,
  CompanionStatusResponse,
} from './types.js'
import {
  createSupabaseAuthAdapter,
  extractBearerToken,
  type SupabaseAuthAdapter,
} from './supabaseAuth.js'
import { validateChatRequest } from './validation.js'

export type CompanionAppDependencies = {
  config: AppConfig
  provider: CompanionAIProvider
  rateLimiter?: RateLimiter
  supabaseAuth?: SupabaseAuthAdapter
}

function setSecurityHeaders(res: http.ServerResponse) {
  res.setHeader('X-Content-Type-Options', 'nosniff')
  res.setHeader('X-Frame-Options', 'DENY')
  res.setHeader('Cross-Origin-Resource-Policy', 'same-origin')
  res.setHeader('Referrer-Policy', 'no-referrer')
  res.setHeader('Cache-Control', 'no-store')
}

function applyCorsHeaders(
  req: http.IncomingMessage,
  res: http.ServerResponse,
  allowedOrigins: readonly string[],
) {
  const origin = req.headers.origin
  if (!origin) return

  if (allowedOrigins.includes(origin)) {
    res.setHeader('Access-Control-Allow-Origin', origin)
    res.setHeader('Vary', 'Origin')
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, DELETE, OPTIONS')
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization')
    res.setHeader('Access-Control-Max-Age', '600')
  }
}

function sendJson(
  res: http.ServerResponse,
  statusCode: number,
  payload: unknown,
) {
  setSecurityHeaders(res)
  res.writeHead(statusCode, { 'Content-Type': 'application/json; charset=utf-8' })
  res.end(JSON.stringify(payload))
}

class PayloadTooLargeError extends Error {
  constructor() {
    super('Request body exceeds maximum allowed size.')
    this.name = 'PayloadTooLargeError'
  }
}

async function readJsonBody(
  req: http.IncomingMessage,
  maxBytes: number,
): Promise<unknown> {
  const chunks: Buffer[] = []
  let totalBytes = 0

  for await (const chunk of req) {
    const buffer = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk)
    totalBytes += buffer.length
    if (totalBytes > maxBytes) {
      throw new PayloadTooLargeError()
    }
    chunks.push(buffer)
  }

  const rawText = Buffer.concat(chunks).toString('utf8').trim()
  if (rawText === '') {
    throw new SyntaxError('Empty JSON body')
  }

  return JSON.parse(rawText)
}

function getClientIp(req: http.IncomingMessage): string {
  return req.socket.remoteAddress ?? 'unknown'
}

/**
 * Creates a modular HTTP request listener for the Period Tracker API.
 * Never logs personal health data, messages, or API keys.
 */
export function createCompanionServer(deps: CompanionAppDependencies): http.Server {
  const rateLimiter =
    deps.rateLimiter ??
    new RateLimiter(
      deps.config.rateLimitMaxRequests,
      deps.config.rateLimitWindowMs,
    )
  const supabaseAuth =
    deps.supabaseAuth ?? createSupabaseAuthAdapter(deps.config)

  return http.createServer(async (req, res) => {
    applyCorsHeaders(req, res, deps.config.allowedOrigins)

    const method = req.method ?? 'GET'
    const url = new URL(req.url ?? '/', 'http://localhost')
    const pathname = url.pathname

    if (method === 'OPTIONS') {
      setSecurityHeaders(res)
      res.writeHead(204)
      res.end()
      return
    }

    if (method === 'GET' && pathname === '/api/health') {
      sendJson(res, 200, {
        status: 'ok',
        service: 'herspace-api',
      })
      return
    }

    if (method === 'GET' && pathname === '/api/auth/status') {
      sendJson(res, 200, {
        configured: supabaseAuth.isConfigured,
        canDeleteAccounts: supabaseAuth.canDeleteAccounts,
      })
      return
    }

    if (method === 'DELETE' && pathname === '/api/account') {
      const rateResult = rateLimiter.check(getClientIp(req))
      if (!rateResult.allowed) {
        res.setHeader('Retry-After', String(rateResult.retryAfterSeconds))
        sendJson(res, 429, {
          code: 'RATE_LIMITED',
          message: `Too many requests. Please wait ${rateResult.retryAfterSeconds}s before trying again.`,
        })
        return
      }

      if (!supabaseAuth.canDeleteAccounts) {
        sendJson(res, 503, {
          code: 'ACCOUNT_DELETE_NOT_CONFIGURED',
          message:
            'Server-side account deletion is not configured yet. Set SUPABASE_URL, SUPABASE_ANON_KEY, and SUPABASE_SERVICE_ROLE_KEY in apps/api/.env.',
        })
        return
      }

      const token = extractBearerToken(req.headers.authorization)
      if (!token) {
        sendJson(res, 401, {
          code: 'UNAUTHORIZED',
          message: 'Please sign in before deleting your account.',
        })
        return
      }

      // Always verify identity server-side — never trust a client-supplied user_id.
      const verified = await supabaseAuth.verifyAccessToken(token)
      if (!verified.ok) {
        sendJson(res, verified.statusCode, {
          code: verified.code,
          message: verified.message,
        })
        return
      }

      const deletion = await supabaseAuth.deleteUser(verified.user.id)
      if (!deletion.ok) {
        sendJson(res, deletion.statusCode, {
          code: deletion.code,
          message: deletion.message,
        })
        return
      }

      sendJson(res, 200, { deleted: true })
      return
    }

    if (method === 'GET' && pathname === '/api/companion/status') {
      const status: CompanionStatusResponse = {
        configured: deps.provider.isConfigured,
        provider: deps.provider.id,
        model: deps.provider.model,
        message: deps.provider.statusMessage,
      }
      sendJson(res, 200, status)
      return
    }

    if (method === 'POST' && pathname === '/api/companion/chat') {
      const rateResult = rateLimiter.check(getClientIp(req))
      if (!rateResult.allowed) {
        res.setHeader('Retry-After', String(rateResult.retryAfterSeconds))
        sendJson(res, 429, {
          code: 'RATE_LIMITED',
          message: `Too many requests. Please wait ${rateResult.retryAfterSeconds}s before trying again.`,
        })
        return
      }

      if (!supabaseAuth.isConfigured) {
        sendJson(res, 503, {
          code: 'AUTH_NOT_CONFIGURED',
          message:
            'Authentication is not configured on the server yet. Set SUPABASE_URL and SUPABASE_ANON_KEY in apps/api/.env.',
        })
        return
      }

      const token = extractBearerToken(req.headers.authorization)
      if (!token) {
        sendJson(res, 401, {
          code: 'UNAUTHORIZED',
          message: 'Please sign in before using Ask AI.',
        })
        return
      }

      const verified = await supabaseAuth.verifyAccessToken(token)
      if (!verified.ok) {
        sendJson(res, verified.statusCode, {
          code: verified.code,
          message: verified.message,
        })
        return
      }

      const contentType = req.headers['content-type']
      if (
        contentType &&
        !contentType.toLowerCase().includes('application/json')
      ) {
        sendJson(res, 415, {
          code: 'UNSUPPORTED_MEDIA_TYPE',
          message: 'Content-Type must be application/json.',
        })
        return
      }

      const declaredLength = Number(req.headers['content-length'])
      if (
        Number.isFinite(declaredLength) &&
        declaredLength > deps.config.maxBodyBytes
      ) {
        sendJson(res, 413, {
          code: 'PAYLOAD_TOO_LARGE',
          message: 'Request body is too large.',
        })
        return
      }

      let body: unknown
      try {
        body = await readJsonBody(req, deps.config.maxBodyBytes)
      } catch (error) {
        if (error instanceof PayloadTooLargeError) {
          sendJson(res, 413, {
            code: 'PAYLOAD_TOO_LARGE',
            message: 'Request body is too large.',
          })
          return
        }
        sendJson(res, 400, {
          code: 'INVALID_JSON',
          message: 'Request body must be valid JSON.',
        })
        return
      }

      const validated = validateChatRequest(body)
      if (!validated.ok) {
        sendJson(res, 400, {
          code: 'VALIDATION_ERROR',
          message: validated.message,
        })
        return
      }

      // Defense-in-depth: independently filter context using explicit consent flags.
      const { filteredContext, usedContextSummary } =
        filterContextByPermissions(
          validated.data.context,
          validated.data.permissions,
        )

      const safetyNotice = detectSafetyNotice(validated.data.message)
      const systemPrompt = buildSystemPrompt(filteredContext, safetyNotice)

      try {
        const result = await deps.provider.generateReply({
          systemPrompt,
          history: validated.data.history,
          message: validated.data.message,
        })

        const payload: CompanionChatSuccessResponse = {
          reply: result.reply,
          safetyNotice,
          provider: result.provider,
          model: result.model,
          usedContextSummary,
          disclaimer: COMPANION_DISCLAIMER,
        }
        sendJson(res, 200, payload)
      } catch (error) {
        if (error instanceof ProviderNotConfiguredError) {
          sendJson(res, 503, {
            code: 'PROVIDER_NOT_CONFIGURED',
            configured: false,
            safetyNotice,
            message: error.message,
            disclaimer: COMPANION_DISCLAIMER,
          })
          return
        }

        if (error instanceof ProviderRequestError) {
          sendJson(res, error.statusCode, {
            code: 'PROVIDER_ERROR',
            safetyNotice,
            message: error.message,
          })
          return
        }

        sendJson(res, 500, {
          code: 'INTERNAL_ERROR',
          safetyNotice,
          message: 'Unexpected server error while generating a reply.',
        })
      }
      return
    }

    sendJson(res, 404, {
      code: 'NOT_FOUND',
      message: 'Endpoint not found.',
    })
  })
}
