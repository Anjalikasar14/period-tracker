import {
  calculateCycleSummary,
  compareDateStrings,
  isValidDateString,
} from '@period-tracker/shared'
import {
  FLOW_OPTIONS,
  MOOD_OPTIONS,
  PERIOD_FLOW_OPTIONS,
  SYMPTOM_OPTIONS,
} from '../data/mockData'
import {
  TRACKER_STORAGE_SCHEMA_VERSION,
  type CyclePreferences,
  type CycleRegularity,
  type DailyLogEntry,
  type DateString,
  type FlowLevel,
  type HeightPreference,
  type ImportParseResult,
  type MoodOption,
  type PeriodFlowLevel,
  type PeriodLogEntry,
  type StorageError,
  type StorageWarning,
  type StoredTrackerData,
  type TrackerExportEnvelope,
  type WeightPreference,
} from '../types/tracker'

export const TRACKER_STORAGE_KEY = 'period-tracker-data'
export const MAX_DISPLAY_NAME_LENGTH = 40
export const MAX_IMPORT_FILE_BYTES = 5 * 1024 * 1024 // 5 MB safety cap
export const EXPORT_APP_IDENTIFIER = 'period-tracker' as const
export const EXPORT_FORMAT_VERSION = 1 as const

type UnreadableStorageReason = 'corrupted' | 'unsupported-version'

// Prevents silently overwriting corrupted or future-version localStorage data
// until the user explicitly resolves it via Clear Local Data.
let unreadableStorageGuard: UnreadableStorageReason | null = null

export function getStorageWriteGuard(): UnreadableStorageReason | null {
  return unreadableStorageGuard
}

/**
 * Returns the exact raw JSON string stored under TRACKER_STORAGE_KEY without
 * parsing or mutating it, so users can download a recovery copy before clearing.
 */
export function readRawStoredTrackerData(): string | null {
  try {
    return window.localStorage.getItem(TRACKER_STORAGE_KEY)
  } catch {
    return null
  }
}

const VALID_FLOW_LEVELS = new Set<string>(FLOW_OPTIONS.map((o) => o.value))
const VALID_PERIOD_FLOW_LEVELS = new Set<string>(
  PERIOD_FLOW_OPTIONS.map((o) => o.value),
)
const VALID_MOODS = new Set<string>(MOOD_OPTIONS.map((o) => o.value))
const VALID_SYMPTOM_IDS = new Set<string>(SYMPTOM_OPTIONS.map((o) => o.id))
const VALID_REGULARITIES = new Set<string>([
  'regular',
  'somewhat_irregular',
  'often_irregular',
  'unsure',
])

export function createDefaultCyclePreferences(
  onboardingCompleted = false,
): CyclePreferences {
  return {
    displayName: null,
    height: null,
    weight: null,
    usualPeriodDurationDays: null,
    usualCycleLengthDays: null,
    regularity: null,
    onboardingCompleted,
    profilePromptDismissed: onboardingCompleted,
    showOvulationEstimates: true,
  }
}

function createEmptyTrackerData(): StoredTrackerData {
  return {
    schemaVersion: TRACKER_STORAGE_SCHEMA_VERSION,
    periodRecords: [],
    logsByDate: {},
    cyclePreferences: createDefaultCyclePreferences(false),
  }
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function isValidFlowLevel(value: unknown): value is FlowLevel {
  return typeof value === 'string' && VALID_FLOW_LEVELS.has(value)
}

function isValidPeriodFlowLevel(value: unknown): value is PeriodFlowLevel {
  return typeof value === 'string' && VALID_PERIOD_FLOW_LEVELS.has(value)
}

function isValidMoodOption(value: unknown): value is MoodOption {
  return typeof value === 'string' && VALID_MOODS.has(value)
}

function isValidRegularity(value: unknown): value is CycleRegularity {
  return typeof value === 'string' && VALID_REGULARITIES.has(value)
}

function isPositiveInteger(value: unknown): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value >= 1
}

