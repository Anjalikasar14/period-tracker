import assert from 'node:assert/strict'
import { beforeEach, describe, it } from 'node:test'
import { calculateCycleSummary } from '@period-tracker/shared'
import {
  buildCompanionContext,
  describeIncludedContext,
} from '../companionContext.ts'
import {
  clearAllCompanionData,
  clearCompanionMessages,
  createDefaultCompanionPermissions,
  deriveThreadTitle,
  getCompanionMessageCount,
  loadCompanionData,
  saveCompanionData,
} from '../companionStorage.ts'
import {
  JOURNAL_STORAGE_KEY,
  clearAllJournalNotes,
  loadJournalNotes,
  saveJournalNotes,
} from '../journalStorage.ts'
import {
  COMPANION_STORAGE_KEY,
  COMPANION_STORAGE_SCHEMA_VERSION,
  MAX_COMPANION_MESSAGES,
} from '../../types/companion.ts'
import { createDefaultCyclePreferences } from '../storage.ts'
import { FAQ_CATEGORIES, filterFaqCategories } from '../../data/faqData.ts'
import { NAV_ITEMS } from '../../data/mockData.ts'

function createMockLocalStorage() {
  const store = new Map<string, string>()
  let throwOnSet: unknown = null

  return {
    store,
    setSetError(error: unknown) {
      throwOnSet = error
    },
    storage: {
      getItem: (key: string) => (store.has(key) ? store.get(key)! : null),
      setItem: (key: string, value: string) => {
        if (throwOnSet !== null) throw throwOnSet
        store.set(key, value)
      },
      removeItem: (key: string) => {
        store.delete(key)
      },
    },
  }
}

let mock: ReturnType<typeof createMockLocalStorage>

