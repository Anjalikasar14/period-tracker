/**
 * Strict calendar date string formatted as "YYYY-MM-DD".
 * Represents a calendar day (NOT a UTC or local timestamp).
 */
export type DateString = string

export type FlowLevel = 'none' | 'spotting' | 'light' | 'medium' | 'heavy'

export type PeriodFlowLevel = Exclude<FlowLevel, 'none'>

/**
 * Represents a recorded period entry.
 * `endDate` is optional; cycle lengths are calculated from consecutive `startDate` values.
 */
export type PeriodRecord = {
  startDate: DateString
  endDate?: DateString
}

/**
 * Interval between two consecutive valid period start dates.
 * `lengthDays` equals `diffInDays(startDate, nextStartDate)`.
 */
export type CycleInterval = {
  startDate: DateString
  nextStartDate: DateString
  lengthDays: number
}

/**
 * Describes how consistent and extensive the recorded cycle history is:
 * - `'insufficient'`: no valid recorded period start date exists.
 * - `'low'`: 0–2 completed cycles, OR high historical variability (> 5 days).
 * - `'medium'`: 3+ completed cycles with moderate historical variability (3–5 days),
 *   OR 3–5 cycles with low variability (≤ 2 days).
 * - `'high'`: 6+ completed cycles with consistent historical intervals (variability ≤ 2 days).
 *
 * IMPORTANT: `'high'` reflects **historical consistency only** — it does NOT guarantee
 * prediction accuracy, ovulation timing, or medical reliability.
 */
export type CycleConfidence = 'insufficient' | 'low' | 'medium' | 'high'

/**
 * Transparent report of data issues encountered while normalizing period records.
 */
export type CycleDataIssues = {
  invalidRecords: PeriodRecord[]
  invalidEndDates: PeriodRecord[]
  duplicateStartDates: DateString[]
  futureStartDates: DateString[]
}

/**
 * Estimated next period window computed from recorded history.
 *
 * Window calculation:
 * - `windowStartDate = addDays(estimatedStartDate, -windowBufferDays)`
 * - `windowEndDate = addDays(estimatedStartDate, +windowBufferDays)`
 *
 * All values are informational estimates only and must not be treated as guarantees.
 */
export type NextPeriodEstimate = {
  estimatedStartDate: DateString | null
  windowStartDate: DateString | null
  windowEndDate: DateString | null
  estimatedCycleLength: number | null
  /**
   * Rounded population standard deviation (in days) of the cycles used for estimation.
   * `null` when fewer than 2 completed cycles exist (spread cannot be computed meaningfully).
   */
  variabilityDays: number | null
  /**
   * Half-width buffer (in days) applied on each side of `estimatedStartDate`.
   * Formula: `estimatedStartDate ± windowBufferDays`.
   * `null` when `estimatedStartDate` is `null`.
   */
  windowBufferDays: number | null
  confidence: CycleConfidence
  basedOnCycles: number
  usedFallbackDefault: boolean
  explanation: string
  disclaimer: string
}

/**
 * Full summary returned by `calculateCycleSummary`.
 */
export type CycleSummary = {
  validPeriods: PeriodRecord[]
  cycles: CycleInterval[]
  averageCycleLength: number | null
  currentCycleDay: number | null
  latestPeriodStartDate: DateString | null
  nextPeriodEstimate: NextPeriodEstimate
  issues: CycleDataIssues
  disclaimer: string
}

export type NormalizePeriodOptions = {
  /**
   * When provided (and valid), start dates strictly after `today` are separated into
   * `issues.futureStartDates` so they do not skew current-cycle calculations.
   */
  today?: DateString
}

export type EstimateNextPeriodOptions = {
  /**
   * Positive integer default cycle length (in days) used ONLY when exactly one
   * valid period exists (0 completed cycles).
   * Defaults to `28`. Invalid values (0, negative, non-integer, NaN, Infinity) throw a `RangeError`.
   */
  fallbackCycleLength?: number
}

/**
 * Single source-of-truth disclaimer attached to all estimates and summaries.
 */
export const CYCLE_PREDICTION_DISCLAIMER =
  'Cycle estimates are informational approximations based solely on recorded past dates. They do not guarantee future dates or cycle phases and must not be used as contraception or medical advice.'