function sanitizeHeightPreference(
  raw: unknown,
): HeightPreference | null | 'invalid' {
  if (raw === null || raw === undefined) return null
  if (!isPlainObject(raw)) return 'invalid'

  if (raw.unit === 'cm') {
    if (
      typeof raw.cm === 'number' &&
      Number.isFinite(raw.cm) &&
      raw.cm >= 50 &&
      raw.cm <= 300
    ) {
      return { unit: 'cm', cm: Math.round(raw.cm * 10) / 10 }
    }
    return 'invalid'
  }

  if (raw.unit === 'ft-in') {
    if (
      typeof raw.feet === 'number' &&
      Number.isInteger(raw.feet) &&
      raw.feet >= 2 &&
      raw.feet <= 9 &&
      typeof raw.inches === 'number' &&
      Number.isFinite(raw.inches) &&
      raw.inches >= 0 &&
      raw.inches < 12
    ) {
      return {
        unit: 'ft-in',
        feet: raw.feet,
        inches: Math.round(raw.inches * 10) / 10,
      }
    }
    return 'invalid'
  }

  return 'invalid'
}

function sanitizeWeightPreference(
  raw: unknown,
): WeightPreference | null | 'invalid' {
  if (raw === null || raw === undefined) return null
  if (!isPlainObject(raw)) return 'invalid'

  if (
    (raw.unit === 'kg' || raw.unit === 'lb') &&
    typeof raw.value === 'number' &&
    Number.isFinite(raw.value) &&
    raw.value >= 1 &&
    raw.value <= 500
  ) {
    return {
      unit: raw.unit,
      value: Math.round(raw.value * 10) / 10,
    }
  }

  return 'invalid'
}

function sanitizePeriodRecords(
  raw: unknown,
  todayDate: DateString,
  fromLegacySchema: boolean,
): {
  periodRecords: PeriodLogEntry[]
  skippedCount: number
  adjustedEndDateCount: number
  droppedLegacyFlowNoteCount: number
  migratedLegacyFlowCount: number
  legacyFlowNoteCount: number
} {
  if (!Array.isArray(raw)) {
    return {
      periodRecords: [],
      skippedCount: raw === undefined ? 0 : 1,
      adjustedEndDateCount: 0,
      droppedLegacyFlowNoteCount: 0,
      migratedLegacyFlowCount: 0,
      legacyFlowNoteCount: 0,
    }
  }

  const byStartDate = new Map<DateString, PeriodLogEntry>()
  let skippedCount = 0
  let adjustedEndDateCount = 0
  let droppedLegacyFlowNoteCount = 0
  let migratedLegacyFlowCount = 0
  let legacyFlowNoteCount = 0

  for (const item of raw) {
    if (!isPlainObject(item)) {
      skippedCount += 1
      continue
    }

    const { startDate, endDate } = item

    if (
      !isValidDateString(startDate) ||
      compareDateStrings(startDate, todayDate) > 0
    ) {
      skippedCount += 1
      continue
    }

    let cleanedEntry: PeriodLogEntry = { startDate }

    if (endDate !== undefined) {
      if (
        isValidDateString(endDate) &&
        compareDateStrings(endDate, startDate) >= 0 &&
        compareDateStrings(endDate, todayDate) <= 0
      ) {
        cleanedEntry = { ...cleanedEntry, endDate }
      } else {
        adjustedEndDateCount += 1
      }
    }

    // Preserve old v1/v2 overall `flow` strictly as read-only `legacyOverallFlow`.
    // NEVER convert it into fabricated daily flow entries inside `logsByDate`.
    if (isValidPeriodFlowLevel(item.legacyOverallFlow)) {
      cleanedEntry = {
        ...cleanedEntry,
        legacyOverallFlow: item.legacyOverallFlow,
      }
      legacyFlowNoteCount += 1
    } else if (fromLegacySchema && isValidPeriodFlowLevel(item.flow)) {
      cleanedEntry = {
        ...cleanedEntry,
        legacyOverallFlow: item.flow,
      }
      migratedLegacyFlowCount += 1
      legacyFlowNoteCount += 1
    } else if (item.legacyOverallFlow !== undefined) {
      // Keep the valid period record; only drop the invalid read-only legacy note.
      droppedLegacyFlowNoteCount += 1
    }

    if (byStartDate.has(startDate)) {
      skippedCount += 1
      if (cleanedEntry.legacyOverallFlow) {
        legacyFlowNoteCount -= 1
      }
      continue
    }

    byStartDate.set(startDate, cleanedEntry)
  }

  const periodRecords = Array.from(byStartDate.values()).sort((a, b) =>
    compareDateStrings(a.startDate, b.startDate),
  )

  return {
    periodRecords,
    skippedCount,
    adjustedEndDateCount,
    droppedLegacyFlowNoteCount,
    migratedLegacyFlowCount,
    legacyFlowNoteCount,
  }
}

