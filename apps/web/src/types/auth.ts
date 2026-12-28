import type { CompanionPermissions } from './companion'
import type {
  CyclePreferences,
  DailyLogEntry,
  DateString,
  PeriodLogEntry,
} from './tracker'

export type AuthUser = {
  id: string
  email: string | null
  fullName: string | null
}

export type AuthSession = {
  accessToken: string
  refreshToken: string
  expiresAt: number // Unix epoch seconds
  user: AuthUser
}

export type SyncState =
  | { status: 'local-only' }
  | { status: 'idle'; lastSyncedAt: string | null }
  | { status: 'syncing' }
  | { status: 'error'; message: string; lastSyncedAt: string | null }

export type CloudDataSnapshot = {
  periodRecords: PeriodLogEntry[]
  logsByDate: Record<DateString, DailyLogEntry>
  cyclePreferences: CyclePreferences
  aiPermissions: CompanionPermissions
}

export type LocalMigrationCandidate = {
  periodCount: number
  dailyLogCount: number
  hasProfileData: boolean
  periodRecords: PeriodLogEntry[]
  logsByDate: Record<DateString, DailyLogEntry>
  cyclePreferences: CyclePreferences
}

export type AuthFormMode = 'login' | 'register' | 'forgot' | 'reset'
