import {
  addDays,
  compareDateStrings,
  diffInDays,
  isValidDateString,
} from './dateUtils.js'
import {
  CYCLE_PREDICTION_DISCLAIMER,
  type CycleConfidence,
  type CycleDataIssues,
  type CycleInterval,
  type CycleSummary,
  type DateString,
  type EstimateNextPeriodOptions,
  type NextPeriodEstimate,
  type NormalizePeriodOptions,
  type PeriodRecord,
} from './types.js'

/**
 * Default fallback cycle length (in days) used ONLY when exactly one valid period
 * start date is recorded (0 completed cycles).
 */
export const DEFAULT_FALLBACK_CYCLE_LENGTH = 28

/**
 * Maximum number of most recent completed cycle intervals used in averages and variability.
 */
export const MAX_RECENT_CYCLES_FOR_AVERAGE = 6

/**
 * Default window half-width (in days) used when falling back with only 1 recorded period.
 * Window formula: `estimatedStartDate ± 4 days`.
 */
export const FALLBACK_WINDOW_BUFFER_DAYS = 4

export const MIN_HISTORY_WINDOW_BUFFER_DAYS = 1
export const LIMITED_HISTORY_MIN_BUFFER_DAYS = 3
export const MAX_WINDOW_BUFFER_DAYS = 7

function clamp(value: number, min: number, max: number): number {
  return Math.min(Math.max(value, min), max)
}

/**
 * Validates `fallbackCycleLength`: must be a finite positive integer (`>= 1`).
 * Rejects `0`, negative numbers, floats, `NaN`, and `Infinity`.
 */
export function validateFallbackCycleLength(value: number): number {
  if (typeof value !== 'number' || !Number.isInteger(value) || value < 1) {
    throw new RangeError(
      `Invalid fallbackCycleLength "${String(value)}". Expected a positive integer (>= 1).`,
    )
  }

  return value
}

/**
 * Computes the rounded arithmetic mean of a non-empty array of numbers.
 */
function calculateMean(values: number[]): number {
  const sum = values.reduce((total, current) => total + current, 0)
  return sum / values.length
}

/**
 * Computes the rounded population standard deviation of cycle lengths.
 * Returns `null` when fewer than 2 values are present because spread cannot be measured from 0–1 value.
 */
function calculateVariabilityDays(values: number[]): number | null {
  if (values.length < 2) return null

  const mean = calculateMean(values)
  const squaredDiffs = values.map((value) => (value - mean) ** 2)
  const variance = calculateMean(squaredDiffs)

  return Math.round(Math.sqrt(variance))
}

/**
 * Validates, deduplicates, and chronologically sorts period records.
 *
 * Rules:
 * - Records with invalid `startDate` are excluded and reported in `issues.invalidRecords`.
 * - Records with invalid `endDate` or `endDate < startDate` keep their valid `startDate`
 *   with `endDate` stripped and are reported in `issues.invalidEndDates`.
 * - When a valid `today` is supplied, `startDate > today` records are separated into
 *   `issues.futureStartDates` so they do not affect current-cycle calculations.
 * - Duplicate `startDate`s are collapsed into one entry (preferring a record with a valid
 *   `endDate`) and listed in `issues.duplicateStartDates`.
 */
export function normalizePeriodRecords(
  records: readonly PeriodRecord[],
  options: NormalizePeriodOptions = {},
): { validPeriods: PeriodRecord[]; issues: CycleDataIssues } {
  const hasValidToday =
    options.today !== undefined && isValidDateString(options.today)
  const today = hasValidToday ? options.today : undefined

  const issues: CycleDataIssues = {
    invalidRecords: [],
    invalidEndDates: [],
    duplicateStartDates: [],
    futureStartDates: [],
  }

  const byStartDate = new Map<DateString, PeriodRecord>()
  const reportedDuplicates = new Set<DateString>()

  for (const record of records) {
    if (!record || !isValidDateString(record.startDate)) {
      issues.invalidRecords.push(record)
      continue
    }

    let cleanedRecord: PeriodRecord = { startDate: record.startDate }

    if (record.endDate !== undefined) {
      const endDateValid =
        isValidDateString(record.endDate) &&
        compareDateStrings(record.endDate, record.startDate) >= 0

      if (endDateValid) {
        cleanedRecord = {
          startDate: record.startDate,
          endDate: record.endDate,
        }
      } else {
        issues.invalidEndDates.push(record)
      }
    }

    if (today !== undefined && compareDateStrings(cleanedRecord.startDate, today) > 0) {
      issues.futureStartDates.push(cleanedRecord.startDate)
      continue
    }

    const existing = byStartDate.get(cleanedRecord.startDate)
    if (existing) {
      if (!reportedDuplicates.has(cleanedRecord.startDate)) {
        reportedDuplicates.add(cleanedRecord.startDate)
        issues.duplicateStartDates.push(cleanedRecord.startDate)
      }

      // Prefer keeping a valid endDate if the first duplicate did not have one.
      if (!existing.endDate && cleanedRecord.endDate) {
        byStartDate.set(cleanedRecord.startDate, cleanedRecord)
      }
      continue
    }

    byStartDate.set(cleanedRecord.startDate, cleanedRecord)
  }

  const validPeriods = Array.from(byStartDate.values()).sort((a, b) =>
    compareDateStrings(a.startDate, b.startDate),
  )

  return { validPeriods, issues }
}