function sanitizeLogsByDate(raw: unknown): {
  logsByDate: Record<DateString, DailyLogEntry>
  skippedCount: number
  prunedEmptyCount: number
} {
  if (!isPlainObject(raw)) {
    return {
      logsByDate: {},
      skippedCount: raw === undefined ? 0 : 1,
      prunedEmptyCount: 0,
    }
  }

  const logsByDate: Record<DateString, DailyLogEntry> = {}
  let skippedCount = 0
  let prunedEmptyCount = 0

  for (const [dateKey, entry] of Object.entries(raw)) {
    if (!isValidDateString(dateKey) || !isPlainObject(entry)) {
      skippedCount += 1
      continue
    }

    const flowValid =
      entry.flow === null ||
      entry.flow === undefined ||
      isValidFlowLevel(entry.flow)
    const moodValid =
      entry.mood === null ||
      entry.mood === undefined ||
      isValidMoodOption(entry.mood)
    const rawSymptoms = entry.symptoms

    if (!flowValid || !moodValid || !Array.isArray(rawSymptoms)) {
      skippedCount += 1
      continue
    }

    const normalizedFlow: FlowLevel | null =
      entry.flow === null || entry.flow === undefined
        ? null
        : (entry.flow as FlowLevel)
    const normalizedMood: MoodOption | null =
      entry.mood === null || entry.mood === undefined
        ? null
        : (entry.mood as MoodOption)

    const uniqueSymptoms: string[] = []
    let hadInvalidSymptom = false

    for (const symptomId of rawSymptoms) {
      if (
        typeof symptomId === 'string' &&
        VALID_SYMPTOM_IDS.has(symptomId) &&
        !uniqueSymptoms.includes(symptomId)
      ) {
        uniqueSymptoms.push(symptomId)
      } else {
        hadInvalidSymptom = true
      }
    }

    if (hadInvalidSymptom) {
      skippedCount += 1
    }

    // Do not persist empty check-in shells after sanitization.
    if (
      normalizedFlow === null &&
      normalizedMood === null &&
      uniqueSymptoms.length === 0
    ) {
      prunedEmptyCount += 1
      continue
    }

    logsByDate[dateKey] = {
      flow: normalizedFlow,
      mood: normalizedMood,
      symptoms: uniqueSymptoms,
    }
  }

  return { logsByDate, skippedCount, prunedEmptyCount }
}

