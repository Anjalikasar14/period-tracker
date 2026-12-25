/**
 * Strict calendar date string formatted as "YYYY-MM-DD".
 * Represents a calendar day (NOT a UTC or local timestamp).
 */
export type DateString = string

export type FlowLevel = 'none' | 'spotting' | 'light' | 'medium' | 'heavy'

export type PeriodFlowLevel = Exclude<FlowLevel, 'none'>

/**
 * Self-reported cycle regularity preference.
 * Used strictly to keep estimate confidence expectations honest — never as a medical label.
 */
export type CycleRegularity =
  | 'regular'
  | 'somewhat_irregular'
  | 'often_irregular'
  | 'unsure'

/**
 * Represents ONE menstrual period episode (not an individual bleeding day).
 * `endDate` is optional (`undefined` means ongoing or not yet recorded).
 */
export type PeriodRecord = {
  startDate: DateString
  endDate?: DateString
}

/**
 * Interval between two consecutive distinct, non-overlapping period episode start dates.
 * `lengthDays` equals `diffInDays(startDate, nextStartDate)`.
 */
export type CycleInterval = {
  startDate: DateString
  nextStartDate: DateString
  lengthDays: number
}

/**
 * Reports two distinct period records whose date ranges overlap.
 */
export type OverlappingPeriodPair = {
  firstStartDate: DateString
  secondStartDate: DateString
}

/**
 * Non-destructive review suggestion for closely spaced period start dates.
 * This is NEVER a medical rule and never merges or deletes records automatically.
 */
export type CloseStartGroup = {
  startDates: DateString[]
  suggestedStartDate: DateString
  suggestedEndDate: DateString
}

/**
 * Describes how consistent and extensive the recorded cycle history is:
 * - `'insufficient'`: no valid recorded period start date exists.
 * - `'low'`: 0–2 completed cycles, high historical variability (> 5 days),
 *   or self-reported `'often_irregular'` regularity.
 * - `'medium'`: 3+ completed cycles with moderate historical variability (3–5 days),
 *   3–5 cycles with low variability (≤ 2 days), or `'somewhat_irregular'` capping.
 * - `'high'`: 6+ completed cycles with consistent historical intervals (variability ≤ 2 days)
 *   and without self-reported irregularity.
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
  overlappingPeriods: OverlappingPeriodPair[]
}

/**
 * Indicates whether a starting estimate used the generic default or a user preference.
 */
export type FallbackSource = 'none' | 'default' | 'preference'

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
  fallbackSource: FallbackSource
  explanation: string
  disclaimer: string
}

/**
 * Rough calendar-based ovulation and fertile-window approximation.
 * Height and weight are NEVER accepted as inputs to this calculation.
 * These dates are NOT medically confirmed biological events.
 */
export type OvulationEstimate = {
  estimatedOvulationDate: DateString | null
  fertileWindowStartDate: DateString | null
  fertileWindowEndDate: DateString | null
  confidence: CycleConfidence
  fallbackSource: FallbackSource
  basedOnCycles: number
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
  ovulationEstimate: OvulationEstimate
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
  /**
   * Optional label indicating whether `fallbackCycleLength` came from the built-in
   * default (`'default'`) or the user's setup preference (`'preference'`).
   */
  fallbackSource?: 'default' | 'preference'
  /**
   * Optional self-reported cycle regularity used only to keep confidence honest.
   */
  regularity?: CycleRegularity | null
}

/**
 * Single source-of-truth disclaimer attached to all estimates and summaries.
 */
export const CYCLE_PREDICTION_DISCLAIMER =
  'Cycle estimates are informational approximations based solely on recorded past dates. They do not guarantee future dates or cycle phases and must not be used as contraception or medical advice.'

/**
 * Dedicated disclaimer for estimated ovulation and fertile-window dates.
 */
export const OVULATION_ESTIMATE_DISCLAIMER =
  'Estimated ovulation and fertile-window dates are rough calendar approximations only — NOT confirmed biological events or proof of ovulation. Do NOT rely on them for contraception or pregnancy prevention.'