/**
 * Calculates consecutive cycle intervals from sorted, deduplicated period records.
 * `lengthDays` is the calendar-day difference between one `startDate` and the next.
 * Keeps all valid positive intervals without making medical assumptions.
 */
export function calculateCycleIntervals(
  sortedPeriods: readonly PeriodRecord[],
): CycleInterval[] {
  const intervals: CycleInterval[] = []

  for (let i = 0; i < sortedPeriods.length - 1; i += 1) {
    const current = sortedPeriods[i]
    const next = sortedPeriods[i + 1]

    if (!current || !next) continue

    const lengthDays = diffInDays(current.startDate, next.startDate)
    if (lengthDays <= 0) continue

    intervals.push({
      startDate: current.startDate,
      nextStartDate: next.startDate,
      lengthDays,
    })
  }

  return intervals
}

/**
 * Calculates the current cycle day (1-indexed) from the latest valid period start date.
 * - On the start date itself, returns `1`.
 * - Returns `null` if no start date exists, either date is invalid, or `latestStartDate > today`.
 */
export function calculateCurrentCycleDay(
  latestStartDate: DateString | null,
  today: DateString,
): number | null {
  if (!latestStartDate || !isValidDateString(latestStartDate)) return null
  if (!isValidDateString(today)) return null

  const daysSinceStart = diffInDays(latestStartDate, today)
  if (daysSinceStart < 0) return null

  return daysSinceStart + 1
}

/**
 * Determines confidence based on number of completed cycles and historical variability.
 *
 * NOTE: `'high'` means **historical consistency only** — it does NOT imply medical
 * reliability, guaranteed cycle phases, or exact prediction accuracy.
 */
function classifyConfidence(
  cycleCount: number,
  variabilityDays: number | null,
): CycleConfidence {
  if (cycleCount <= 0) return 'low'
  if (cycleCount <= 2) return 'low'

  const spread = variabilityDays ?? 0
  if (spread > 5) return 'low'

  if (cycleCount >= MAX_RECENT_CYCLES_FOR_AVERAGE && spread <= 2) {
    return 'high'
  }

  return 'medium'
}

/**
 * Estimates the next period start date and window from normalized periods and cycle intervals.
 *
 * Exact window calculation formula:
 * - `estimatedStartDate = addDays(latestPeriodStartDate, estimatedCycleLength)`
 * - `windowStartDate = addDays(estimatedStartDate, -windowBufferDays)`
 * - `windowEndDate = addDays(estimatedStartDate, +windowBufferDays)`
 *
 * Buffer (`windowBufferDays`) rules:
 * - **0 valid periods:** no estimate (`null` dates, `confidence: 'insufficient'`).
 * - **1 valid period (0 completed cycles):** uses validated `fallbackCycleLength` (default `28`),
 *   marked as `usedFallbackDefault: true`, `confidence: 'low'`, `windowBufferDays = 4`
 *   (`±4` days). Clearly explained as a default estimate due to insufficient history.
 * - **1–2 completed cycles:** `confidence: 'low'`,
 *   `windowBufferDays = clamp(max(variabilityDays ?? 0, 3), 3, 7)` (at least `±3` days).
 * - **3+ completed cycles:** uses up to the last 6 completed cycles,
 *   `windowBufferDays = clamp(variabilityDays ?? 0, 1, 7)` (at least `±1` day).
 */
