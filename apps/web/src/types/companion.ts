import type { FlowLevel } from './tracker'

export const COMPANION_STORAGE_SCHEMA_VERSION = 1 as const
export const COMPANION_STORAGE_KEY = 'period-tracker-companion-v1'
export const MAX_COMPANION_MESSAGES = 60
export const MAX_CONTEXT_HISTORY_TURNS = 12

export type CompanionPermissions = {
  allowPeriodHistory: boolean
  allowDailyLogs: boolean
  allowProfile: boolean
}

export type CompanionUsedContextSummary = {
  includedPeriodHistory: boolean
  includedDailyLogs: boolean
  includedProfile: boolean
}

export type CompanionSafetyNotice = {
  level: 'urgent' | 'caution'
  message: string
}

export type CompanionMessage = {
  id: string
  role: 'user' | 'assistant'
  content: string
  createdAt: string
  safetyNotice?: CompanionSafetyNotice | null
  usedContextSummary?: CompanionUsedContextSummary | null
  provider?: string
  model?: string | null
}

export type CompanionThread = {
  id: string
  title: string
  updatedAt: string
  messages: CompanionMessage[]
}

export type CompanionStorageData = {
  schemaVersion: typeof COMPANION_STORAGE_SCHEMA_VERSION
  permissions: CompanionPermissions
  /** Distinguishes "not yet asked" (false/undefined) from an explicit 0/3 choice (true). */
  consentCompleted?: boolean
  messages: CompanionMessage[]
  /** Optional multi-conversation threads (backward compatible with legacy single-thread data). */
  threads?: CompanionThread[]
  activeThreadId?: string
}

export type CompanionStatusResponse = {
  configured: boolean
  provider: string
  model: string | null
  message: string
}

export type CompanionPersonalContext = {
  periodHistory?: {
    totalLoggedPeriods: number
    completedCyclesCount: number
    averageCycleLengthDays: number | null
    currentCycleDay: number | null
    estimatedWindowStart: string | null
    estimatedWindowEnd: string | null
    confidence: string
    recentPeriods: { startDate: string; endDate?: string }[]
  }
  dailyLogs?: {
    date: string
    flow: FlowLevel | null
    mood: string | null
    symptoms: string[]
  }[]
  profile?: {
    displayName: string | null
    usualCycleLengthDays: number | null
    usualPeriodDurationDays: number | null
    regularity: string | null
    heightSummary: string | null
    weightSummary: string | null
  }
}

export type CompanionChatResult =
  | {
      ok: true
      reply: string
      safetyNotice: CompanionSafetyNotice | null
      provider: string
      model: string | null
      usedContextSummary: CompanionUsedContextSummary
      disclaimer: string
    }
  | {
      ok: false
      code:
        | 'UNAUTHORIZED'
        | 'AUTH_NOT_CONFIGURED'
        | 'PROVIDER_NOT_CONFIGURED'
        | 'RATE_LIMITED'
        | 'NETWORK_ERROR'
        | 'VALIDATION_ERROR'
        | 'PROVIDER_ERROR'
        | 'UNKNOWN'
      message: string
      safetyNotice?: CompanionSafetyNotice | null
    }