function sanitizeCyclePreferences(
  raw: unknown,
  fallbackOnboardingCompleted: boolean,
): { cyclePreferences: CyclePreferences; invalidFieldCount: number } {
  if (!isPlainObject(raw)) {
    return {
      cyclePreferences: createDefaultCyclePreferences(
        fallbackOnboardingCompleted,
      ),
      invalidFieldCount: raw === undefined ? 0 : 1,
    }
  }

  let invalidFieldCount = 0

  let displayName: string | null = null
  if (raw.displayName === null || raw.displayName === undefined) {
    displayName = null
  } else if (typeof raw.displayName === 'string') {
    const trimmed = raw.displayName.trim()
    displayName =
      trimmed.length > 0 ? trimmed.slice(0, MAX_DISPLAY_NAME_LENGTH) : null
  } else {
    invalidFieldCount += 1
  }

  const heightResult = sanitizeHeightPreference(raw.height)
  const height = heightResult === 'invalid' ? null : heightResult
  if (heightResult === 'invalid') invalidFieldCount += 1

  const weightResult = sanitizeWeightPreference(raw.weight)
  const weight = weightResult === 'invalid' ? null : weightResult
  if (weightResult === 'invalid') invalidFieldCount += 1

  let usualPeriodDurationDays: number | null = null
  if (
    raw.usualPeriodDurationDays === null ||
    raw.usualPeriodDurationDays === undefined
  ) {
    usualPeriodDurationDays = null
  } else if (isPositiveInteger(raw.usualPeriodDurationDays)) {
    usualPeriodDurationDays = raw.usualPeriodDurationDays
  } else {
    invalidFieldCount += 1
  }

  let usualCycleLengthDays: number | null = null
  if (
    raw.usualCycleLengthDays === null ||
    raw.usualCycleLengthDays === undefined
  ) {
    usualCycleLengthDays = null
  } else if (isPositiveInteger(raw.usualCycleLengthDays)) {
    usualCycleLengthDays = raw.usualCycleLengthDays
  } else {
    invalidFieldCount += 1
  }

  let regularity: CycleRegularity | null = null
  if (raw.regularity === null || raw.regularity === undefined) {
    regularity = null
  } else if (isValidRegularity(raw.regularity)) {
    regularity = raw.regularity
  } else {
    invalidFieldCount += 1
  }

  const onboardingCompleted =
    typeof raw.onboardingCompleted === 'boolean'
      ? raw.onboardingCompleted
      : fallbackOnboardingCompleted

  const profilePromptDismissed =
    typeof raw.profilePromptDismissed === 'boolean'
      ? raw.profilePromptDismissed
      : onboardingCompleted

  const showOvulationEstimates =
    typeof raw.showOvulationEstimates === 'boolean'
      ? raw.showOvulationEstimates
      : true

  return {
    cyclePreferences: {
      displayName,
      height,
      weight,
      usualPeriodDurationDays,
      usualCycleLengthDays,
      regularity,
      onboardingCompleted,
      profilePromptDismissed,
      showOvulationEstimates,
    },
    invalidFieldCount,
  }
}

type ParsedPayloadResult =
  | {
      ok: true
      sourceSchemaVersion: number
      data: StoredTrackerData
      skippedPeriodCount: number
      adjustedEndDateCount: number
      droppedLegacyFlowNoteCount: number
      migratedLegacyFlowCount: number
      legacyFlowNoteCount: number
      skippedLogCount: number
      prunedEmptyLogCount: number
      invalidPreferenceCount: number
      warningParts: string[]
      warning: StorageWarning | null
    }
  | {
      ok: false
      kind: 'corrupted' | 'unsupported-version'
      message: string
    }

/**
 * Shared validation & migration core used by BOTH `loadTrackerData` and
 * `parseImportedTrackerFile` so storage rules stay in one place.
 */
