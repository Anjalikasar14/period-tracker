import { compareDateStrings, isValidDateString } from '@period-tracker/shared'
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
  type MoodOption,
  type PeriodFlowLevel,
  type PeriodLogEntry,
  type StorageError,
  type StorageWarning,
  type StoredTrackerData,
  type WeightPreference,
} from '../types/tracker'

export const TRACKER_STORAGE_KEY = 'period-tracker-data'
export const MAX_DISPLAY_NAME_LENGTH = 40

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

function sanitizeHeightPreference(raw: unknown): HeightPreference | null | 'invalid' {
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

function sanitizeWeightPreference(raw: unknown): WeightPreference | null | 'invalid' {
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
  migratedLegacyFlowCount: number
} {
  if (!Array.isArray(raw)) {
    return {
      periodRecords: [],
      skippedCount: raw === undefined ? 0 : 1,
      adjustedEndDateCount: 0,
      migratedLegacyFlowCount: 0,
    }
  }

  const byStartDate = new Map<DateString, PeriodLogEntry>()
  let skippedCount = 0
  let adjustedEndDateCount = 0
  let migratedLegacyFlowCount = 0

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
    } else if (fromLegacySchema && isValidPeriodFlowLevel(item.flow)) {
      cleanedEntry = {
        ...cleanedEntry,
        legacyOverallFlow: item.flow,
      }
      migratedLegacyFlowCount += 1
    } else if (item.legacyOverallFlow !== undefined) {
      skippedCount += 1
    }

    if (byStartDate.has(startDate)) {
      skippedCount += 1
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
    migratedLegacyFlowCount,
  }
}

function sanitizeLogsByDate(raw: unknown): {
  logsByDate: Record<DateString, DailyLogEntry>
  skippedCount: number
} {
  if (!isPlainObject(raw)) {
    return {
      logsByDate: {},
      skippedCount: raw === undefined ? 0 : 1,
    }
  }

  const logsByDate: Record<DateString, DailyLogEntry> = {}
  let skippedCount = 0

  for (const [dateKey, entry] of Object.entries(raw)) {
    if (!isValidDateString(dateKey) || !isPlainObject(entry)) {
      skippedCount += 1
      continue
    }

    const flowValid =
      entry.flow === null ||
      entry.flow === undefined ||
      isValidFlowLevel(entry.flow)
    const moodValid = entry.mood === null || isValidMoodOption(entry.mood)
    const rawSymptoms = entry.symptoms

    if (!flowValid || !moodValid || !Array.isArray(rawSymptoms)) {
      skippedCount += 1
      continue
    }

    const normalizedFlow: FlowLevel | null =
      entry.flow === null || entry.flow === undefined
        ? null
        : (entry.flow as FlowLevel)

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

    logsByDate[dateKey] = {
      flow: normalizedFlow,
      mood: entry.mood === null ? null : (entry.mood as MoodOption),
      symptoms: uniqueSymptoms,
    }
  }

  return { logsByDate, skippedCount }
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
 * Loads, migrates (v1/v2/v3 -> v4), and validates locally stored tracker data.
 * Never fabricates daily flow entries from old overall flow values and never
 * logs personal tracking data to the console.
 */
export function loadTrackerData(todayDate: DateString): {
  data: StoredTrackerData
  warning: StorageWarning | null
} {
  let rawJson: string | null

  try {
    rawJson = window.localStorage.getItem(TRACKER_STORAGE_KEY)
  } catch {
    return {
      data: createEmptyTrackerData(),
      warning: {
        kind: 'unavailable',
        message:
          'Browser storage is unavailable or blocked. Any entries you make will remain in memory only until you refresh.',
      },
    }
  }

  if (rawJson === null) {
    return { data: createEmptyTrackerData(), warning: null }
  }

  let parsed: unknown
  try {
    parsed = JSON.parse(rawJson)
  } catch {
    return {
      data: createEmptyTrackerData(),
      warning: {
        kind: 'corrupted',
        message:
          'Saved browser data could not be read and was ignored so the app can start safely. Saving a new entry will overwrite it.',
      },
    }
  }

  if (!isPlainObject(parsed)) {
    return {
      data: createEmptyTrackerData(),
      warning: {
        kind: 'corrupted',
        message:
          'Saved browser data had an unexpected format and was ignored so the app can start safely.',
      },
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
      data: createEmptyTrackerData(),
      warning: {
        kind: 'unsupported-version',
        message:
          'Saved browser data uses an unsupported storage version and was not loaded. Nothing was overwritten automatically.',
      },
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

  if (logResult.skippedCount > 0) {
    const noun = logResult.skippedCount === 1 ? 'entry' : 'entries'
    warningParts.push(`${logResult.skippedCount} invalid symptom log ${noun}`)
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
    data: {
      schemaVersion: TRACKER_STORAGE_SCHEMA_VERSION,
      periodRecords: periodResult.periodRecords,
      logsByDate: logResult.logsByDate,
      cyclePreferences: preferencesResult.cyclePreferences,
    },
    warning,
  }
}

/**
 * Persists tracker data (schema v3) to browser localStorage.
 * Never logs personal tracking records to the console.
 */
export function saveTrackerData(
  data: StoredTrackerData,
): { ok: true } | { ok: false; error: StorageError } {
  try {
    window.localStorage.setItem(TRACKER_STORAGE_KEY, JSON.stringify(data))
    return { ok: true }
  } catch (error) {
    return { ok: false, error: classifyStorageError(error) }
  }
}

/**
 * Removes all locally stored tracker data (records, symptom logs, and preferences)
 * from this browser.
 */
export function clearTrackerData():
  | { ok: true }
  | { ok: false; error: StorageError } {
  try {
    window.localStorage.removeItem(TRACKER_STORAGE_KEY)
    return { ok: true }
  } catch (error) {
    return { ok: false, error: classifyStorageError(error) }
  }
}
