import type {
  CloseStartGroup,
  CycleConfidence,
  CycleRegularity,
  CycleSummary,
  DateString,
  FallbackSource,
  FlowLevel,
  PeriodFlowLevel,
  PeriodRecord,
} from '@period-tracker/shared'

export type {
  CloseStartGroup,
  CycleConfidence,
  CycleRegularity,
  CycleSummary,
  DateString,
  FallbackSource,
  FlowLevel,
  PeriodFlowLevel,
  PeriodRecord,
}

export type NavId = 'dashboard' | 'calendar' | 'history' | 'insights' | 'settings'

export type NavItem = {
  id: NavId
  label: string
}

export type MoodOption = 'calm' | 'happy' | 'tired' | 'sensitive' | 'focused'

export type CalendarDayStatus = 'period' | 'estimated' | 'normal'

export type CalendarMonth = {
  year: number
  monthIndex: number // 0 = January ... 11 = December
}

export type EstimatedWindow = {
  startDate: DateString
  endDate: DateString
  fallbackSource: FallbackSource
}

export type CycleOverviewData = {
  cycleDay: number
  typicalCycleLength: number
  typicalPeriodLength: number
  samplePhaseLabel: string
  sampleWindowLabel: string
  nextStepLabel: string
  disclaimer: string
}

export type SampleCalendarMonth = {
  label: string
  year: number
  monthIndex: number
  daysInMonth: number
  firstWeekdayOffset: number
  todayDay: number
  periodDays: number[]
  estimatedDays: number[]
}

export type SymptomOption = {
  id: string
  label: string
}

export type DailyLogEntry = {
  /**
   * `null` means flow was not logged for this date.
   * `'none'` means the user explicitly logged "No bleeding".
   */
  flow: FlowLevel | null
  mood: MoodOption | null
  symptoms: string[]
}

/**
 * Represents one menstrual period (start date + optional end date).
 * Daily flow is stored separately per date inside `logsByDate`.
 * `legacyOverallFlow` is a read-only value preserved ONLY from v1/v2 records.
 */
export type PeriodLogEntry = PeriodRecord & {
  legacyOverallFlow?: PeriodFlowLevel
}

/**
 * User-supplied setup preferences stored separately from actual historical period episodes.
 */
export type CyclePreferences = {
  displayName: string | null
  usualPeriodDurationDays: number | null
  usualCycleLengthDays: number | null
  regularity: CycleRegularity | null
  onboardingCompleted: boolean
}

export const TRACKER_STORAGE_SCHEMA_VERSION = 3 as const

export type StoredTrackerData = {
  schemaVersion: typeof TRACKER_STORAGE_SCHEMA_VERSION
  periodRecords: PeriodLogEntry[]
  logsByDate: Record<DateString, DailyLogEntry>
  cyclePreferences: CyclePreferences
}

export type StorageWarning = {
  kind:
    | 'corrupted'
    | 'unsupported-version'
    | 'partial-invalid'
    | 'unavailable'
    | 'migrated-v1'
    | 'migrated-legacy-flow'
  message: string
}

export type StorageError = {
  kind: 'quota-exceeded' | 'unavailable' | 'unknown'
  message: string
}
