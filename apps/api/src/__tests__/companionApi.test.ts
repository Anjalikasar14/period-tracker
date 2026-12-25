import assert from 'node:assert/strict'
import { once } from 'node:events'
import type { AddressInfo } from 'node:net'
import { describe, it } from 'node:test'
import { createCompanionServer } from '../app.js'
import { loadConfig } from '../config.js'
import { filterContextByPermissions } from '../contextFilter.js'
import type {
  CompanionAIProvider,
  ProviderGenerateInput,
} from '../providers/types.js'
import { createUnconfiguredProvider } from '../providers/unconfiguredProvider.js'
import { RateLimiter } from '../rateLimit.js'
import { buildSystemPrompt, detectSafetyNotice } from '../safety.js'
import { validateChatRequest } from '../validation.js'

async function withServer(
  provider: CompanionAIProvider,
  rateLimiter: RateLimiter | undefined,
  fn: (baseUrl: string) => Promise<void>,
) {
  const config = loadConfig({
    ALLOWED_ORIGINS: 'http://localhost:5173',
    RATE_LIMIT_MAX_REQUESTS: '20',
    RATE_LIMIT_WINDOW_MS: '60000',
  })
  const server = createCompanionServer({ config, provider, rateLimiter })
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

    it('accepts valid payloads and trims whitespace', () => {
      const res = validateChatRequest({ ...validBase, message: '  Hello!  ' })
      assert.equal(res.ok, true)
      if (!res.ok) return
      assert.equal(res.data.message, 'Hello!')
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
  })

  describe('HTTP integration', () => {
    it('returns health and honest unconfigured 503 status without faking AI responses', async () => {
      await withServer(createUnconfiguredProvider(), undefined, async (baseUrl) => {
        const health = await fetch(`${baseUrl}/api/health`)
        assert.equal(health.status, 200)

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
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            message: 'What happens during ovulation?',
            permissions: {
              allowPeriodHistory: false,
              allowDailyLogs: false,
              allowProfile: false,
            },
            history: [],
          }),
        })
        assert.equal(chatRes.status, 503)
        const chatJson = (await chatRes.json()) as { code: string }
        assert.equal(chatJson.code, 'PROVIDER_NOT_CONFIGURED')
      })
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

      await withServer(fakeProvider, undefined, async (baseUrl) => {
        const res = await fetch(`${baseUrl}/api/companion/chat`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Origin: 'http://localhost:5173',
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
      })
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

      await withServer(fakeProvider, tightLimiter, async (baseUrl) => {
        const badRes = await fetch(`${baseUrl}/api/companion/chat`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ message: '' }),
        })
        assert.equal(badRes.status, 400)

        const oversizedRes = await fetch(`${baseUrl}/api/companion/chat`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ padding: 'a'.repeat(35000) }),
        })
        assert.equal(oversizedRes.status, 413)

        const rateLimited = await fetch(`${baseUrl}/api/companion/chat`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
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
      })
    })
  })
})
