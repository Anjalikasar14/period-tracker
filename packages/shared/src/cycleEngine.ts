import {
  addDays,
  compareDateStrings,
  diffInDays,
  isValidDateString,
} from './dateUtils.js'
import {
  CYCLE_PREDICTION_DISCLAIMER,
  OVULATION_ESTIMATE_DISCLAIMER,
  type CloseStartGroup,
  type CycleConfidence,
  type CycleDataIssues,
  type CycleInterval,
  type CycleRegularity,
  type CycleSummary,
  type DateString,
  type EstimateNextPeriodOptions,
  type NextPeriodEstimate,
  type NormalizePeriodOptions,
  type OverlappingPeriodPair,
  type OvulationEstimate,
  type PeriodRecord,
} from './types.js'

/**
 * Default fallback cycle length (in days) used ONLY when exactly one valid period
 * start date is recorded (0 completed cycles) and no user preference is supplied.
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

/**
 * Default threshold (in days) for **non-destructive review suggestions** only.
 * Not a medical rule; records within this gap are never automatically merged or deleted.
 */
export const CLOSE_START_REVIEW_GAP_DAYS = 10

/**
 * General textbook luteal-phase offset used strictly for calendar approximations.
 * Actual ovulation varies widely by person and cycle and is NOT confirmed by calendar math.
 */
export const ESTIMATED_LUTEAL_OFFSET_DAYS = 14

/**
 * General 6-day estimated fertile window: 5 days before through estimated ovulation day (`[O - 5, O]`).
 */
export const FERTILE_WINDOW_DAYS_BEFORE_OVULATION = 5

/**
 * Minimum estimated cycle length required so `estimatedStartDate - 14` stays after the period start.
 */
export const MIN_CYCLE_LENGTH_FOR_OVULATION_ESTIMATE = 15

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
 * Computes the inclusive duration (in calendar days) of a single period episode.
 * Example: `2026-12-20` to `2026-12-25` = `6` days; same start/end = `1` day.
 * Returns `null` when `endDate` is missing, invalid, or before `startDate`.
 */
export function calculatePeriodDuration(record: PeriodRecord): number | null {
  if (!record.endDate) return null
  if (
    !isValidDateString(record.startDate) ||
    !isValidDateString(record.endDate)
  ) {
    return null
  }

  const diff = diffInDays(record.startDate, record.endDate)
  if (diff < 0) return null

  return diff + 1
}

/**
 * Returns `true` if two period episodes have overlapping inclusive calendar ranges.
 * An episode without an `endDate` occupies its `startDate` day for overlap checking.
 */
export function episodesOverlap(a: PeriodRecord, b: PeriodRecord): boolean {
  if (
    !isValidDateString(a.startDate) ||
    !isValidDateString(b.startDate)
  ) {
    return false
  }

  const aEnd =
    a.endDate &&
    isValidDateString(a.endDate) &&
    compareDateStrings(a.endDate, a.startDate) >= 0
      ? a.endDate
      : a.startDate

  const bEnd =
    b.endDate &&
    isValidDateString(b.endDate) &&
    compareDateStrings(b.endDate, b.startDate) >= 0
      ? b.endDate
      : b.startDate

  return (
    compareDateStrings(a.startDate, bEnd) <= 0 &&
    compareDateStrings(b.startDate, aEnd) <= 0
  )
}

function findOverlappingPairs(
  sortedPeriods: readonly PeriodRecord[],
): OverlappingPeriodPair[] {
  const pairs: OverlappingPeriodPair[] = []

  for (let i = 0; i < sortedPeriods.length - 1; i += 1) {
    const current = sortedPeriods[i]
    if (!current) continue

    for (let j = i + 1; j < sortedPeriods.length; j += 1) {
      const candidate = sortedPeriods[j]
      if (!candidate) continue

      if (episodesOverlap(current, candidate)) {
        pairs.push({
          firstStartDate: current.startDate,
          secondStartDate: candidate.startDate,
        })
      } else {
        break
      }
    }
  }

  return pairs
}

