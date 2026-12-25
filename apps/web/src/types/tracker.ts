export type NavId = 'dashboard' | 'calendar' | 'history' | 'insights' | 'settings'

export type NavItem = {
  id: NavId
  label: string
}

export type FlowLevel = 'none' | 'spotting' | 'light' | 'medium' | 'heavy'

export type PeriodFlowLevel = Exclude<FlowLevel, 'none'>

export type MoodOption = 'calm' | 'happy' | 'tired' | 'sensitive' | 'focused'

export type CalendarDayStatus = 'period' | 'estimated' | 'normal'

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

export type PeriodLogEntry = {
  startDate: string
  flow: PeriodFlowLevel
}
