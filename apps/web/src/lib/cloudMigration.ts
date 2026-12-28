import type { LocalMigrationCandidate } from '../types/auth'
import type { DateString } from '../types/tracker'
import { pushCloudSnapshot } from './cloudSync'
import { parseImportedTrackerFile, readRawStoredTrackerData } from './storage'
import { getSupabaseConfig, type SupabaseConfig } from './supabaseClient'

export const MIGRATED_USERS_KEY = 'herspace-cloud-migrated-users'

function readMigratedUserIds(): string[] {
  try {
    const raw = window.localStorage.getItem(MIGRATED_USERS_KEY)
    if (!raw) return []
    const parsed = JSON.parse(raw) as unknown
    return Array.isArray(parsed)
      ? parsed.filter((id): id is string => typeof id === 'string')
      : []
  } catch {
    return []
  }
}

export function hasUserMigratedLocalData(userId: string): boolean {
  return readMigratedUserIds().includes(userId)
}

export function markUserLocalDataMigrated(userId: string): void {
  try {
    const existing = readMigratedUserIds()
    if (existing.includes(userId)) return
    window.localStorage.setItem(
      MIGRATED_USERS_KEY,
      JSON.stringify([...existing, userId]),
    )
  } catch {
    // Non-fatal if browser storage is blocked.
  }
}

export function forgetUserLocalDataMigrated(userId: string): void {
  try {
    const next = readMigratedUserIds().filter((id) => id !== userId)
    if (next.length === 0) {
      window.localStorage.removeItem(MIGRATED_USERS_KEY)
    } else {
      window.localStorage.setItem(MIGRATED_USERS_KEY, JSON.stringify(next))
    }
  } catch {
    // Non-fatal if browser storage is blocked.
  }
}

/**
 * Safely detects & validates existing local browser tracking records eligible
 * for one-time migration into an authenticated HerSpace cloud account.
 * Never mutates or deletes localStorage.
 */
export function detectLocalMigrationCandidate(
  userId: string,
  todayDate: DateString,
): LocalMigrationCandidate | null {
  if (hasUserMigratedLocalData(userId)) return null

  const raw = readRawStoredTrackerData()
  if (!raw) return null

  const parsed = parseImportedTrackerFile(raw, todayDate)
  if (!parsed.ok) return null

  const { periodRecords, logsByDate, cyclePreferences } = parsed.preview.data
  const periodCount = periodRecords.length
  const dailyLogCount = Object.keys(logsByDate).length
  const hasProfileData = Boolean(
    cyclePreferences.displayName ||
      cyclePreferences.height ||
      cyclePreferences.weight ||
      cyclePreferences.usualCycleLengthDays !== null ||
      cyclePreferences.usualPeriodDurationDays !== null ||
      cyclePreferences.regularity !== null,
  )

  if (periodCount === 0 && dailyLogCount === 0 && !hasProfileData) {
    return null
  }

  return {
    periodCount,
    dailyLogCount,
    hasProfileData,
    periodRecords,
    logsByDate,
    cyclePreferences,
  }
}

/**
 * Uploads validated local data to the authenticated user's cloud account.
 * Marks migration complete ONLY on verified success — never deletes local data on failure.
 */
export async function migrateLocalDataToCloud(
  userId: string,
  accessToken: string,
  candidate: LocalMigrationCandidate,
  config: SupabaseConfig = getSupabaseConfig(),
): Promise<{ ok: true } | { ok: false; message: string }> {
  const result = await pushCloudSnapshot(
    userId,
    accessToken,
    {
      periodRecords: candidate.periodRecords,
      logsByDate: candidate.logsByDate,
      cyclePreferences: candidate.cyclePreferences,
    },
    config,
  )

  if (!result.ok) {
    return {
      ok: false,
      message: `${result.message} Your local data on this device was NOT deleted.`,
    }
  }

  markUserLocalDataMigrated(userId)
  return { ok: true }
}