/**
 * Identifies groups of consecutive sorted period start dates separated by at most
 * `maxGapDays` calendar days (default `10`).
 *
 * IMPORTANT: This is strictly a **non-destructive review suggestion** helper.
 * It is NOT a medical rule and never modifies, merges, or deletes records.
 */
export function findCloseStartGroups(
  sortedPeriods: readonly PeriodRecord[],
  maxGapDays: number = CLOSE_START_REVIEW_GAP_DAYS,
): CloseStartGroup[] {
  if (!Number.isInteger(maxGapDays) || maxGapDays < 1) {
    throw new RangeError(
      `Invalid maxGapDays "${String(maxGapDays)}". Expected a positive integer (>= 1).`,
    )
  }

  const valid = sortedPeriods.filter((record) =>
    isValidDateString(record.startDate),
  )
  const ordered = [...valid].sort((a, b) =>
    compareDateStrings(a.startDate, b.startDate),
  )

  const groups: CloseStartGroup[] = []
  let currentGroup: PeriodRecord[] = []

  for (const record of ordered) {
    const prev = currentGroup[currentGroup.length - 1]

    if (!prev) {
      currentGroup = [record]
      continue
    }

    const prevEffectiveEnd =
      prev.endDate &&
      isValidDateString(prev.endDate) &&
      compareDateStrings(prev.endDate, prev.startDate) >= 0
        ? prev.endDate
        : prev.startDate

    const gapFromStart = diffInDays(prev.startDate, record.startDate)
    const gapFromEnd = diffInDays(prevEffectiveEnd, record.startDate)

    if (gapFromStart <= maxGapDays || gapFromEnd <= 0) {
      currentGroup.push(record)
    } else {
      if (currentGroup.length >= 2) {
        groups.push(toCloseStartGroup(currentGroup))
      }
      currentGroup = [record]
    }
  }

  if (currentGroup.length >= 2) {
    groups.push(toCloseStartGroup(currentGroup))
  }

  return groups
}

function toCloseStartGroup(records: readonly PeriodRecord[]): CloseStartGroup {
  const startDates = records.map((record) => record.startDate)
  const suggestedStartDate = startDates[0] ?? ''

  let suggestedEndDate = suggestedStartDate
  for (const record of records) {
    const effectiveEnd =
      record.endDate &&
      isValidDateString(record.endDate) &&
      compareDateStrings(record.endDate, record.startDate) >= 0
        ? record.endDate
        : record.startDate

    if (
      !suggestedEndDate ||
      compareDateStrings(effectiveEnd, suggestedEndDate) > 0
    ) {
      suggestedEndDate = effectiveEnd
    }
  }

  return {
    startDates,
    suggestedStartDate,
    suggestedEndDate,
  }
}

/**
 * Computes the arithmetic mean of a non-empty array of numbers.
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
 * Validates, deduplicates, and chronologically sorts period episode records.
 *
 * Rules:
 * - Records with invalid `startDate` are excluded and reported in `issues.invalidRecords`.
 * - Records with invalid `endDate` or `endDate < startDate` keep their valid `startDate`
 *   with `endDate` stripped and are reported in `issues.invalidEndDates`.
 * - When a valid `today` is supplied, `startDate > today` records are separated into
 *   `issues.futureStartDates` so they do not affect current-cycle calculations.
 * - Duplicate `startDate`s are collapsed into one entry (preferring a record with a valid
 *   `endDate`) and listed in `issues.duplicateStartDates`.
 * - Overlapping distinct episodes are preserved (never silently deleted) and listed in
 *   `issues.overlappingPeriods`.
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
    overlappingPeriods: [],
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

  issues.overlappingPeriods = findOverlappingPairs(validPeriods)

  return { validPeriods, issues }
}

/**
 * Calculates consecutive cycle intervals between distinct, **non-overlapping**
 * period episodes from sorted, deduplicated records.
 *
 * `lengthDays` is the calendar-day difference between one episode's `startDate`
 * and the next non-overlapping episode's `startDate`.
 */
