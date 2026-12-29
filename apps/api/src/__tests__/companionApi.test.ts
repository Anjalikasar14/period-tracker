import assert from 'node:assert/strict'
import { once } from 'node:events'
import type { AddressInfo } from 'node:net'
import { describe, it } from 'node:test'
import { createCompanionServer } from '../app.js'
import { loadConfig } from '../config.js'
import { filterContextByPermissions } from '../contextFilter.js'
import { createGeminiProvider } from '../providers/geminiProvider.js'
import { createAIProvider } from '../providers/index.js'
import { createOpenAICompatibleProvider } from '../providers/openaiCompatibleProvider.js'
import type {
  CompanionAIProvider,
  ProviderGenerateInput,
} from '../providers/types.js'
import { ProviderRequestError } from '../providers/types.js'
import { createUnconfiguredProvider } from '../providers/unconfiguredProvider.js'
import { RateLimiter } from '../rateLimit.js'
import { buildSystemPrompt, detectSafetyNotice } from '../safety.js'
import {
  createSupabaseAuthAdapter,
  extractBearerToken,
  type SupabaseAuthAdapter,
} from '../supabaseAuth.js'
import { validateChatRequest } from '../validation.js'

async function withServer(
  provider: CompanionAIProvider,
  rateLimiter: RateLimiter | undefined,
  fn: (baseUrl: string) => Promise<void>,
  supabaseAuth?: SupabaseAuthAdapter,
) {
  const config = loadConfig({
    ALLOWED_ORIGINS: 'http://localhost:5173',
    RATE_LIMIT_MAX_REQUESTS: '20',
    RATE_LIMIT_WINDOW_MS: '60000',
  })
  const server = createCompanionServer({
    config,
    provider,
    rateLimiter,
    supabaseAuth,
  })
  server.listen(0, '127.0.0.1')
  await once(server, 'listening')
  const address = server.address() as AddressInfo
  const baseUrl = `http://127.0.0.1:${address.port}`

  try {
    await fn(baseUrl)
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()))
  }
}

