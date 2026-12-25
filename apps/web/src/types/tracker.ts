import type {
  CycleConfidence,
  CycleSummary,
  DateString,
  FlowLevel,
  PeriodFlowLevel,
  PeriodRecord,
} from '@period-tracker/shared'

export type {
  CycleConfidence,
  CycleSummary,
  DateString,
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
  isFallbackDefault: boolean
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
  flow: FlowLevel
  mood: MoodOption | null
  symptoms: string[]
}

export type PeriodLogEntry = PeriodRecord & {
  flow: PeriodFlowLevel
}