export function calculateCycleIntervals(
  sortedPeriods: readonly PeriodRecord[],
): CycleInterval[] {
  const intervals: CycleInterval[] = []
  let anchor = sortedPeriods[0]

  for (let i = 1; i < sortedPeriods.length; i += 1) {
    const next = sortedPeriods[i]
    if (!anchor || !next) continue

    if (episodesOverlap(anchor, next)) {
      // Never calculate a cycle interval between overlapping records belonging to one episode window.
      continue
    }

    const lengthDays = diffInDays(anchor.startDate, next.startDate)
    if (lengthDays <= 0) continue

    intervals.push({
      startDate: anchor.startDate,
      nextStartDate: next.startDate,
      lengthDays,
    })

    anchor = next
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
 * Determines confidence based on number of completed cycles, historical variability,
 * and optional self-reported regularity.
 *
 * NOTE: `'high'` means **historical consistency only** — it does NOT imply medical
 * reliability, guaranteed cycle phases, or exact prediction accuracy.
 */
function classifyConfidence(
  cycleCount: number,
  variabilityDays: number | null,
  regularity?: CycleRegularity | null,
): CycleConfidence {
  if (cycleCount <= 0) return 'low'
  if (cycleCount <= 2) return 'low'
  if (regularity === 'often_irregular') return 'low'

  const spread = variabilityDays ?? 0
  if (spread > 5) return 'low'

  if (
    cycleCount >= MAX_RECENT_CYCLES_FOR_AVERAGE &&
    spread <= 2 &&
    regularity !== 'somewhat_irregular'
  ) {
    return 'high'
  }

  return 'medium'
}

/**
 * Estimates the next period start date and window from normalized period episodes
 * and completed cycle intervals.
 *
 * Exact window calculation formula:
 * - `estimatedStartDate = addDays(latestPeriodStartDate, estimatedCycleLength)`
 * - `windowStartDate = addDays(estimatedStartDate, -windowBufferDays)`
 * - `windowEndDate = addDays(estimatedStartDate, +windowBufferDays)`
 */
export function estimateNextPeriod(
  validPeriods: readonly PeriodRecord[],
  cycles: readonly CycleInterval[],
  options: EstimateNextPeriodOptions = {},
): NextPeriodEstimate {
  const fallbackCycleLength = validateFallbackCycleLength(
    options.fallbackCycleLength ?? DEFAULT_FALLBACK_CYCLE_LENGTH,
  )
  const fallbackSource = options.fallbackSource ?? 'default'
  const regularity = options.regularity ?? null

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
      fallbackSource: 'none',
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

    const explanation =
      fallbackSource === 'preference'
        ? `Starting estimate based on your usual cycle-length preference (${fallbackCycleLength} days, ±${windowBufferDays} days) because no completed cycle history is recorded yet. Not historical data or a reliable prediction.`
        : `Default estimate based on insufficient history: only 1 recorded period exists, so a ${fallbackCycleLength}-day default interval (±${windowBufferDays} days) is used. This is not a reliable prediction.`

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
      fallbackSource,
      explanation,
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

  const confidence = classifyConfidence(
    recentCycles.length,
    variabilityDays,
    regularity,
  )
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
      : regularity === 'often_irregular' || regularity === 'somewhat_irregular'
        ? ' Adjusted for your self-reported cycle regularity.'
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
    fallbackSource: 'none',
    explanation: `Based on your last ${recentCycles.length} completed ${cycleLabel} averaging ${estimatedCycleLength} days (±${windowBufferDays}-day window).${consistencyNote}`,
    disclaimer: CYCLE_PREDICTION_DISCLAIMER,
  }
}

/**
 * Produces a rough calendar-based ovulation and fertile-window approximation derived
 * solely from `nextPeriodEstimate`.
 *
 * Formula:
 * - `estimatedOvulationDate = addDays(nextPeriodEstimate.estimatedStartDate, -14)`
 * - `fertileWindowStartDate = addDays(estimatedOvulationDate, -5)`
 * - `fertileWindowEndDate = estimatedOvulationDate`
 *
 * Height and weight are NEVER accepted as inputs.
 * Historical consistency is NEVER described as proof of ovulation.
 */
export function estimateOvulation(
  nextPeriodEstimate: NextPeriodEstimate,
): OvulationEstimate {
  const {
    estimatedStartDate,
    estimatedCycleLength,
    confidence,
    fallbackSource,
    basedOnCycles,
  } = nextPeriodEstimate

  if (!estimatedStartDate || estimatedCycleLength === null) {
    return {
      estimatedOvulationDate: null,
      fertileWindowStartDate: null,
      fertileWindowEndDate: null,
      confidence: 'insufficient',
      fallbackSource: 'none',
      basedOnCycles: 0,
      explanation:
        'Insufficient history: record at least one period to see rough estimated dates.',
      disclaimer: OVULATION_ESTIMATE_DISCLAIMER,
    }
  }

  if (estimatedCycleLength < MIN_CYCLE_LENGTH_FOR_OVULATION_ESTIMATE) {
    return {
      estimatedOvulationDate: null,
      fertileWindowStartDate: null,
      fertileWindowEndDate: null,
      confidence: 'low',
      fallbackSource,
      basedOnCycles,
      explanation:
        'Estimated cycle length is too short for a standard 14-day calendar offset approximation.',
      disclaimer: OVULATION_ESTIMATE_DISCLAIMER,
    }
  }

  const estimatedOvulationDate = addDays(
    estimatedStartDate,
    -ESTIMATED_LUTEAL_OFFSET_DAYS,
  )
  const fertileWindowStartDate = addDays(
    estimatedOvulationDate,
    -FERTILE_WINDOW_DAYS_BEFORE_OVULATION,
  )

  let explanation: string
  if (fallbackSource === 'preference') {
    explanation =
      'Rough starting estimate from your usual cycle-length preference — not historical data or confirmed ovulation.'
  } else if (fallbackSource === 'default') {
    explanation =
      'Rough default estimate (28-day cycle assumption) due to insufficient history — not confirmed ovulation.'
  } else if (confidence === 'high') {
    explanation = `Rough calendar estimate based on ${basedOnCycles} consistent past cycles. Historical consistency is not proof of ovulation.`
  } else if (confidence === 'medium') {
    explanation = `Rough calendar estimate based on ${basedOnCycles} past cycles — actual timing can vary.`
  } else {
    explanation = `Low-confidence calendar estimate based on ${basedOnCycles} past ${basedOnCycles === 1 ? 'cycle' : 'cycles'} — actual timing may vary significantly.`
  }

  return {
    estimatedOvulationDate,
    fertileWindowStartDate,
    fertileWindowEndDate: estimatedOvulationDate,
    confidence,
    fallbackSource,
    basedOnCycles,
    explanation,
    disclaimer: OVULATION_ESTIMATE_DISCLAIMER,
  }
}

/**
 * Orchestrates normalization, cycle-interval derivation, current cycle day,
 * next-period estimation, and rough ovulation approximation into a deterministic summary.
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
    fallbackSource: options.fallbackSource,
    regularity: options.regularity,
  })
  const ovulationEstimate = estimateOvulation(nextPeriodEstimate)

  return {
    validPeriods,
    cycles,
    averageCycleLength,
    currentCycleDay,
    latestPeriodStartDate,
    nextPeriodEstimate,
    ovulationEstimate,
    issues,
    disclaimer: CYCLE_PREDICTION_DISCLAIMER,
  }
}