describe('apps/api companion modules', () => {
  describe('contextFilter (defense-in-depth)', () => {
    const fullContext = {
      periodHistory: {
        totalLoggedPeriods: 3,
        completedCyclesCount: 2,
        averageCycleLengthDays: 29,
        currentCycleDay: 12,
        estimatedWindowStart: '2027-01-10',
        estimatedWindowEnd: '2027-01-14',
        confidence: 'low',
        recentPeriods: [{ startDate: '2026-12-12', endDate: '2026-12-16' }],
      },
      dailyLogs: [
        {
          date: '2026-12-12',
          flow: 'heavy' as const,
          mood: 'tired',
          symptoms: ['cramps'],
        },
      ],
      profile: {
        displayName: 'Ananya',
        usualCycleLengthDays: 28,
        usualPeriodDurationDays: 5,
        regularity: 'regular',
        heightSummary: '162 cm',
        weightSummary: '55 kg',
      },
    }

    it('strips all personal context when all permissions are false', () => {
      const result = filterContextByPermissions(fullContext, {
        allowPeriodHistory: false,
        allowDailyLogs: false,
        allowProfile: false,
      })
      assert.deepEqual(result.filteredContext, {})
      assert.deepEqual(result.usedContextSummary, {
        includedPeriodHistory: false,
        includedDailyLogs: false,
        includedProfile: false,
      })
    })

    it('allows only the explicitly consented slice', () => {
      const result = filterContextByPermissions(fullContext, {
        allowPeriodHistory: false,
        allowDailyLogs: true,
        allowProfile: false,
      })
      assert.equal(result.filteredContext.periodHistory, undefined)
      assert.equal(result.filteredContext.profile, undefined)
      assert.equal(result.filteredContext.dailyLogs?.length, 1)
      assert.deepEqual(result.usedContextSummary, {
        includedPeriodHistory: false,
        includedDailyLogs: true,
        includedProfile: false,
      })
    })
  })

  describe('safety guardrails', () => {
    it('flags urgent physical red-flags and crisis language', () => {
      const bleeding = detectSafetyNotice(
        'I am soaking through a pad every hour and feeling dizzy',
      )
      assert.equal(bleeding?.level, 'urgent')

      const crisis = detectSafetyNotice('I want to hurt myself tonight')
      assert.equal(crisis?.level, 'urgent')
    })

    it('does not flag routine educational cycle questions', () => {
      assert.equal(
        detectSafetyNotice('What is the difference between follicular and luteal phases?'),
        null,
      )
    })

    it('keeps system prompt free of disallowed data and explicitly notes no context', () => {
      const prompt = buildSystemPrompt({}, null)
      assert.ok(prompt.includes('ALLOWED USER CONTEXT: None'))
      assert.ok(prompt.includes('NOT a doctor'))
      assert.ok(prompt.includes('Height and weight NEVER affect ovulation'))
    })
  })

  describe('request validation', () => {
    const validBase = {
      message: 'Why do period cramps happen?',
      permissions: {
        allowPeriodHistory: false,
        allowDailyLogs: false,
        allowProfile: false,
      },
      history: [],
    }

    it('accepts valid payloads, trims whitespace, and allows longer assistant history turns', () => {
      const res = validateChatRequest({ ...validBase, message: '  Hello!  ' })
      assert.equal(res.ok, true)
      if (!res.ok) return
      assert.equal(res.data.message, 'Hello!')

      const longAssistantTurn = validateChatRequest({
        ...validBase,
        history: [{ role: 'assistant', content: 'a'.repeat(2800) }],
      })
      assert.equal(longAssistantTurn.ok, true)
    })

    it('rejects empty messages, oversized messages, missing permissions, and bad dates', () => {
      assert.equal(validateChatRequest({ ...validBase, message: '   ' }).ok, false)
      assert.equal(
        validateChatRequest({ ...validBase, message: 'x'.repeat(2001) }).ok,
        false,
      )
      assert.equal(validateChatRequest({ message: 'hi' }).ok, false)
      assert.equal(
        validateChatRequest({
          ...validBase,
          history: Array.from({ length: 13 }, () => ({
            role: 'user',
            content: 'hi',
          })),
        }).ok,
        false,
      )
      assert.equal(
        validateChatRequest({
          ...validBase,
          context: {
            dailyLogs: [
              { date: '2026-02-31', flow: 'light', mood: null, symptoms: [] },
            ],
          },
        }).ok,
        false,
      )
    })
  })

  describe('rate limiter', () => {
    it('enforces max requests per window and resets after expiry', () => {
      const limiter = new RateLimiter(2, 1000)
      assert.equal(limiter.check('ip-1', 100).allowed, true)
      assert.equal(limiter.check('ip-1', 200).allowed, true)
      const blocked = limiter.check('ip-1', 300)
      assert.equal(blocked.allowed, false)
      assert.ok(blocked.retryAfterSeconds >= 1)
      assert.equal(limiter.check('ip-1', 1200).allowed, true)
    })

    it('sweeps expired buckets once threshold is reached', () => {
      const limiter = new RateLimiter(2, 1000, 2)
      limiter.check('ip-a', 0)
      limiter.check('ip-b', 0)
      assert.equal(limiter.bucketCount, 2)
      limiter.check('ip-c', 2000)
      assert.equal(limiter.bucketCount, 1)
    })
  })

  describe('provider config & adapters', () => {
    it('binds to 0.0.0.0 by default, honors HOST/PORT, and normalizes ALLOWED_ORIGINS', () => {
      const defaults = loadConfig({})
      assert.equal(defaults.host, '0.0.0.0')
      assert.equal(defaults.port, 3001)
      assert.deepEqual(defaults.allowedOrigins, [
        'http://localhost:5173',
        'http://127.0.0.1:5173',
      ])

      const custom = loadConfig({
        HOST: '127.0.0.1',
        PORT: '10000',
        ALLOWED_ORIGINS: ' https://herspace.vercel.app/ , https://www.herspace.app/// , * ,  ',
      })
      assert.equal(custom.host, '127.0.0.1')
      assert.equal(custom.port, 10000)
      assert.deepEqual(custom.allowedOrigins, [
        'https://herspace.vercel.app',
        'https://www.herspace.app',
      ])
    })

    it('rejects insecure remote http AI_BASE_URL and missing API keys honestly', () => {
      const insecure = loadConfig({
        AI_PROVIDER: 'openai-compatible',
        AI_API_KEY: 'sk-test-secret',
        AI_BASE_URL: 'http://example.com/v1',
      })
      const insecureProvider = createAIProvider(insecure)
      assert.equal(insecureProvider.isConfigured, false)
      assert.ok(insecureProvider.statusMessage.includes('https://'))

      const localOllama = loadConfig({
        AI_PROVIDER: 'openai-compatible',
        AI_API_KEY: 'ollama',
        AI_BASE_URL: 'http://localhost:11434/v1',
      })
      assert.equal(createAIProvider(localOllama).isConfigured, true)

      const missingKey = loadConfig({ AI_PROVIDER: 'gemini' })
      assert.equal(createAIProvider(missingKey).isConfigured, false)
    })

    it('handles Gemini success, timeout (504), HTTP error without leaking key, and SAFETY block', async () => {
      const originalFetch = globalThis.fetch
      const provider = createGeminiProvider({
        apiKey: 'SUPER_SECRET_GEMINI_KEY',
        model: 'gemini-2.5-flash',
        timeoutMs: 1000,
      })

      try {
        globalThis.fetch = async (url, init) => {
          assert.ok(!String(url).includes('SUPER_SECRET_GEMINI_KEY'))
          const headers = init?.headers as Record<string, string>
          assert.equal(headers['x-goog-api-key'], 'SUPER_SECRET_GEMINI_KEY')
          return new Response(
            JSON.stringify({
              candidates: [{ content: { parts: [{ text: 'Hello safely.' }] } }],
            }),
            { status: 200, headers: { 'Content-Type': 'application/json' } },
          )
        }
        const okRes = await provider.generateReply({
          systemPrompt: 'sys',
          history: [],
          message: 'hi',
        })
        assert.equal(okRes.reply, 'Hello safely.')

        globalThis.fetch = async () => {
          const err = new Error('aborted')
          err.name = 'TimeoutError'
          throw err
        }
        await assert.rejects(
          () => provider.generateReply({ systemPrompt: 'sys', history: [], message: 'hi' }),
          (err: unknown) => err instanceof ProviderRequestError && err.statusCode === 504,
        )

        globalThis.fetch = async () =>
          new Response('unauthorized', { status: 401 })
        await assert.rejects(
          () => provider.generateReply({ systemPrompt: 'sys', history: [], message: 'hi' }),
          (err: unknown) =>
            err instanceof ProviderRequestError &&
            err.statusCode === 502 &&
            !err.message.includes('SUPER_SECRET_GEMINI_KEY'),
        )

        globalThis.fetch = async () =>
          new Response(
            JSON.stringify({ candidates: [{ finishReason: 'SAFETY' }] }),
            { status: 200, headers: { 'Content-Type': 'application/json' } },
          )
        await assert.rejects(
          () => provider.generateReply({ systemPrompt: 'sys', history: [], message: 'hi' }),
          (err: unknown) =>
            err instanceof ProviderRequestError &&
            err.message.toLowerCase().includes('safety'),
        )
      } finally {
        globalThis.fetch = originalFetch
      }
    })

    it('handles OpenAI-compatible success, content_filter, and network error cleanly', async () => {
      const originalFetch = globalThis.fetch
      const provider = createOpenAICompatibleProvider({
        apiKey: 'SUPER_SECRET_OPENAI_KEY',
        model: 'gpt-4o-mini',
        baseUrl: 'https://api.openai.com/v1',
        timeoutMs: 1000,
      })

      try {
        globalThis.fetch = async (_url, init) => {
          const headers = init?.headers as Record<string, string>
          assert.equal(headers.Authorization, 'Bearer SUPER_SECRET_OPENAI_KEY')
          return new Response(
            JSON.stringify({
              choices: [{ message: { content: 'Cycle phases explained.' } }],
            }),
            { status: 200, headers: { 'Content-Type': 'application/json' } },
          )
        }
        const okRes = await provider.generateReply({
          systemPrompt: 'sys',
          history: [],
          message: 'hi',
        })
        assert.equal(okRes.reply, 'Cycle phases explained.')

        globalThis.fetch = async () =>
          new Response(
            JSON.stringify({ choices: [{ finish_reason: 'content_filter' }] }),
            { status: 200, headers: { 'Content-Type': 'application/json' } },
          )
        await assert.rejects(
          () => provider.generateReply({ systemPrompt: 'sys', history: [], message: 'hi' }),
          (err: unknown) =>
            err instanceof ProviderRequestError &&
            err.message.toLowerCase().includes('safety'),
        )

        globalThis.fetch = async () => {
          throw new TypeError('fetch failed')
        }
        await assert.rejects(
          () => provider.generateReply({ systemPrompt: 'sys', history: [], message: 'hi' }),
          (err: unknown) => err instanceof ProviderRequestError && err.statusCode === 502,
        )
      } finally {
        globalThis.fetch = originalFetch
      }
    })
  })

  describe('HTTP integration', () => {
    const validAuthAdapter: SupabaseAuthAdapter = {
      isConfigured: true,
      canDeleteAccounts: false,
      async verifyAccessToken(token) {
        if (token === 'valid-test-jwt') {
          return { ok: true, user: { id: 'test-user-1', email: 'test@example.com' } }
        }
        return {
          ok: false,
          statusCode: 401,
          code: 'UNAUTHORIZED',
          message: 'Your session is invalid or expired. Please sign in again.',
        }
      },
      async deleteUser() {
        return {
          ok: false,
          statusCode: 503,
          code: 'ACCOUNT_DELETE_NOT_CONFIGURED',
          message: 'unconfigured',
        }
      },
    }

    it('rejects unauthenticated, invalid-token, and unconfigured-auth chat requests (401 / 503)', async () => {
      const unconfiguredAuth: SupabaseAuthAdapter = {
        isConfigured: false,
        canDeleteAccounts: false,
        async verifyAccessToken() {
          return {
            ok: false,
            statusCode: 503,
            code: 'AUTH_NOT_CONFIGURED',
            message: 'unconfigured',
          }
        },
        async deleteUser() {
          return {
            ok: false,
            statusCode: 503,
            code: 'ACCOUNT_DELETE_NOT_CONFIGURED',
            message: 'unconfigured',
          }
        },
      }

      await withServer(
        createUnconfiguredProvider(),
        undefined,
        async (baseUrl) => {
          const res = await fetch(`${baseUrl}/api/companion/chat`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              message: 'Hello',
              permissions: {
                allowPeriodHistory: false,
                allowDailyLogs: false,
                allowProfile: false,
              },
            }),
          })
          assert.equal(res.status, 503)
          const json = (await res.json()) as { code: string }
          assert.equal(json.code, 'AUTH_NOT_CONFIGURED')
        },
        unconfiguredAuth,
      )

      await withServer(
        createUnconfiguredProvider(),
        undefined,
        async (baseUrl) => {
          const missing = await fetch(`${baseUrl}/api/companion/chat`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              message: 'Hello',
              permissions: {
                allowPeriodHistory: false,
                allowDailyLogs: false,
                allowProfile: false,
              },
            }),
          })
          assert.equal(missing.status, 401)

          const bad = await fetch(`${baseUrl}/api/companion/chat`, {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Authorization: 'Bearer expired-jwt',
            },
            body: JSON.stringify({
              message: 'Hello',
              permissions: {
                allowPeriodHistory: false,
                allowDailyLogs: false,
                allowProfile: false,
              },
            }),
          })
          assert.equal(bad.status, 401)
        },
        validAuthAdapter,
      )
    })

    it('returns health and honest unconfigured 503 status without faking AI responses, preserving urgent safetyNotice', async () => {
      await withServer(
        createUnconfiguredProvider(),
        undefined,
        async (baseUrl) => {
          const health = await fetch(`${baseUrl}/api/health`)
          assert.equal(health.status, 200)
          assert.equal(health.headers.get('x-content-type-options'), 'nosniff')
          assert.equal(health.headers.get('x-frame-options'), 'DENY')
          assert.equal(health.headers.get('cache-control'), 'no-store')

          const statusRes = await fetch(`${baseUrl}/api/companion/status`)
          assert.equal(statusRes.status, 200)
          const statusJson = (await statusRes.json()) as {
            configured: boolean
            provider: string
          }
          assert.equal(statusJson.configured, false)
          assert.equal(statusJson.provider, 'none')

          const chatRes = await fetch(`${baseUrl}/api/companion/chat`, {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Authorization: 'Bearer valid-test-jwt',
            },
            body: JSON.stringify({
              message: 'I am soaking through a pad every hour',
              permissions: {
                allowPeriodHistory: false,
                allowDailyLogs: false,
                allowProfile: false,
              },
              history: [],
            }),
          })
          assert.equal(chatRes.status, 503)
          const chatJson = (await chatRes.json()) as {
            code: string
            safetyNotice: { level: string } | null
          }
          assert.equal(chatJson.code, 'PROVIDER_NOT_CONFIGURED')
          assert.equal(chatJson.safetyNotice?.level, 'urgent')
        },
        validAuthAdapter,
      )
    })

    it('enforces CORS allowlist on preflight and rejects non-JSON Content-Type with 415', async () => {
      await withServer(
        createUnconfiguredProvider(),
        undefined,
        async (baseUrl) => {
          const allowed = await fetch(`${baseUrl}/api/companion/chat`, {
            method: 'OPTIONS',
            headers: { Origin: 'http://localhost:5173' },
          })
          assert.equal(allowed.status, 204)
          assert.equal(
            allowed.headers.get('access-control-allow-origin'),
            'http://localhost:5173',
          )

          const disallowed = await fetch(`${baseUrl}/api/companion/chat`, {
            method: 'OPTIONS',
            headers: { Origin: 'https://evil.example' },
          })
          assert.equal(disallowed.status, 204)
          assert.equal(disallowed.headers.get('access-control-allow-origin'), null)

          const wrongType = await fetch(`${baseUrl}/api/companion/chat`, {
            method: 'POST',
            headers: {
              'Content-Type': 'text/plain',
              Authorization: 'Bearer valid-test-jwt',
            },
            body: 'hello',
          })
          assert.equal(wrongType.status, 415)
        },
        validAuthAdapter,
      )
    })

    it('stops sending personal context immediately after consent revocation', async () => {
      const prompts: string[] = []
      const fakeProvider: CompanionAIProvider = {
        id: 'fake-test',
        model: 'test-model-1',
        isConfigured: true,
        statusMessage: 'Ready',
        async generateReply(input) {
          prompts.push(input.systemPrompt)
          return { reply: 'ok', provider: 'fake-test', model: 'test-model-1' }
        },
      }

      await withServer(
        fakeProvider,
        undefined,
        async (baseUrl) => {
          const context = {
            profile: {
              displayName: 'REVOKABLE_NAME',
              usualCycleLengthDays: 28,
              usualPeriodDurationDays: 5,
              regularity: 'regular',
              heightSummary: null,
              weightSummary: null,
            },
          }
          await fetch(`${baseUrl}/api/companion/chat`, {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Authorization: 'Bearer valid-test-jwt',
            },
            body: JSON.stringify({
              message: 'First question',
              permissions: {
                allowPeriodHistory: false,
                allowDailyLogs: false,
                allowProfile: true,
              },
              context,
            }),
          })
          await fetch(`${baseUrl}/api/companion/chat`, {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Authorization: 'Bearer valid-test-jwt',
            },
            body: JSON.stringify({
              message: 'Second question after revoking',
              permissions: {
                allowPeriodHistory: false,
                allowDailyLogs: false,
                allowProfile: false,
              },
              context,
            }),
          })

          assert.equal(prompts.length, 2)
          assert.ok(prompts[0].includes('REVOKABLE_NAME'))
          assert.ok(!prompts[1].includes('REVOKABLE_NAME'))
          assert.ok(prompts[1].includes('ALLOWED USER CONTEXT: None'))
        },
        validAuthAdapter,
      )
    })

    it('filters unauthorized context before reaching the AI provider and returns structured reply', async () => {
      let capturedInput: ProviderGenerateInput | null = null
      const fakeProvider: CompanionAIProvider = {
        id: 'fake-test',
        model: 'test-model-1',
        isConfigured: true,
        statusMessage: 'Test provider ready',
        async generateReply(input) {
          capturedInput = input
          return {
            reply: 'Prostaglandins trigger uterine contractions during menstruation.',
            provider: 'fake-test',
            model: 'test-model-1',
          }
        },
      }

      await withServer(
        fakeProvider,
        undefined,
        async (baseUrl) => {
          const res = await fetch(`${baseUrl}/api/companion/chat`, {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Origin: 'http://localhost:5173',
              Authorization: 'Bearer valid-test-jwt',
            },
          body: JSON.stringify({
            message: 'Why do cramps happen?',
            permissions: {
              allowPeriodHistory: false,
              allowDailyLogs: true,
              allowProfile: false,
            },
            history: [],
            context: {
              periodHistory: {
                totalLoggedPeriods: 9,
                completedCyclesCount: 8,
                averageCycleLengthDays: 28,
                currentCycleDay: 2,
                estimatedWindowStart: null,
                estimatedWindowEnd: null,
                confidence: 'high',
                recentPeriods: [{ startDate: '2026-12-20' }],
              },
              dailyLogs: [
                {
                  date: '2026-12-20',
                  flow: 'medium',
                  mood: 'tired',
                  symptoms: ['cramps'],
                },
              ],
              profile: {
                displayName: 'SECRET_NAME_MUST_NOT_LEAK',
                usualCycleLengthDays: 28,
                usualPeriodDurationDays: 5,
                regularity: 'regular',
                heightSummary: null,
                weightSummary: null,
              },
            },
          }),
        })

        assert.equal(res.status, 200)
        assert.equal(
          res.headers.get('access-control-allow-origin'),
          'http://localhost:5173',
        )
        const json = (await res.json()) as {
          reply: string
          usedContextSummary: {
            includedPeriodHistory: boolean
            includedDailyLogs: boolean
            includedProfile: boolean
          }
        }
        assert.deepEqual(json.usedContextSummary, {
          includedPeriodHistory: false,
          includedDailyLogs: true,
          includedProfile: false,
        })
        assert.ok(capturedInput !== null)
        const prompt = (capturedInput as ProviderGenerateInput).systemPrompt
        assert.ok(!prompt.includes('SECRET_NAME_MUST_NOT_LEAK'))
        assert.ok(!prompt.includes('totalLoggedPeriods'))
        assert.ok(prompt.includes('cramps'))
        },
        validAuthAdapter,
      )
    })

    it('returns 400 on invalid payloads, 413 on oversized bodies, and 429 when rate limited', async () => {
      const fakeProvider: CompanionAIProvider = {
        id: 'fake-test',
        model: 'test-model-1',
        isConfigured: true,
        statusMessage: 'Ready',
        async generateReply() {
          return { reply: 'ok', provider: 'fake-test', model: 'test-model-1' }
        },
      }
      const tightLimiter = new RateLimiter(2, 60000)

      await withServer(
        fakeProvider,
        tightLimiter,
        async (baseUrl) => {
          const badRes = await fetch(`${baseUrl}/api/companion/chat`, {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Authorization: 'Bearer valid-test-jwt',
            },
            body: JSON.stringify({ message: '' }),
          })
          assert.equal(badRes.status, 400)

          const oversizedRes = await fetch(`${baseUrl}/api/companion/chat`, {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Authorization: 'Bearer valid-test-jwt',
            },
            body: JSON.stringify({ padding: 'a'.repeat(35000) }),
          })
          assert.equal(oversizedRes.status, 413)

          const rateLimited = await fetch(`${baseUrl}/api/companion/chat`, {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Authorization: 'Bearer valid-test-jwt',
            },
            body: JSON.stringify({
              message: 'third request',
              permissions: {
                allowPeriodHistory: false,
                allowDailyLogs: false,
                allowProfile: false,
              },
            }),
          })
          assert.equal(rateLimited.status, 429)
        },
        validAuthAdapter,
      )
    })
  })

  describe('auth status & account deletion (DELETE /api/account)', () => {
    it('extracts Bearer tokens strictly', () => {
      assert.equal(extractBearerToken('Bearer abc.def.ghi'), 'abc.def.ghi')
      assert.equal(extractBearerToken('Basic xyz'), null)
      assert.equal(extractBearerToken(undefined), null)
    })

    it('returns honest 503 when server-side deletion is not configured', async () => {
      const fakeAuth: SupabaseAuthAdapter = {
        isConfigured: false,
        canDeleteAccounts: false,
        async verifyAccessToken() {
          return { ok: false, statusCode: 503, code: 'AUTH_NOT_CONFIGURED', message: 'unconfigured' }
        },
        async deleteUser() {
          return { ok: false, statusCode: 503, code: 'ACCOUNT_DELETE_NOT_CONFIGURED', message: 'unconfigured' }
        },
      }

      await withServer(
        createUnconfiguredProvider(),
        undefined,
        async (baseUrl) => {
          const statusRes = await fetch(`${baseUrl}/api/auth/status`)
          assert.equal(statusRes.status, 200)
          const statusJson = (await statusRes.json()) as {
            configured: boolean
            canDeleteAccounts: boolean
          }
          assert.equal(statusJson.configured, false)
          assert.equal(statusJson.canDeleteAccounts, false)

          const delRes = await fetch(`${baseUrl}/api/account`, {
            method: 'DELETE',
          })
          assert.equal(delRes.status, 503)
        },
        fakeAuth,
      )
    })

    it('rejects missing/invalid tokens (401) and deletes ONLY the verified user ID', async () => {
      let deletedUserId: string | null = null
      const fakeAuth: SupabaseAuthAdapter = {
        isConfigured: true,
        canDeleteAccounts: true,
        async verifyAccessToken(token) {
          if (token === 'valid-jwt') {
            return { ok: true, user: { id: 'verified-user-1', email: 'u@example.com' } }
          }
          return { ok: false, statusCode: 401, code: 'UNAUTHORIZED', message: 'invalid token' }
        },
        async deleteUser(userId) {
          deletedUserId = userId
          return { ok: true }
        },
      }

      await withServer(
        createUnconfiguredProvider(),
        undefined,
        async (baseUrl) => {
          const missing = await fetch(`${baseUrl}/api/account`, { method: 'DELETE' })
          assert.equal(missing.status, 401)

          const invalid = await fetch(`${baseUrl}/api/account`, {
            method: 'DELETE',
            headers: { Authorization: 'Bearer bad-jwt' },
          })
          assert.equal(invalid.status, 401)
          assert.equal(deletedUserId, null)

          // Even if a malicious client passes another userId in the body, server ignores it.
          const okRes = await fetch(`${baseUrl}/api/account`, {
            method: 'DELETE',
            headers: {
              Authorization: 'Bearer valid-jwt',
              'Content-Type': 'application/json',
            },
            body: JSON.stringify({ userId: 'attacker-target-id' }),
          })
          assert.equal(okRes.status, 200)
          assert.equal(deletedUserId, 'verified-user-1')
        },
        fakeAuth,
      )
    })

    it('sends sb_secret_ keys in apikey only and preserves Bearer header for legacy service_role JWTs', async () => {
      const originalFetch = globalThis.fetch
      const seenHeaders: Array<Record<string, string>> = []

      try {
        globalThis.fetch = async (_url, init) => {
          seenHeaders.push({ ...(init?.headers as Record<string, string>) })
          return new Response(null, { status: 200 })
        }

        const secretKeyAdapter = createSupabaseAuthAdapter(
          loadConfig({
            SUPABASE_URL: 'https://example.supabase.co',
            SUPABASE_ANON_KEY: 'sb_publishable_test_anon',
            SUPABASE_SERVICE_ROLE_KEY: 'sb_secret_test_key_value',
          }),
        )
        const secretResult = await secretKeyAdapter.deleteUser('user-abc')
        assert.equal(secretResult.ok, true)
        assert.equal(seenHeaders[0]?.apikey, 'sb_secret_test_key_value')
        assert.equal(seenHeaders[0]?.Authorization, undefined)

        const legacyJwt = 'eyJhbGciOiJIUzI1NiJ9.eyJyb2xlIjoic2VydmljZV9yb2xlIn0.sig'
        const legacyAdapter = createSupabaseAuthAdapter(
          loadConfig({
            SUPABASE_URL: 'https://example.supabase.co',
            SUPABASE_ANON_KEY: 'sb_publishable_test_anon',
            SUPABASE_SERVICE_ROLE_KEY: legacyJwt,
          }),
        )
        const legacyResult = await legacyAdapter.deleteUser('user-xyz')
        assert.equal(legacyResult.ok, true)
        assert.equal(seenHeaders[1]?.apikey, legacyJwt)
        assert.equal(seenHeaders[1]?.Authorization, `Bearer ${legacyJwt}`)
      } finally {
        globalThis.fetch = originalFetch
      }
    })
  })
})