function parseAndValidateTrackerPayload(
  parsed: unknown,
  todayDate: DateString,
): ParsedPayloadResult {
  if (!isPlainObject(parsed)) {
    return {
      ok: false,
      kind: 'corrupted',
      message:
        'Saved browser data had an unexpected format and was ignored so the app can start safely.',
    }
  }

  const version = parsed.schemaVersion

  if (
    version !== 1 &&
    version !== 2 &&
    version !== 3 &&
    version !== TRACKER_STORAGE_SCHEMA_VERSION
  ) {
    return {
      ok: false,
      kind: 'unsupported-version',
      message:
        'Saved browser data uses an unsupported storage version and was not loaded. Nothing was overwritten automatically.',
    }
  }

  const fromLegacySchema = version === 1 || version === 2
  const periodResult = sanitizePeriodRecords(
    parsed.periodRecords,
    todayDate,
    fromLegacySchema,
  )
  const logResult = sanitizeLogsByDate(parsed.logsByDate)

  const preferencesResult =
    version === 1
      ? {
          cyclePreferences: createDefaultCyclePreferences(
            periodResult.periodRecords.length > 0,
          ),
          invalidFieldCount: 0,
        }
      : sanitizeCyclePreferences(
          parsed.cyclePreferences,
          periodResult.periodRecords.length > 0,
        )

  const warningParts: string[] = []

  if (periodResult.skippedCount > 0) {
    const noun = periodResult.skippedCount === 1 ? 'entry' : 'entries'
    warningParts.push(
      `${periodResult.skippedCount} invalid, duplicate, or future period ${noun}`,
    )
  }

  if (periodResult.adjustedEndDateCount > 0) {
    const noun =
      periodResult.adjustedEndDateCount === 1 ? 'end date' : 'end dates'
    warningParts.push(
      `${periodResult.adjustedEndDateCount} invalid period ${noun} (kept start date)`,
    )
  }

  if (periodResult.droppedLegacyFlowNoteCount > 0) {
    const noun =
      periodResult.droppedLegacyFlowNoteCount === 1 ? 'note' : 'notes'
    warningParts.push(
      `${periodResult.droppedLegacyFlowNoteCount} invalid legacy overall flow ${noun} ignored (kept period entry)`,
    )
  }

  if (logResult.skippedCount > 0) {
    const noun = logResult.skippedCount === 1 ? 'entry' : 'entries'
    warningParts.push(`${logResult.skippedCount} invalid symptom log ${noun}`)
  }

  if (logResult.prunedEmptyCount > 0) {
    const noun = logResult.prunedEmptyCount === 1 ? 'shell' : 'shells'
    warningParts.push(
      `${logResult.prunedEmptyCount} empty daily check-in ${noun} removed`,
    )
  }

  if (preferencesResult.invalidFieldCount > 0) {
    const noun =
      preferencesResult.invalidFieldCount === 1 ? 'preference' : 'preferences'
    warningParts.push(
      `${preferencesResult.invalidFieldCount} invalid cycle setup ${noun}`,
    )
  }

  let warning: StorageWarning | null = null
  if (warningParts.length > 0) {
    warning = {
      kind: 'partial-invalid',
      message: `${fromLegacySchema ? 'Updated storage format (nothing was deleted or converted into daily flow automatically). ' : ''}Some stored items were skipped during validation: ${warningParts.join(', ')}.`,
    }
  } else if (periodResult.migratedLegacyFlowCount > 0) {
    warning = {
      kind: 'migrated-legacy-flow',
      message:
        'Your saved data was loaded safely. Older overall flow values were preserved as read-only notes (not converted into daily entries) — going forward, log daily flow in Daily Check-in.',
    }
  } else if (version === 1) {
    warning = {
      kind: 'migrated-v1',
      message:
        'Your existing period entries and symptom logs were safely loaded into the updated format. Nothing was deleted or combined automatically — you can review closely spaced dates in Cycle History.',
    }
  }

  return {
    ok: true,
    sourceSchemaVersion: version,
    data: {
      schemaVersion: TRACKER_STORAGE_SCHEMA_VERSION,
      periodRecords: periodResult.periodRecords,
      logsByDate: logResult.logsByDate,
      cyclePreferences: preferencesResult.cyclePreferences,
    },
    skippedPeriodCount: periodResult.skippedCount,
    adjustedEndDateCount: periodResult.adjustedEndDateCount,
    droppedLegacyFlowNoteCount: periodResult.droppedLegacyFlowNoteCount,
    migratedLegacyFlowCount: periodResult.migratedLegacyFlowCount,
    legacyFlowNoteCount: periodResult.legacyFlowNoteCount,
    skippedLogCount: logResult.skippedCount,
    prunedEmptyLogCount: logResult.prunedEmptyCount,
    invalidPreferenceCount: preferencesResult.invalidFieldCount,
    warningParts,
    warning,
  }
}

function classifyStorageError(error: unknown): StorageError {
  if (
    error instanceof DOMException &&
    (error.name === 'QuotaExceededError' ||
      error.name === 'NS_ERROR_DOM_QUOTA_REACHED')
  ) {
    return {
      kind: 'quota-exceeded',
      message:
        'Browser storage is full. Changes are kept in memory for this session only and may not survive a refresh.',
    }
  }

  if (error instanceof DOMException && error.name === 'SecurityError') {
    return {
      kind: 'unavailable',
      message:
        'Browser storage is blocked in this browser session. Changes are kept in memory only and may not survive a refresh.',
    }
  }

  return {
    kind: 'unknown',
    message:
      'Changes could not be saved to browser storage. They are kept in memory for this session only and may not survive a refresh.',
  }
}

/**
 * Builds a complete, portable JSON export envelope containing every persisted
 * field (including any read-only `legacyOverallFlow` notes).
 */
