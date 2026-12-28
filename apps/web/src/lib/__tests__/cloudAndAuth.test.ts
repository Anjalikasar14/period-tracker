import assert from 'node:assert/strict'
import { beforeEach, describe, it } from 'node:test'
import {
  clearAllCloudCycleData,
  clearAllCloudUserData,
  dailyLogToRow,
  periodToRow,
  permissionsToRow,
  profileToRow,
  pushCloudSnapshot,
  rowToDailyLog,
  rowToPeriod,
  rowToPermissions,
  rowToProfile,
} from '../cloudSync.ts'
import {
  MIGRATED_USERS_KEY,
  detectLocalMigrationCandidate,
  forgetUserLocalDataMigrated,
  hasUserMigratedLocalData,
  migrateLocalDataToCloud,
} from '../cloudMigration.ts'
import {
  clearAllOnboardingRecords,
  clearOnboardingRecord,
  consumePendingOnboardingAfterSignup,
  getOnboardingRecord,
  hasFinishedOnboarding,
  markPendingOnboardingAfterSignup,
  saveOnboardingRecord,
} from '../onboardingStorage.ts'
import { parseRoute, resolveEffectiveRoute, routeToPath } from '../routing.ts'
import { TRACKER_STORAGE_KEY, createDefaultCyclePreferences } from '../storage.ts'
import {
  getPasswordStrength,
  getSupabaseConfig,
  isValidSupabaseUrl,
  validateEmail,
  validatePassword,
} from '../supabaseClient.ts'

function createMockLocalStorage() {
  const store = new Map<string, string>()
  return {
    store,
    storage: {
      getItem: (key: string) => (store.has(key) ? store.get(key)! : null),
      setItem: (key: string, value: string) => {
        store.set(key, value)
      },
      removeItem: (key: string) => {
        store.delete(key)
      },
    },
  }
}

let mock: ReturnType<typeof createMockLocalStorage>

