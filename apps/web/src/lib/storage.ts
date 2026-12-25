import { compareDateStrings, isValidDateString } from '@period-tracker/shared'
import {
  FLOW_OPTIONS,
  MOOD_OPTIONS,
  PERIOD_FLOW_OPTIONS,
  SYMPTOM_OPTIONS,
} from '../data/mockData'
import {
  TRACKER_STORAGE_SCHEMA_VERSION,
  type DailyLogEntry,
  type DateString,
  type FlowLevel,
  type MoodOption,
  type PeriodFlowLevel,
  type PeriodLogEntry,
  type StorageError,
  type StorageWarning,
  type StoredTrackerData,
} from '../types/tracker'

export const TRACKER_STORAGE_KEY = 'period-tracker-data'

const VALID_FLOW_LEVELS = new Set<string>(FLOW_OPTIONS.map((o) => o.value))
const VALID_PERIOD_FLOW_LEVELS = new Set<string>(
  PERIOD_FLOW_OPTIONS.map((o) => o.value),
)
const VALID_MOODS = new Set<string>(MOOD_OPTIONS.map((o) => o.value))
const VALID_SYMPTOM_IDS = new Set<string>(SYMPTOM_OPTIONS.map((o) => o.id))

function createEmptyTrackerData(): StoredTrackerData {
  return {
    schemaVersion: TRACKER_STORAGE_SCHEMA_VERSION,
    periodRecords: [],
    logsByDate: {},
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

function sanitizePeriodRecords(
  raw: unknown,
  todayDate: DateString,
): {
  periodRecords: PeriodLogEntry[]
  skippedCount: number
  adjustedEndDateCount: number
} {
  if (!Array.isArray(raw)) {
    return {
      periodRecords: [],
      skippedCount: raw === undefined ? 0 : 1,
      adjustedEndDateCount: 0,
    }
  }

  const byStartDate = new Map<DateString, PeriodLogEntry>()
  let skippedCount = 0
  let adjustedEndDateCount = 0

  for (const item of raw) {
    if (!isPlainObject(item)) {
      skippedCount += 1
      continue
    }

    const { startDate, flow, endDate } = item

    if (
      !isValidDateString(startDate) ||
      compareDateStrings(startDate, todayDate) > 0 ||
      !isValidPeriodFlowLevel(flow)
    ) {
      skippedCount += 1
      continue
    }

    let cleanedEntry: PeriodLogEntry = { startDate, flow }

    if (endDate !== undefined) {
      if (
        isValidDateString(endDate) &&
        compareDateStrings(endDate, startDate) >= 0 &&
        compareDateStrings(endDate, todayDate) <= 0
      ) {
        cleanedEntry = { startDate, flow, endDate }
      } else {
        adjustedEndDateCount += 1
      }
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

  return { periodRecords, skippedCount, adjustedEndDateCount }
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

    const flow = isValidFlowLevel(entry.flow) ? entry.flow : null
    const moodValid = entry.mood === null || isValidMoodOption(entry.mood)
    const rawSymptoms = entry.symptoms

    if (flow === null || !moodValid || !Array.isArray(rawSymptoms)) {
      skippedCount += 1
      continue
    }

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
      flow,
      mood: entry.mood === null ? null : (entry.mood as MoodOption),
      symptoms: uniqueSymptoms,
    }
  }

  return { logsByDate, skippedCount }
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
 * Loads and validates locally stored tracker data without logging personal records.
 * Returns a warning whenever stored data is corrupted, unsupported, unavailable,
 * or partially skipped during validation.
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

  if (parsed.schemaVersion !== TRACKER_STORAGE_SCHEMA_VERSION) {
    return {
      data: createEmptyTrackerData(),
      warning: {
        kind: 'unsupported-version',
        message:
          'Saved browser data uses an unsupported storage version and was not loaded. Nothing was overwritten automatically.',
      },
    }
  }

  const periodResult = sanitizePeriodRecords(parsed.periodRecords, todayDate)
  const logResult = sanitizeLogsByDate(parsed.logsByDate)

  const warningParts: string[] = []

  if (periodResult.skippedCount > 0) {
    const noun = periodResult.skippedCount === 1 ? 'record' : 'records'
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

  const warning: StorageWarning | null =
    warningParts.length > 0
      ? {
          kind: 'partial-invalid',
          message: `Some stored items were skipped during validation: ${warningParts.join(', ')}.`,
        }
      : null

  return {
    data: {
      schemaVersion: TRACKER_STORAGE_SCHEMA_VERSION,
      periodRecords: periodResult.periodRecords,
      logsByDate: logResult.logsByDate,
    },
    warning,
  }
}

/**
 * Persists tracker data to browser localStorage.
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
 * Removes all locally stored tracker data from this browser.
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
