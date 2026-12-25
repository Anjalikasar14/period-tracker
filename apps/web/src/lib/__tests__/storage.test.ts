import assert from 'node:assert/strict'
import { beforeEach, describe, it } from 'node:test'
import {
  EXPORT_APP_IDENTIFIER,
  EXPORT_FORMAT_VERSION,
  TRACKER_STORAGE_KEY,
  buildExportPayload,
  clearTrackerData,
  createDefaultCyclePreferences,
  formatExportFilename,
  getStorageWriteGuard,
  loadTrackerData,
  parseImportedTrackerFile,
  readRawStoredTrackerData,
  saveTrackerData,
} from '../storage.ts'
import type { StoredTrackerData } from '../../types/tracker.ts'

const TODAY = '2026-12-25'

function createMockLocalStorage() {
  const store = new Map<string, string>()
  let throwOnGet: unknown = null
  let throwOnSet: unknown = null
  let throwOnRemove: unknown = null

  const storage = {
    getItem(key: string): string | null {
      if (throwOnGet !== null) throw throwOnGet
      return store.has(key) ? store.get(key)! : null
    },
    setItem(key: string, value: string): void {
      if (throwOnSet !== null) throw throwOnSet
      store.set(key, value)
    },
    removeItem(key: string): void {
      if (throwOnRemove !== null) throw throwOnRemove
      store.delete(key)
    },
    clear(): void {
      store.clear()
    },
    get length(): number {
      return store.size
    },
    key(index: number): string | null {
      return Array.from(store.keys())[index] ?? null
    },
  }

  return {
    storage,
    store,
    setGetError(error: unknown) {
      throwOnGet = error
    },
    setSetError(error: unknown) {
      throwOnSet = error
    },
    setRemoveError(error: unknown) {
      throwOnRemove = error
    },
  }
}

let mock: ReturnType<typeof createMockLocalStorage>

function installWindowStorage() {
  mock = createMockLocalStorage()
  Object.defineProperty(globalThis, 'window', {
    value: { localStorage: mock.storage },
    configurable: true,
    writable: true,
  })
}

function makeSampleV4Data(): StoredTrackerData {
  return {
    schemaVersion: 4,
    periodRecords: [
      {
        startDate: '2026-11-20',
        endDate: '2026-11-24',
        legacyOverallFlow: 'medium',
      },
      { startDate: '2026-12-18' },
    ],
    logsByDate: {
      '2026-11-20': { flow: 'heavy', mood: 'tired', symptoms: ['cramps'] },
      '2026-11-25': { flow: 'none', mood: 'calm', symptoms: [] },
    },
    cyclePreferences: {
      displayName: 'Ananya',
      height: { unit: 'ft-in', feet: 5, inches: 4 },
      weight: { unit: 'lb', value: 121.5 },
      usualPeriodDurationDays: 5,
      usualCycleLengthDays: 28,
      regularity: 'regular',
      onboardingCompleted: true,
      profilePromptDismissed: true,
      showOvulationEstimates: false,
    },
  }
}