export function buildExportPayload(
  data: StoredTrackerData,
  exportedAtIso: string = new Date().toISOString(),
): TrackerExportEnvelope {
  return {
    app: EXPORT_APP_IDENTIFIER,
    formatVersion: EXPORT_FORMAT_VERSION,
    exportedAt: exportedAtIso,
    schemaVersion: TRACKER_STORAGE_SCHEMA_VERSION,
    data: {
      schemaVersion: TRACKER_STORAGE_SCHEMA_VERSION,
      periodRecords: data.periodRecords.map((record) => ({ ...record })),
      logsByDate: Object.fromEntries(
        Object.entries(data.logsByDate).map(([date, entry]) => [
          date,
          {
            flow: entry.flow,
            mood: entry.mood,
            symptoms: [...entry.symptoms],
          },
        ]),
      ),
      cyclePreferences: {
        ...data.cyclePreferences,
        height: data.cyclePreferences.height
          ? { ...data.cyclePreferences.height }
          : null,
        weight: data.cyclePreferences.weight
          ? { ...data.cyclePreferences.weight }
          : null,
      },
    },
  }
}

export function formatExportFilename(todayDate: DateString): string {
  return `period-tracker-backup-${todayDate}.json`
}

/**
 * Validates and previews a JSON backup file strictly using the same
 * sanitization and migration logic as `loadTrackerData`.
 * Accepts both the standard export envelope and raw `localStorage` payloads.
 */
export function parseImportedTrackerFile(
  rawJson: string,
  todayDate: DateString,
): ImportParseResult {
  if (rawJson.trim() === '') {
    return {
      ok: false,
      message: 'Selected file is empty. Please choose a valid JSON backup.',
    }
  }

  let parsed: unknown
  try {
    parsed = JSON.parse(rawJson)
  } catch {
    return {
      ok: false,
      message:
        'Could not parse JSON file. Make sure you selected an unmodified Period Tracker backup.',
    }
  }

  if (!isPlainObject(parsed)) {
    return {
      ok: false,
      message:
        'This file does not match the Period Tracker backup format.',
    }
  }

  let payloadToValidate: unknown = parsed
  let exportedAt: string | null = null

  // Handle wrapped export envelope (preferred format).
  if ('app' in parsed || 'data' in parsed) {
    if (parsed.app !== EXPORT_APP_IDENTIFIER) {
      return {
        ok: false,
        message:
          'This JSON file is not a Period Tracker backup (missing or unexpected app identifier).',
      }
    }

    if (parsed.formatVersion !== EXPORT_FORMAT_VERSION) {
      return {
        ok: false,
        message:
          'This backup is missing or uses an unsupported export format version and cannot be restored safely.',
      }
    }

    if (!isPlainObject(parsed.data)) {
      return {
        ok: false,
        message:
          'This backup file is missing its data payload and cannot be restored.',
      }
    }

    if (
      parsed.schemaVersion !== undefined &&
      parsed.schemaVersion !== parsed.data.schemaVersion
    ) {
      return {
        ok: false,
        message:
          'This backup has mismatched schema versions between its header and data payload and cannot be restored safely.',
      }
    }

    if (typeof parsed.exportedAt === 'string') {
      const parsedTime = Date.parse(parsed.exportedAt)
      if (!Number.isNaN(parsedTime)) {
        exportedAt = parsed.exportedAt
      }
    }

    payloadToValidate = parsed.data
  }

  const result = parseAndValidateTrackerPayload(payloadToValidate, todayDate)
  if (!result.ok) {
    return {
      ok: false,
      message:
        result.kind === 'unsupported-version'
          ? 'This backup uses an unsupported storage schema version and was not restored.'
          : 'This backup file has an invalid structure and was not restored.',
    }
  }

  const summary = calculateCycleSummary(result.data.periodRecords, todayDate)
  const overlappingPairCount = summary.issues.overlappingPeriods.length

  const warnings: string[] = [...result.warningParts]
  if (result.migratedLegacyFlowCount > 0) {
    warnings.push(
      `${result.migratedLegacyFlowCount} older overall flow ${
        result.migratedLegacyFlowCount === 1 ? 'value' : 'values'
      } preserved as read-only notes (not converted to daily flow)`,
    )
  }
  if (overlappingPairCount > 0) {
    warnings.push(
      `${overlappingPairCount} overlapping period ${
        overlappingPairCount === 1 ? 'pair' : 'pairs'
      } detected (preserved for review in Cycle History)`,
    )
  }

  return {
    ok: true,
    preview: {
      data: result.data,
      sourceSchemaVersion: result.sourceSchemaVersion,
      exportedAt,
      warnings,
      skippedPeriodCount: result.skippedPeriodCount,
      adjustedEndDateCount: result.adjustedEndDateCount,
      droppedLegacyFlowNoteCount: result.droppedLegacyFlowNoteCount,
      migratedLegacyFlowCount: result.migratedLegacyFlowCount,
      legacyFlowNoteCount: result.legacyFlowNoteCount,
      skippedLogCount: result.skippedLogCount,
      prunedEmptyLogCount: result.prunedEmptyLogCount,
      invalidPreferenceCount: result.invalidPreferenceCount,
      overlappingPairCount,
    },
  }
}

