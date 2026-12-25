import type {
  CycleOverviewData,
  FlowLevel,
  MoodOption,
  NavItem,
  PeriodFlowLevel,
  SampleCalendarMonth,
  SymptomOption,
} from '../types/tracker'

export const NAV_ITEMS: NavItem[] = [
  { id: 'dashboard', label: 'Dashboard' },
  { id: 'history', label: 'Cycle History' },
  { id: 'insights', label: 'Insights' },
  { id: 'companion', label: 'AI Companion' },
  { id: 'profile', label: 'My Profile' },
  { id: 'settings', label: 'Settings' },
]

export const SAMPLE_PROFILE_NAME = 'Anjali'

export const SAMPLE_TODAY_LABEL = 'Sunday, December 20, 2026'

export const SAMPLE_TODAY_ISO = '2026-12-20'

export const SAMPLE_CYCLE_OVERVIEW: CycleOverviewData = {
  cycleDay: 14,
  typicalCycleLength: 28,
  typicalPeriodLength: 5,
  samplePhaseLabel: 'Mid-cycle (Sample)',
  sampleWindowLabel: 'Dec 30 – Jan 3',
  nextStepLabel: 'Log how you feel today to practice tracking',
  disclaimer:
    'All cycle numbers, phases, and dates shown here are static sample data for UI preview only — not real predictions or medical advice.',
}

// December 2026 starts on Tuesday (offset 1 in a Monday-first calendar grid).
export const SAMPLE_CALENDAR_MONTH: SampleCalendarMonth = {
  label: 'December 2026',
  year: 2026,
  monthIndex: 11,
  daysInMonth: 31,
  firstWeekdayOffset: 1,
  todayDay: 20,
  periodDays: [2, 3, 4, 5, 6],
  estimatedDays: [30, 31],
}

export const WEEKDAY_LABELS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']

export const FLOW_OPTIONS: { value: FlowLevel; label: string }[] = [
  { value: 'none', label: 'No bleeding' },
  { value: 'spotting', label: 'Spotting' },
  { value: 'light', label: 'Light' },
  { value: 'medium', label: 'Medium' },
  { value: 'heavy', label: 'Heavy' },
]

export const PERIOD_FLOW_OPTIONS: {
  value: PeriodFlowLevel
  label: string
  description: string
}[] = [
  { value: 'spotting', label: 'Spotting', description: 'Very light trace' },
  { value: 'light', label: 'Light', description: 'Light flow' },
  { value: 'medium', label: 'Medium', description: 'Steady flow' },
  { value: 'heavy', label: 'Heavy', description: 'Heavier flow' },
]

export const MOOD_OPTIONS: { value: MoodOption; label: string }[] = [
  { value: 'calm', label: 'Calm' },
  { value: 'happy', label: 'Happy' },
  { value: 'focused', label: 'Focused' },
  { value: 'tired', label: 'Tired' },
  { value: 'sensitive', label: 'Sensitive' },
]

export const SYMPTOM_OPTIONS: SymptomOption[] = [
  { id: 'cramps', label: 'Cramps' },
  { id: 'fatigue', label: 'Fatigue' },
  { id: 'headache', label: 'Headache' },
  { id: 'bloating', label: 'Bloating' },
  { id: 'backache', label: 'Backache' },
  { id: 'tender', label: 'Tenderness' },
  { id: 'cravings', label: 'Cravings' },
  { id: 'clear-skin', label: 'Clear skin' },
]