describe('storage & backup (Milestone 4D)', () => {
  beforeEach(() => {
    installWindowStorage()
    // Ensure any previous write guard is cleared cleanly before each test.
    clearTrackerData()
  })

  describe('export', () => {
    it('exports every persisted field with metadata and deep-clones nested objects', () => {
      const source = makeSampleV4Data()
      const exported = buildExportPayload(source, '2026-12-25T10:30:00.000Z')

      assert.equal(exported.app, EXPORT_APP_IDENTIFIER)
      assert.equal(exported.formatVersion, EXPORT_FORMAT_VERSION)
      assert.equal(exported.schemaVersion, 4)
      assert.equal(exported.exportedAt, '2026-12-25T10:30:00.000Z')
      assert.deepEqual(exported.data, source)

      // Mutating exported payload must never mutate source data.
      exported.data.periodRecords[0].startDate = '2020-01-01'
      exported.data.logsByDate['2026-11-20'].symptoms.push('headache')
      if (exported.data.cyclePreferences.height?.unit === 'ft-in') {
        exported.data.cyclePreferences.height.inches = 11
      }
      if (exported.data.cyclePreferences.weight) {
        exported.data.cyclePreferences.weight.value = 999
      }

      assert.equal(source.periodRecords[0].startDate, '2026-11-20')
      assert.deepEqual(source.logsByDate['2026-11-20'].symptoms, ['cramps'])
      assert.deepEqual(source.cyclePreferences.height, {
        unit: 'ft-in',
        feet: 5,
        inches: 4,
      })
      assert.deepEqual(source.cyclePreferences.weight, {
        unit: 'lb',
        value: 121.5,
      })
    })

    it('formats backup filename canonically', () => {
      assert.equal(
        formatExportFilename('2026-12-25'),
        'period-tracker-backup-2026-12-25.json',
      )
    })
  })

  describe('schema migrations (v1, v2, v3 -> v4)', () => {
    it('migrates v1 overall flow to read-only legacyOverallFlow without fabricating daily flow', () => {
      const v1Payload = {
        schemaVersion: 1,
        periodRecords: [
          { startDate: '2026-10-01', flow: 'heavy' },
        ],
        logsByDate: {
          '2026-10-01': { mood: 'tired', symptoms: ['cramps'] },
        },
      }
      mock.store.set(TRACKER_STORAGE_KEY, JSON.stringify(v1Payload))

      const loaded = loadTrackerData(TODAY)
      assert.equal(loaded.storageBlockedReason, null)
      assert.equal(loaded.data.schemaVersion, 4)
      assert.deepEqual(loaded.data.periodRecords, [
        { startDate: '2026-10-01', legacyOverallFlow: 'heavy' },
      ])
      // Missing flow/mood normalized to null; no fabricated daily flow created.
      assert.deepEqual(loaded.data.logsByDate['2026-10-01'], {
        flow: null,
        mood: 'tired',
        symptoms: ['cramps'],
      })
      assert.equal(loaded.data.cyclePreferences.showOvulationEstimates, true)
      assert.equal(loaded.warning?.kind, 'migrated-legacy-flow')
    })

    it('migrates v2 while preserving preferences and legacyOverallFlow', () => {
      const v2Payload = {
        schemaVersion: 2,
        periodRecords: [
          { startDate: '2026-11-01', endDate: '2026-11-05', flow: 'light' },
        ],
        logsByDate: {},
        cyclePreferences: {
          displayName: 'Meera',
          usualCycleLengthDays: 29,
          usualPeriodDurationDays: 5,
          regularity: 'regular',
          onboardingCompleted: true,
        },
      }
      const parsed = parseImportedTrackerFile(JSON.stringify(v2Payload), TODAY)
      assert.equal(parsed.ok, true)
      if (!parsed.ok) return
      assert.equal(parsed.preview.sourceSchemaVersion, 2)
      assert.equal(parsed.preview.migratedLegacyFlowCount, 1)
      assert.equal(parsed.preview.data.periodRecords[0].legacyOverallFlow, 'light')
      assert.deepEqual(parsed.preview.data.logsByDate, {})
      assert.equal(parsed.preview.data.cyclePreferences.displayName, 'Meera')
      assert.equal(parsed.preview.data.cyclePreferences.showOvulationEstimates, true)
    })

    it('migrates v3 preserving explicit none vs null daily flow', () => {
      const v3Payload = {
        schemaVersion: 3,
        periodRecords: [{ startDate: '2026-12-01', endDate: '2026-12-04' }],
        logsByDate: {
          '2026-12-01': { flow: 'medium', mood: null, symptoms: [] },
          '2026-12-05': { flow: 'none', mood: null, symptoms: [] },
          '2026-12-06': { flow: null, mood: 'happy', symptoms: [] },
        },
        cyclePreferences: {
          displayName: 'Diya',
          usualCycleLengthDays: 28,
          onboardingCompleted: true,
        },
      }
      const parsed = parseImportedTrackerFile(JSON.stringify(v3Payload), TODAY)
      assert.equal(parsed.ok, true)
      if (!parsed.ok) return
      assert.equal(parsed.preview.data.logsByDate['2026-12-01'].flow, 'medium')
      assert.equal(parsed.preview.data.logsByDate['2026-12-05'].flow, 'none')
      assert.equal(parsed.preview.data.logsByDate['2026-12-06'].flow, null)
      assert.equal(parsed.preview.data.cyclePreferences.height, null)
      assert.equal(parsed.preview.data.cyclePreferences.weight, null)
      assert.equal(parsed.preview.data.cyclePreferences.showOvulationEstimates, true)
    })

    it('round-trips a v4 export envelope identically', () => {
      const source = makeSampleV4Data()
      const envelope = buildExportPayload(source, '2026-12-25T10:30:00.000Z')
      const parsed = parseImportedTrackerFile(JSON.stringify(envelope), TODAY)

      assert.equal(parsed.ok, true)
      if (!parsed.ok) return
      assert.equal(parsed.preview.sourceSchemaVersion, 4)
      assert.equal(parsed.preview.exportedAt, '2026-12-25T10:30:00.000Z')
      assert.deepEqual(parsed.preview.data, source)
      assert.equal(parsed.preview.warnings.length, 0)
    })
  })

  describe('import validation & partial sanitization', () => {
    it('rejects empty, malformed, wrong-app, missing formatVersion, mismatched schema, and unsupported versions', () => {
      assert.equal(parseImportedTrackerFile('   ', TODAY).ok, false)
      assert.equal(parseImportedTrackerFile('{not-json', TODAY).ok, false)
      assert.equal(parseImportedTrackerFile('["array"]', TODAY).ok, false)

      assert.equal(
        parseImportedTrackerFile(
          JSON.stringify({ app: 'other-app', formatVersion: 1, data: {} }),
          TODAY,
        ).ok,
        false,
      )

      // Missing formatVersion on wrapped envelope must be rejected.
      assert.equal(
        parseImportedTrackerFile(
          JSON.stringify({
            app: 'period-tracker',
            schemaVersion: 4,
            data: makeSampleV4Data(),
          }),
          TODAY,
        ).ok,
        false,
      )

      // Unsupported formatVersion
      assert.equal(
        parseImportedTrackerFile(
          JSON.stringify({
            app: 'period-tracker',
            formatVersion: 99,
            data: makeSampleV4Data(),
          }),
          TODAY,
        ).ok,
        false,
      )

      // Mismatched envelope vs data schemaVersion
      assert.equal(
        parseImportedTrackerFile(
          JSON.stringify({
            app: 'period-tracker',
            formatVersion: 1,
            schemaVersion: 3,
            data: makeSampleV4Data(),
          }),
          TODAY,
        ).ok,
        false,
      )

      // Unsupported storage schemaVersion
      assert.equal(
        parseImportedTrackerFile(
          JSON.stringify({
            app: 'period-tracker',
            formatVersion: 1,
            schemaVersion: 5,
            data: { ...makeSampleV4Data(), schemaVersion: 5 },
          }),
          TODAY,
        ).ok,
        false,
      )
    })

    it('keeps valid period when legacyOverallFlow is invalid and reports accurate dropped note count', () => {
      const payload = {
        schemaVersion: 4,
        periodRecords: [
          { startDate: '2026-12-01', legacyOverallFlow: 'extreme' },
          { startDate: '2027-01-10' }, // future -> skipped
        ],
        logsByDate: {},
        cyclePreferences: createDefaultCyclePreferences(true),
      }
      const parsed = parseImportedTrackerFile(JSON.stringify(payload), TODAY)
      assert.equal(parsed.ok, true)
      if (!parsed.ok) return

      assert.equal(parsed.preview.data.periodRecords.length, 1)
      assert.equal(parsed.preview.data.periodRecords[0].startDate, '2026-12-01')
      assert.equal(parsed.preview.data.periodRecords[0].legacyOverallFlow, undefined)
      assert.equal(parsed.preview.skippedPeriodCount, 1)
      assert.equal(parsed.preview.droppedLegacyFlowNoteCount, 1)
      assert.ok(
        parsed.preview.warnings.some((w) =>
          w.includes('invalid legacy overall flow note ignored'),
        ),
      )
    })

    it('normalizes missing mood to null without dropping flow/symptoms, and prunes empty shells', () => {
      const payload = {
        schemaVersion: 4,
        periodRecords: [],
        logsByDate: {
          '2026-12-10': { flow: 'light', symptoms: ['cramps'] }, // mood omitted
          '2026-12-11': { flow: null, mood: null, symptoms: ['unknown-id'] }, // becomes empty -> pruned
          '2026-12-12': { flow: null, mood: null, symptoms: [] }, // empty shell -> pruned
        },
        cyclePreferences: createDefaultCyclePreferences(false),
      }
      const parsed = parseImportedTrackerFile(JSON.stringify(payload), TODAY)
      assert.equal(parsed.ok, true)
      if (!parsed.ok) return

      assert.deepEqual(parsed.preview.data.logsByDate, {
        '2026-12-10': { flow: 'light', mood: null, symptoms: ['cramps'] },
      })
      assert.equal(parsed.preview.skippedLogCount, 1)
      assert.equal(parsed.preview.prunedEmptyLogCount, 2)
    })

    it('does not mutate localStorage when parsing or cancelling an import preview', () => {
      const existing = makeSampleV4Data()
      saveTrackerData(existing)
      const beforeRaw = mock.store.get(TRACKER_STORAGE_KEY)

      const candidate = buildExportPayload({
        ...createDefaultCyclePreferences(false),
        schemaVersion: 4,
        periodRecords: [{ startDate: '2026-12-01' }],
        logsByDate: {},
        cyclePreferences: createDefaultCyclePreferences(true),
      })
      const parsed = parseImportedTrackerFile(JSON.stringify(candidate), TODAY)
      assert.equal(parsed.ok, true)

      // No confirmation -> storage remains byte-for-byte identical.
      assert.equal(mock.store.get(TRACKER_STORAGE_KEY), beforeRaw)
    })

    it('reports overlapping period pairs without silently merging them', () => {
      const payload = {
        schemaVersion: 4,
        periodRecords: [
          { startDate: '2026-12-01', endDate: '2026-12-05' },
          { startDate: '2026-12-04', endDate: '2026-12-08' },
        ],
        logsByDate: {},
        cyclePreferences: createDefaultCyclePreferences(true),
      }
      const parsed = parseImportedTrackerFile(JSON.stringify(payload), TODAY)
      assert.equal(parsed.ok, true)
      if (!parsed.ok) return
      assert.equal(parsed.preview.data.periodRecords.length, 2)
      assert.equal(parsed.preview.overlappingPairCount, 1)
      assert.ok(
        parsed.preview.warnings.some((w) => w.includes('overlapping period')),
      )
    })
  })

  describe('unreadable data protection & storage failures', () => {
    it('blocks saves over corrupted localStorage until explicitly cleared', () => {
      mock.store.set(TRACKER_STORAGE_KEY, '{corrupted-raw-user-data')

      const loaded = loadTrackerData(TODAY)
      assert.equal(loaded.storageBlockedReason, 'corrupted')
      assert.equal(getStorageWriteGuard(), 'corrupted')
      assert.equal(readRawStoredTrackerData(), '{corrupted-raw-user-data')

      const blockedSave = saveTrackerData(makeSampleV4Data())
      assert.equal(blockedSave.ok, false)
      if (!blockedSave.ok) {
        assert.equal(blockedSave.error.kind, 'protected')
      }
      assert.equal(mock.store.get(TRACKER_STORAGE_KEY), '{corrupted-raw-user-data')

      // Clearing releases the guard and restores normal saving.
      assert.equal(clearTrackerData().ok, true)
      assert.equal(getStorageWriteGuard(), null)
      assert.equal(saveTrackerData(makeSampleV4Data()).ok, true)
    })

    it('blocks saves over unsupported future schemaVersion until explicitly cleared', () => {
      const futureRaw = JSON.stringify({ schemaVersion: 5, periodRecords: [] })
      mock.store.set(TRACKER_STORAGE_KEY, futureRaw)

      const loaded = loadTrackerData(TODAY)
      assert.equal(loaded.storageBlockedReason, 'unsupported-version')
      assert.equal(getStorageWriteGuard(), 'unsupported-version')

      const blockedSave = saveTrackerData(makeSampleV4Data())
      assert.equal(blockedSave.ok, false)
      if (!blockedSave.ok) {
        assert.equal(blockedSave.error.kind, 'protected')
      }
      assert.equal(mock.store.get(TRACKER_STORAGE_KEY), futureRaw)
    })

    it('classifies QuotaExceededError, SecurityError, and generic errors accurately', () => {
      mock.setSetError(new DOMException('full', 'QuotaExceededError'))
      const quotaRes = saveTrackerData(makeSampleV4Data())
      assert.equal(quotaRes.ok, false)
      if (!quotaRes.ok) assert.equal(quotaRes.error.kind, 'quota-exceeded')

      mock.setSetError(new DOMException('blocked', 'SecurityError'))
      const secRes = saveTrackerData(makeSampleV4Data())
      assert.equal(secRes.ok, false)
      if (!secRes.ok) assert.equal(secRes.error.kind, 'unavailable')

      mock.setSetError(new Error('unexpected failure'))
      const genericRes = saveTrackerData(makeSampleV4Data())
      assert.equal(genericRes.ok, false)
      if (!genericRes.ok) assert.equal(genericRes.error.kind, 'unknown')
    })

    it('leaves existing data intact on failed import persistence and isolates clear-data key', () => {
      mock.store.set('unrelated-app-key', 'keep-me')
      const original = makeSampleV4Data()
      assert.equal(saveTrackerData(original).ok, true)
      const originalRaw = mock.store.get(TRACKER_STORAGE_KEY)

      // Simulate storage full during import save.
      mock.setSetError(new DOMException('full', 'QuotaExceededError'))
      const failedImport = saveTrackerData({
        ...original,
        periodRecords: [{ startDate: '2026-01-01' }],
      })
      assert.equal(failedImport.ok, false)
      assert.equal(mock.store.get(TRACKER_STORAGE_KEY), originalRaw)

      // Clear removes ONLY our storage key, never unrelated browser data.
      mock.setSetError(null)
      assert.equal(clearTrackerData().ok, true)
      assert.equal(mock.store.get(TRACKER_STORAGE_KEY), undefined)
      assert.equal(mock.store.get('unrelated-app-key'), 'keep-me')
    })

    it('reports unavailable warning cleanly when localStorage.getItem throws', () => {
      mock.setGetError(new DOMException('blocked', 'SecurityError'))
      const loaded = loadTrackerData(TODAY)
      assert.equal(loaded.warning?.kind, 'unavailable')
      assert.equal(loaded.storageBlockedReason, null)
      assert.deepEqual(loaded.data.periodRecords, [])
    })
  })
})