export function estimateNextPeriod(
  validPeriods: readonly PeriodRecord[],
  cycles: readonly CycleInterval[],
  options: EstimateNextPeriodOptions = {},
): NextPeriodEstimate {
  const fallbackCycleLength = validateFallbackCycleLength(
    options.fallbackCycleLength ?? DEFAULT_FALLBACK_CYCLE_LENGTH,
  )

  const latestPeriod = validPeriods[validPeriods.length - 1]

  if (!latestPeriod) {
    return {
      estimatedStartDate: null,
      windowStartDate: null,
      windowEndDate: null,
      estimatedCycleLength: null,
      variabilityDays: null,
      windowBufferDays: null,
      confidence: 'insufficient',
      basedOnCycles: 0,
      usedFallbackDefault: false,
      explanation:
        'Insufficient history: record at least one period start date to see an estimate.',
      disclaimer: CYCLE_PREDICTION_DISCLAIMER,
    }
  }

  if (cycles.length === 0) {
    const estimatedStartDate = addDays(
      latestPeriod.startDate,
      fallbackCycleLength,
    )
    const windowBufferDays = FALLBACK_WINDOW_BUFFER_DAYS

    return {
      estimatedStartDate,
      windowStartDate: addDays(estimatedStartDate, -windowBufferDays),
      windowEndDate: addDays(estimatedStartDate, windowBufferDays),
      estimatedCycleLength: fallbackCycleLength,
      variabilityDays: null,
      windowBufferDays,
      confidence: 'low',
      basedOnCycles: 0,
      usedFallbackDefault: true,
      explanation: `Default estimate based on insufficient history: only 1 recorded period exists, so a ${fallbackCycleLength}-day default interval (±${windowBufferDays} days) is used. This is not a reliable prediction.`,
      disclaimer: CYCLE_PREDICTION_DISCLAIMER,
    }
  }

  const recentCycles = cycles.slice(-MAX_RECENT_CYCLES_FOR_AVERAGE)
  const lengths = recentCycles.map((cycle) => cycle.lengthDays)
  const estimatedCycleLength = Math.round(calculateMean(lengths))
  const variabilityDays = calculateVariabilityDays(lengths)

  const windowBufferDays =
    recentCycles.length <= 2
      ? clamp(
          Math.max(variabilityDays ?? 0, LIMITED_HISTORY_MIN_BUFFER_DAYS),
          LIMITED_HISTORY_MIN_BUFFER_DAYS,
          MAX_WINDOW_BUFFER_DAYS,
        )
      : clamp(
          variabilityDays ?? 0,
          MIN_HISTORY_WINDOW_BUFFER_DAYS,
          MAX_WINDOW_BUFFER_DAYS,
        )

  const confidence = classifyConfidence(recentCycles.length, variabilityDays)
  const estimatedStartDate = addDays(
    latestPeriod.startDate,
    estimatedCycleLength,
  )
  const windowStartDate = addDays(estimatedStartDate, -windowBufferDays)
  const windowEndDate = addDays(estimatedStartDate, windowBufferDays)

  const cycleLabel = recentCycles.length === 1 ? 'cycle' : 'cycles'
  const consistencyNote =
    confidence === 'high'
      ? ' Historical consistency only — not a guarantee of accuracy.'
      : ''

  return {
    estimatedStartDate,
    windowStartDate,
    windowEndDate,
    estimatedCycleLength,
    variabilityDays,
    windowBufferDays,
    confidence,
    basedOnCycles: recentCycles.length,
    usedFallbackDefault: false,
    explanation: `Based on your last ${recentCycles.length} completed ${cycleLabel} averaging ${estimatedCycleLength} days (±${windowBufferDays}-day window).${consistencyNote}`,
    disclaimer: CYCLE_PREDICTION_DISCLAIMER,
  }
}

/**
 * Orchestrates normalization, cycle-interval derivation, current cycle day,
 * and next-period estimation into a single deterministic summary.
 */
export function calculateCycleSummary(
  records: readonly PeriodRecord[],
  today: DateString,
  options: EstimateNextPeriodOptions = {},
): CycleSummary {
  // Validate fallback upfront so invalid options fail loudly even when history has 0 or 2+ periods.
  const fallbackCycleLength = validateFallbackCycleLength(
    options.fallbackCycleLength ?? DEFAULT_FALLBACK_CYCLE_LENGTH,
  )

  const { validPeriods, issues } = normalizePeriodRecords(records, { today })
  const cycles = calculateCycleIntervals(validPeriods)
  const latestPeriodStartDate =
    validPeriods[validPeriods.length - 1]?.startDate ?? null

  const recentCycles = cycles.slice(-MAX_RECENT_CYCLES_FOR_AVERAGE)
  const averageCycleLength =
    recentCycles.length > 0
      ? Math.round(calculateMean(recentCycles.map((cycle) => cycle.lengthDays)))
      : null

  const currentCycleDay = calculateCurrentCycleDay(latestPeriodStartDate, today)
  const nextPeriodEstimate = estimateNextPeriod(validPeriods, cycles, {
    fallbackCycleLength,
  })

  return {
    validPeriods,
    cycles,
    averageCycleLength,
    currentCycleDay,
    latestPeriodStartDate,
    nextPeriodEstimate,
    issues,
    disclaimer: CYCLE_PREDICTION_DISCLAIMER,
  }
}