describe('HerSpace Auth, Cloud Sync & Local Migration', () => {
  beforeEach(() => {
    mock = createMockLocalStorage()
    Object.defineProperty(globalThis, 'window', {
      value: { localStorage: mock.storage },
      configurable: true,
      writable: true,
    })
  })

  describe('Supabase config & auth validation', () => {
    it('stays honestly unconfigured when env vars are missing or insecure remote http', () => {
      assert.equal(getSupabaseConfig({}).configured, false)
      assert.equal(
        getSupabaseConfig({
          VITE_SUPABASE_URL: 'http://example.supabase.co',
          VITE_SUPABASE_ANON_KEY: 'anon-key',
        }).configured,
        false,
      )
      assert.equal(isValidSupabaseUrl('http://localhost:54321'), true)
      assert.equal(isValidSupabaseUrl('https://abc.supabase.co'), true)
      assert.equal(
        getSupabaseConfig({
          VITE_SUPABASE_URL: 'https://abc.supabase.co/',
          VITE_SUPABASE_ANON_KEY: 'anon-key',
        }).configured,
        true,
      )
    })

    it('validates email format and password length cleanly', () => {
      assert.equal(validateEmail('user@example.com'), null)
      assert.ok(validateEmail('not-an-email') !== null)
      assert.ok(validateEmail('') !== null)
      assert.equal(validatePassword('safePass123'), null)
      assert.ok(validatePassword('short') !== null)
      assert.equal(getPasswordStrength('short').label, 'Weak')
      assert.equal(getPasswordStrength('Password1').label, 'Fair')
      assert.equal(getPasswordStrength('Strong!Pass99').label, 'Strong')
    })
  })

  describe('cloud row mapping & idempotency', () => {
    it('round-trips profile, period, daily log, and permissions faithfully', () => {
      const prefs = {
        ...createDefaultCyclePreferences(true),
        displayName: 'Ananya',
        height: { unit: 'ft-in' as const, feet: 5, inches: 4 },
        weight: { unit: 'kg' as const, value: 54 },
        usualCycleLengthDays: 29,
        usualPeriodDurationDays: 5,
        regularity: 'regular' as const,
        showOvulationEstimates: false,
      }
      assert.deepEqual(rowToProfile(profileToRow('u-1', prefs)), prefs)

      const period = {
        startDate: '2026-12-01',
        endDate: '2026-12-05',
        legacyOverallFlow: 'medium' as const,
      }
      assert.deepEqual(rowToPeriod(periodToRow('u-1', period)), period)

      const log = {
        flow: 'none' as const,
        mood: 'calm' as const,
        symptoms: ['bloating'],
      }
      assert.deepEqual(rowToDailyLog(dailyLogToRow('u-1', '2026-12-06', log)), log)

      assert.deepEqual(rowToPermissions(null), {
        allowPeriodHistory: false,
        allowDailyLogs: false,
        allowProfile: false,
      })
      const perms = {
        allowPeriodHistory: true,
        allowDailyLogs: false,
        allowProfile: true,
      }
      assert.deepEqual(rowToPermissions(permissionsToRow('u-1', perms)), perms)
    })

    it('deduplicates period records before upsert to prevent duplicates on retry', async () => {
      const originalFetch = globalThis.fetch
      let sentPeriodRows: unknown[] = []

      try {
        globalThis.fetch = async (url, init) => {
          if (String(url).includes('period_records')) {
            sentPeriodRows = JSON.parse(String(init?.body)) as unknown[]
          }
          return new Response('', { status: 201 })
        }

        const res = await pushCloudSnapshot(
          'user-123',
          'jwt-token',
          {
            periodRecords: [
              { startDate: '2026-12-01' },
              { startDate: '2026-12-01', endDate: '2026-12-05' },
            ],
            logsByDate: {},
            cyclePreferences: createDefaultCyclePreferences(false),
          },
          { url: 'https://abc.supabase.co', anonKey: 'anon', configured: true },
        )

        assert.equal(res.ok, true)
        assert.equal(sentPeriodRows.length, 1)
      } finally {
        globalThis.fetch = originalFetch
      }
    })
  })

  describe('safe local -> cloud migration', () => {
    const sampleLocalData = JSON.stringify({
      schemaVersion: 4,
      periodRecords: [{ startDate: '2026-12-01', endDate: '2026-12-05' }],
      logsByDate: {
        '2026-12-02': { flow: 'medium', mood: 'calm', symptoms: ['cramps'] },
      },
      cyclePreferences: {
        ...createDefaultCyclePreferences(false),
        displayName: 'Ananya',
      },
    })

    it('detects valid local records and preserves local data on migration failure', async () => {
      mock.store.set(TRACKER_STORAGE_KEY, sampleLocalData)
      const candidate = detectLocalMigrationCandidate('u-99', '2026-12-28')
      assert.ok(candidate !== null)
      assert.equal(candidate.periodCount, 1)
      assert.equal(candidate.dailyLogCount, 1)

      const originalFetch = globalThis.fetch
      try {
        globalThis.fetch = async () => new Response('server down', { status: 500 })
        const failed = await migrateLocalDataToCloud(
          'u-99',
          'jwt',
          candidate,
          { url: 'https://abc.supabase.co', anonKey: 'anon', configured: true },
        )
        assert.equal(failed.ok, false)
        assert.equal(hasUserMigratedLocalData('u-99'), false)
        // Local data MUST stay untouched after failure.
        assert.equal(mock.store.get(TRACKER_STORAGE_KEY), sampleLocalData)
      } finally {
        globalThis.fetch = originalFetch
      }
    })

    it('marks user migrated only after verified success and skips duplicate prompts', async () => {
      mock.store.set(TRACKER_STORAGE_KEY, sampleLocalData)
      const candidate = detectLocalMigrationCandidate('u-42', '2026-12-28')
      assert.ok(candidate !== null)

      const originalFetch = globalThis.fetch
      try {
        globalThis.fetch = async () => new Response('', { status: 201 })
        const okRes = await migrateLocalDataToCloud(
          'u-42',
          'jwt',
          candidate,
          { url: 'https://abc.supabase.co', anonKey: 'anon', configured: true },
        )
        assert.equal(okRes.ok, true)
        assert.equal(hasUserMigratedLocalData('u-42'), true)
        assert.ok(mock.store.get(MIGRATED_USERS_KEY)?.includes('u-42'))
        assert.equal(detectLocalMigrationCandidate('u-42', '2026-12-28'), null)

        // Deleting an account forgets its migration marker cleanly.
        forgetUserLocalDataMigrated('u-42')
        assert.equal(hasUserMigratedLocalData('u-42'), false)
      } finally {
        globalThis.fetch = originalFetch
      }
    })

    it('scopes cloud cycle deletion vs full cloud user reset accurately', async () => {
      const calls: { method: string; url: string }[] = []
      const originalFetch = globalThis.fetch

      try {
        globalThis.fetch = async (url, init) => {
          calls.push({ method: init?.method ?? 'GET', url: String(url) })
          return new Response(null, { status: 204 })
        }

        const cfg = {
          url: 'https://abc.supabase.co',
          anonKey: 'anon',
          configured: true as const,
        }

        // Clear cycle data ONLY deletes period_records and daily_logs.
        const cycleRes = await clearAllCloudCycleData('u-1', 'jwt', cfg)
        assert.equal(cycleRes.ok, true)
        assert.equal(calls.length, 2)
        assert.ok(calls.some((c) => c.method === 'DELETE' && c.url.includes('period_records')))
        assert.ok(calls.some((c) => c.method === 'DELETE' && c.url.includes('daily_logs')))
        assert.ok(!calls.some((c) => c.url.includes('profiles') || c.url.includes('ai_permissions')))

        // Clear all cloud data deletes records AND resets profiles + ai_permissions.
        calls.length = 0
        const allRes = await clearAllCloudUserData('u-1', 'jwt', cfg)
        assert.equal(allRes.ok, true)
        assert.ok(calls.some((c) => c.method === 'DELETE' && c.url.includes('period_records')))
        assert.ok(calls.some((c) => c.method === 'DELETE' && c.url.includes('daily_logs')))
        assert.ok(calls.some((c) => c.method === 'POST' && c.url.includes('profiles')))
        assert.ok(calls.some((c) => c.method === 'POST' && c.url.includes('ai_permissions')))
      } finally {
        globalThis.fetch = originalFetch
      }
    })
  })

  describe('mandatory route protection & onboarding persistence', () => {
    it('redirects unauthenticated direct access on every protected route to /login', () => {
      const protectedPaths = [
        '/',
        '/dashboard',
        '/calendar',
        '/history',
        '/insights',
        '/profile',
        '/settings',
        '/faqs',
        '/ask-ai',
        '/onboarding',
        '/reset-password',
      ]
      for (const path of protectedPaths) {
        const resolved = resolveEffectiveRoute({
          pathname: path,
          hasSession: false,
          hasRecoverySession: false,
          shouldOfferOnboarding: false,
        })
        assert.deepEqual(
          resolved,
          { kind: 'auth', mode: 'login' },
          `Expected ${path} to redirect unauthenticated visitor to /login`,
        )
      }

      // Public auth routes stay accessible when signed out.
      assert.deepEqual(
        resolveEffectiveRoute({
          pathname: '/register',
          hasSession: false,
          hasRecoverySession: false,
          shouldOfferOnboarding: false,
        }),
        { kind: 'auth', mode: 'register' },
      )
      assert.deepEqual(
        resolveEffectiveRoute({
          pathname: '/forgot-password',
          hasSession: false,
          hasRecoverySession: false,
          shouldOfferOnboarding: false,
        }),
        { kind: 'auth', mode: 'forgot' },
      )

      // Recovery token always routes to reset-password.
      assert.deepEqual(
        resolveEffectiveRoute({
          pathname: '/dashboard',
          hasSession: false,
          hasRecoverySession: true,
          shouldOfferOnboarding: false,
        }),
        { kind: 'auth', mode: 'reset' },
      )

      // Authenticated users visiting auth routes land on Dashboard or Onboarding.
      assert.deepEqual(
        resolveEffectiveRoute({
          pathname: '/login',
          hasSession: true,
          hasRecoverySession: false,
          shouldOfferOnboarding: false,
        }),
        { kind: 'app', nav: 'dashboard' },
      )
      assert.deepEqual(
        resolveEffectiveRoute({
          pathname: '/login',
          hasSession: true,
          hasRecoverySession: false,
          shouldOfferOnboarding: true,
        }),
        { kind: 'onboarding' },
      )
      assert.equal(routeToPath(parseRoute('/insights')), '/insights')
      assert.equal(routeToPath(parseRoute('/calendar')), '/dashboard')
      assert.equal(routeToPath(parseRoute('/ask-ai')), '/ask-ai')
    })

    it('persists optional onboarding per user without inventing defaults and supports post-verification signup trigger', () => {
      assert.equal(hasFinishedOnboarding('user-a'), false)
      saveOnboardingRecord('user-a', {
        status: 'skipped',
        goals: [],
        lastPeriodUnknown: false,
        cycleLengthUnsure: false,
        dailyRemindersOptIn: null,
        reminderNotificationPermission: null,
        updatedAt: '2026-12-28T10:00:00.000Z',
      })
      assert.equal(hasFinishedOnboarding('user-a'), true)
      assert.equal(hasFinishedOnboarding('user-b'), false)
      assert.equal(getOnboardingRecord('user-a')?.dailyRemindersOptIn, null)

      markPendingOnboardingAfterSignup('NewUser@Example.com')
      assert.equal(consumePendingOnboardingAfterSignup('other@example.com'), false)
      assert.equal(consumePendingOnboardingAfterSignup('newuser@example.com'), true)
      // Consumed once — must not re-trigger on subsequent logins.
      assert.equal(consumePendingOnboardingAfterSignup('newuser@example.com'), false)

      clearOnboardingRecord('user-a')
      assert.equal(hasFinishedOnboarding('user-a'), false)

      saveOnboardingRecord('user-b', {
        status: 'completed',
        goals: ['track_cycle', 'use_ask_ai'],
        lastPeriodUnknown: true,
        cycleLengthUnsure: true,
        dailyRemindersOptIn: false,
        reminderNotificationPermission: null,
        updatedAt: '2026-12-28T10:05:00.000Z',
      })
      assert.equal(hasFinishedOnboarding('user-b'), true)
      clearAllOnboardingRecords()
      assert.equal(hasFinishedOnboarding('user-b'), false)
    })
  })
})