describe('AI Period Companion frontend modules', () => {
  beforeEach(() => {
    mock = createMockLocalStorage()
    Object.defineProperty(globalThis, 'window', {
      value: { localStorage: mock.storage },
      configurable: true,
      writable: true,
    })
  })

  describe('consent-based context filtering', () => {
    const periodRecords = [
      { startDate: '2026-11-20', endDate: '2026-11-24' },
      { startDate: '2026-12-18' },
    ]
    const cycleSummary = calculateCycleSummary(periodRecords, '2026-12-25')
    const logsByDate = {
      '2026-12-18': { flow: 'heavy' as const, mood: 'tired' as const, symptoms: ['cramps'] },
      '2026-12-19': { flow: null, mood: null, symptoms: [] },
    }
    const cyclePreferences = {
      ...createDefaultCyclePreferences(true),
      displayName: 'Ananya',
      height: { unit: 'cm' as const, cm: 162 },
      weight: { unit: 'kg' as const, value: 55 },
      usualCycleLengthDays: 28,
    }

    it('sends ZERO personal data when all permissions are OFF', () => {
      const ctx = buildCompanionContext({
        permissions: createDefaultCompanionPermissions(),
        periodRecords,
        cycleSummary,
        logsByDate,
        cyclePreferences,
      })
      assert.deepEqual(ctx, {})
      assert.deepEqual(
        describeIncludedContext(createDefaultCompanionPermissions(), 2, 1),
        [],
      )
    })

    it('includes ONLY explicitly granted categories and excludes empty daily logs', () => {
      const ctx = buildCompanionContext({
        permissions: {
          allowPeriodHistory: false,
          allowDailyLogs: true,
          allowProfile: false,
        },
        periodRecords,
        cycleSummary,
        logsByDate,
        cyclePreferences,
      })
      assert.equal(ctx.periodHistory, undefined)
      assert.equal(ctx.profile, undefined)
      assert.equal(ctx.dailyLogs?.length, 1)
      assert.equal(ctx.dailyLogs?.[0].date, '2026-12-18')

      const preview = describeIncludedContext(
        {
          allowPeriodHistory: false,
          allowDailyLogs: true,
          allowProfile: false,
        },
        2,
        1,
      )
      assert.deepEqual(preview, ['Daily check-ins (1 of 1 logged days)'])
    })

    it('formats height/weight cleanly only when profile permission is ON', () => {
      const ctx = buildCompanionContext({
        permissions: {
          allowPeriodHistory: false,
          allowDailyLogs: false,
          allowProfile: true,
        },
        periodRecords,
        cycleSummary,
        logsByDate,
        cyclePreferences,
      })
      assert.equal(ctx.profile?.displayName, 'Ananya')
      assert.equal(ctx.profile?.heightSummary, '162 cm')
      assert.equal(ctx.profile?.weightSummary, '55 kg')
      assert.equal(ctx.periodHistory, undefined)
      assert.equal(ctx.dailyLogs, undefined)
    })

    it('stops including personal context immediately after consent is revoked', () => {
      const granted = buildCompanionContext({
        permissions: {
          allowPeriodHistory: true,
          allowDailyLogs: true,
          allowProfile: true,
        },
        periodRecords,
        cycleSummary,
        logsByDate,
        cyclePreferences,
      })
      assert.ok(granted.periodHistory && granted.dailyLogs && granted.profile)

      const revoked = buildCompanionContext({
        permissions: {
          allowPeriodHistory: false,
          allowDailyLogs: false,
          allowProfile: false,
        },
        periodRecords,
        cycleSummary,
        logsByDate,
        cyclePreferences,
      })
      assert.deepEqual(revoked, {})
    })
  })

  describe('chat history persistence & isolation', () => {
    it('defaults all opt-in permissions to false and consentCompleted to false when empty', () => {
      const loaded = loadCompanionData()
      assert.equal(loaded.warning, null)
      assert.equal(loaded.data.consentCompleted, false)
      assert.deepEqual(loaded.data.permissions, {
        allowPeriodHistory: false,
        allowDailyLogs: false,
        allowProfile: false,
      })
      assert.deepEqual(loaded.data.messages, [])
    })

    it('distinguishes consent-not-given from an explicit 0/3 selection across reload and clear chat', () => {
      const saved = saveCompanionData({
        schemaVersion: COMPANION_STORAGE_SCHEMA_VERSION,
        permissions: createDefaultCompanionPermissions(),
        consentCompleted: true,
        messages: [
          {
            id: 'c-1',
            role: 'user',
            content: 'General cycle question',
            createdAt: '2026-12-28T10:00:00.000Z',
          },
        ],
      })
      assert.equal(saved.ok, true)

      const loaded = loadCompanionData()
      assert.equal(loaded.data.consentCompleted, true)
      assert.deepEqual(loaded.data.permissions, {
        allowPeriodHistory: false,
        allowDailyLogs: false,
        allowProfile: false,
      })

      assert.equal(
        clearCompanionMessages(loaded.data.permissions, loaded.data.consentCompleted)
          .ok,
        true,
      )
      const afterClear = loadCompanionData()
      assert.equal(afterClear.data.messages.length, 0)
      assert.equal(afterClear.data.consentCompleted, true)
    })

    it('saves, caps message history, and isolates from period-tracker-data', () => {
      mock.store.set('period-tracker-data', '{"schemaVersion":4}')
      const manyMessages = Array.from(
        { length: MAX_COMPANION_MESSAGES + 10 },
        (_, index) => ({
          id: `m-${index}`,
          role: (index % 2 === 0 ? 'user' : 'assistant') as 'user' | 'assistant',
          content: `Message ${index}`,
          createdAt: '2026-12-25T10:00:00.000Z',
        }),
      )

      const saved = saveCompanionData({
        schemaVersion: COMPANION_STORAGE_SCHEMA_VERSION,
        permissions: {
          allowPeriodHistory: true,
          allowDailyLogs: false,
          allowProfile: false,
        },
        messages: manyMessages,
      })
      assert.equal(saved.ok, true)

      const loaded = loadCompanionData()
      assert.equal(loaded.data.messages.length, MAX_COMPANION_MESSAGES)
      assert.equal(loaded.data.messages[0].id, 'm-10')
      assert.equal(loaded.data.permissions.allowPeriodHistory, true)

      // Clear chat keeps permissions AND never touches period-tracker-data.
      assert.equal(clearCompanionMessages(loaded.data.permissions).ok, true)
      const afterClear = loadCompanionData()
      assert.equal(afterClear.data.messages.length, 0)
      assert.equal(afterClear.data.permissions.allowPeriodHistory, true)
      assert.equal(mock.store.get('period-tracker-data'), '{"schemaVersion":4}')
    })

    it('clears all Ask AI data (messages, permissions, consent) without touching unrelated keys', () => {
      mock.store.set('unrelated-app-key', 'keep-me')
      mock.store.set('period-tracker-data', '{"schemaVersion":4}')
      saveCompanionData({
        schemaVersion: COMPANION_STORAGE_SCHEMA_VERSION,
        permissions: {
          allowPeriodHistory: true,
          allowDailyLogs: true,
          allowProfile: false,
        },
        consentCompleted: true,
        messages: [
          {
            id: 'del-1',
            role: 'user',
            content: 'Private message',
            createdAt: '2026-12-28T10:00:00.000Z',
          },
        ],
      })
      assert.equal(getCompanionMessageCount(), 1)

      const cleared = clearAllCompanionData()
      assert.equal(cleared.ok, true)
      assert.equal(mock.store.get(COMPANION_STORAGE_KEY), undefined)
      assert.equal(getCompanionMessageCount(), 0)

      const afterReload = loadCompanionData()
      assert.equal(afterReload.data.messages.length, 0)
      assert.equal(afterReload.data.consentCompleted, false)
      assert.deepEqual(afterReload.data.permissions, {
        allowPeriodHistory: false,
        allowDailyLogs: false,
        allowProfile: false,
      })

      assert.equal(mock.store.get('unrelated-app-key'), 'keep-me')
      assert.equal(mock.store.get('period-tracker-data'), '{"schemaVersion":4}')
    })

    it('supports multiple saved conversation threads (New chat) and deletes all on clearCompanionMessages', () => {
      const t1 = {
        id: 'thread-1',
        title: deriveThreadTitle([
          { id: 'm1', role: 'user' as const, content: 'First chat question', createdAt: '2026-12-28T10:00:00.000Z' },
        ]),
        updatedAt: '2026-12-28T10:00:00.000Z',
        messages: [
          { id: 'm1', role: 'user' as const, content: 'First chat question', createdAt: '2026-12-28T10:00:00.000Z' },
        ],
      }
      const t2 = {
        id: 'thread-2',
        title: 'Second chat',
        updatedAt: '2026-12-28T10:05:00.000Z',
        messages: [
          { id: 'm2', role: 'user' as const, content: 'Second question', createdAt: '2026-12-28T10:05:00.000Z' },
          { id: 'm3', role: 'assistant' as const, content: 'Second answer', createdAt: '2026-12-28T10:05:02.000Z' },
        ],
      }

      saveCompanionData({
        schemaVersion: COMPANION_STORAGE_SCHEMA_VERSION,
        permissions: { allowPeriodHistory: false, allowDailyLogs: true, allowProfile: false },
        consentCompleted: true,
        messages: t2.messages,
        threads: [t1, t2],
        activeThreadId: t2.id,
      })

      assert.equal(getCompanionMessageCount(), 3)
      assert.equal(loadCompanionData().data.threads?.length, 2)

      // Clear chat history wipes ALL threads while preserving permissions & consent.
      clearCompanionMessages({ allowPeriodHistory: false, allowDailyLogs: true, allowProfile: false }, true)
      const after = loadCompanionData().data
      assert.equal(getCompanionMessageCount(), 0)
      assert.equal(after.threads?.length, 0)
      assert.equal(after.messages.length, 0)
      assert.equal(after.permissions.allowDailyLogs, true)
      assert.equal(after.consentCompleted, true)
    })

    it('stores private personal journal notes separately and clears cleanly', () => {
      mock.store.set('period-tracker-data', '{"schemaVersion":4}')
      assert.equal(
        saveJournalNotes([
          { id: 'n1', date: '2026-12-28', content: 'Felt calmer today.', updatedAt: '2026-12-28T12:00:00.000Z' },
        ]),
        true,
      )
      assert.equal(loadJournalNotes().length, 1)
      assert.equal(mock.store.get('period-tracker-data'), '{"schemaVersion":4}')
      assert.equal(clearAllJournalNotes(), true)
      assert.equal(mock.store.get(JOURNAL_STORAGE_KEY), undefined)
      assert.equal(loadJournalNotes().length, 0)
    })

    it('resets safely on corrupted JSON or unsupported version', () => {
      mock.store.set(COMPANION_STORAGE_KEY, '{bad-json')
      const corrupted = loadCompanionData()
      assert.ok(corrupted.warning !== null)
      assert.deepEqual(corrupted.data.messages, [])

      mock.store.set(
        COMPANION_STORAGE_KEY,
        JSON.stringify({ schemaVersion: 99, messages: [] }),
      )
      const unsupported = loadCompanionData()
      assert.ok(unsupported.warning !== null)
      assert.deepEqual(unsupported.data.messages, [])
    })

    it('classifies QuotaExceededError cleanly on save failure', () => {
      mock.setSetError(new DOMException('full', 'QuotaExceededError'))
      const res = saveCompanionData({
        schemaVersion: COMPANION_STORAGE_SCHEMA_VERSION,
        permissions: createDefaultCompanionPermissions(),
        messages: [],
      })
      assert.equal(res.ok, false)
      if (!res.ok) assert.equal(res.error.kind, 'quota-exceeded')
    })
  })

  describe('navigation and floating companion layout', () => {
    it('removes companion from sidebar NAV_ITEMS while keeping existing destinations', () => {
      const ids = NAV_ITEMS.map((item) => item.id)
      assert.equal(ids.includes('companion' as never), false)
      assert.deepEqual(ids, [
        'dashboard',
        'history',
        'insights',
        'profile',
        'settings',
        'faqs',
      ])
    })

    it('includes all 4 FAQ categories (22 questions) and filters accurately by keyword and category', () => {
      assert.deepEqual(
        FAQ_CATEGORIES.map((c) => c.title),
        ['About HerSpace', 'Period Tracking', 'Ask AI', 'Privacy and Data'],
      )
      const totalQuestions = FAQ_CATEGORIES.reduce(
        (sum, category) => sum + category.items.length,
        0,
      )
      assert.equal(totalQuestions, 22)

      const backupMatches = filterFaqCategories(FAQ_CATEGORIES, 'backup')
      assert.equal(backupMatches.length, 1)
      assert.equal(backupMatches[0].id, 'privacy')
      assert.ok(backupMatches[0].items.length >= 2)

      const scoped = filterFaqCategories(FAQ_CATEGORIES, 'ovulation', 'ask-ai')
      assert.equal(scoped.length, 1)
      assert.equal(scoped[0].id, 'ask-ai')

      assert.deepEqual(
        filterFaqCategories(FAQ_CATEGORIES, 'zzznonexistentkeyword'),
        [],
      )
    })

    it('preserves messages and permissions across simulated panel close and reopen', () => {
      const initialPermissions = {
        allowPeriodHistory: true,
        allowDailyLogs: false,
        allowProfile: true,
      }
      const initialMessages = [
        {
          id: 'drawer-m-1',
          role: 'user' as const,
          content: 'What causes cramps?',
          createdAt: '2026-12-25T12:00:00.000Z',
        },
        {
          id: 'drawer-m-2',
          role: 'assistant' as const,
          content: 'Prostaglandins trigger gentle uterine contractions.',
          createdAt: '2026-12-25T12:00:03.000Z',
        },
      ]

      const saved = saveCompanionData({
        schemaVersion: COMPANION_STORAGE_SCHEMA_VERSION,
        permissions: initialPermissions,
        messages: initialMessages,
      })
      assert.equal(saved.ok, true)

      // Simulate closing the drawer & navigating to another view, then reopening.
      const reopened = loadCompanionData()
      assert.equal(reopened.warning, null)
      assert.deepEqual(reopened.data.permissions, initialPermissions)
      assert.deepEqual(reopened.data.messages, initialMessages)
    })
  })
})