/**
 * Loads, migrates (v1/v2/v3 -> v4), and validates locally stored tracker data.
 * Never fabricates daily flow entries from old overall flow values and never
 * logs personal tracking data to the console.
 */
export function loadTrackerData(todayDate: DateString): {
  data: StoredTrackerData
  warning: StorageWarning | null
  storageBlockedReason: UnreadableStorageReason | null
} {
  let rawJson: string | null

  try {
    rawJson = window.localStorage.getItem(TRACKER_STORAGE_KEY)
  } catch {
    unreadableStorageGuard = null
    return {
      data: createEmptyTrackerData(),
      warning: {
        kind: 'unavailable',
        message:
          'Browser storage is unavailable or blocked. Any entries you make will remain in memory only until you refresh.',
      },
      storageBlockedReason: null,
    }
  }

  if (rawJson === null) {
    unreadableStorageGuard = null
    return { data: createEmptyTrackerData(), warning: null, storageBlockedReason: null }
  }

  let parsed: unknown
  try {
    parsed = JSON.parse(rawJson)
  } catch {
    unreadableStorageGuard = 'corrupted'
    return {
      data: createEmptyTrackerData(),
      warning: {
        kind: 'corrupted',
        message:
          'Saved browser data could not be read. Automatic saving is paused to protect your existing data — download a raw recovery copy or clear local data in Settings.',
      },
      storageBlockedReason: 'corrupted',
    }
  }

  const result = parseAndValidateTrackerPayload(parsed, todayDate)
  if (!result.ok) {
    unreadableStorageGuard = result.kind
    return {
      data: createEmptyTrackerData(),
      warning: {
        kind: result.kind,
        message:
          result.kind === 'unsupported-version'
            ? 'Saved browser data uses an unsupported storage version. Automatic saving is paused so nothing is overwritten — download a raw recovery copy or clear local data in Settings.'
            : 'Saved browser data had an unexpected format. Automatic saving is paused so nothing is overwritten — download a raw recovery copy or clear local data in Settings.',
      },
      storageBlockedReason: result.kind,
    }
  }

  unreadableStorageGuard = null
  return {
    data: result.data,
    warning: result.warning,
    storageBlockedReason: null,
  }
}

/**
 * Persists tracker data (schema v4) to browser localStorage.
 * Refuses to overwrite unreadable or unsupported-version existing data.
 * Never logs personal tracking records to the console.
 */
export function saveTrackerData(
  data: StoredTrackerData,
): { ok: true } | { ok: false; error: StorageError } {
  if (unreadableStorageGuard !== null) {
    return {
      ok: false,
      error: {
        kind: 'protected',
        message:
          'Saving is paused to protect unreadable or newer-version data already in this browser. Download a raw recovery copy or clear local data in Settings before saving.',
      },
    }
  }

  try {
    window.localStorage.setItem(TRACKER_STORAGE_KEY, JSON.stringify(data))
    return { ok: true }
  } catch (error) {
    return { ok: false, error: classifyStorageError(error) }
  }
}

/**
 * Removes all locally stored tracker data (records, symptom logs, and preferences)
 * from this browser and releases any unreadable-data write guard.
 */
export function clearTrackerData():
  | { ok: true }
  | { ok: false; error: StorageError } {
  try {
    window.localStorage.removeItem(TRACKER_STORAGE_KEY)
    unreadableStorageGuard = null
    return { ok: true }
  } catch (error) {
    return { ok: false, error: classifyStorageError(error) }
  }
}
