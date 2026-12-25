export type CompanionPermissions = {
  allowPeriodHistory: boolean
  allowDailyLogs: boolean
  allowProfile: boolean
}

export type ChatRole = 'user' | 'assistant'

export type ConversationTurn = {
  role: ChatRole
  content: string
}

export type PeriodContextRecord = {
  startDate: string
  endDate?: string
}

export type PeriodHistoryContext = {
  totalLoggedPeriods: number
  completedCyclesCount: number
  averageCycleLengthDays: number | null
  currentCycleDay: number | null
  estimatedWindowStart: string | null
  estimatedWindowEnd: string | null
  confidence: string
  recentPeriods: PeriodContextRecord[]
}

export type DailyLogContextEntry = {
  date: string
  flow: 'none' | 'spotting' | 'light' | 'medium' | 'heavy' | null
  mood: string | null
  symptoms: string[]
}

export type ProfileContext = {
  displayName: string | null
  usualCycleLengthDays: number | null
  usualPeriodDurationDays: number | null
  regularity: string | null
  heightSummary: string | null
  weightSummary: string | null
}

export type CompanionPersonalContext = {
  periodHistory?: PeriodHistoryContext
  dailyLogs?: DailyLogContextEntry[]
  profile?: ProfileContext
}

export type ValidatedChatRequest = {
  message: string
  history: ConversationTurn[]
  permissions: CompanionPermissions
  context: CompanionPersonalContext
}

export type SafetyNotice = {
  level: 'urgent' | 'caution'
  message: string
}

export type UsedContextSummary = {
  includedPeriodHistory: boolean
  includedDailyLogs: boolean
  includedProfile: boolean
}

export type CompanionChatSuccessResponse = {
  reply: string
  safetyNotice: SafetyNotice | null
  provider: string
  model: string | null
  usedContextSummary: UsedContextSummary
  disclaimer: string
}

export type CompanionStatusResponse = {
  configured: boolean
  provider: string
  model: string | null
  message: string
}
