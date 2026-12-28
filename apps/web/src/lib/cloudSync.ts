import type { CloudDataSnapshot } from '../types/auth'
import type { CompanionPermissions } from '../types/companion'
import type {
  CyclePreferences,
  CycleRegularity,
  DailyLogEntry,
  DateString,
  FlowLevel,
  HeightPreference,
  MoodOption,
  PeriodFlowLevel,
  PeriodLogEntry,
  WeightPreference,
} from '../types/tracker'
import { createDefaultCompanionPermissions } from './companionStorage'
import { createDefaultCyclePreferences } from './storage'
import {
  getSupabaseConfig,
  supabaseRestFetch,
  type SupabaseConfig,
} from './supabaseClient'

export type ProfileRow = {
  user_id: string
  display_name: string | null
  height_unit: 'cm' | 'ft-in' | null
  height_cm: number | null
  height_feet: number | null
  height_inches: number | null
  weight_unit: 'kg' | 'lb' | null
  weight_value: number | null
  usual_period_duration_days: number | null
  usual_cycle_length_days: number | null
  regularity: CycleRegularity | null
  onboarding_completed: boolean
  profile_prompt_dismissed: boolean
  show_ovulation_estimates: boolean
}

export type PeriodRecordRow = {
  user_id: string
  start_date: DateString
  end_date: DateString | null
  legacy_overall_flow: PeriodFlowLevel | null
}

export type DailyLogRow = {
  user_id: string
  log_date: DateString
  flow: FlowLevel | null
  mood: MoodOption | null
  symptoms: string[]
}

export type AiPermissionsRow = {
  user_id: string
  allow_period_history: boolean
  allow_daily_logs: boolean
  allow_profile: boolean
}

export function profileToRow(
  userId: string,
  prefs: CyclePreferences,
): ProfileRow {
  const height: HeightPreference | null = prefs.height
  const weight: WeightPreference | null = prefs.weight

  return {
    user_id: userId,
    display_name: prefs.displayName,
    height_unit: height?.unit ?? null,
    height_cm: height?.unit === 'cm' ? height.cm : null,
    height_feet: height?.unit === 'ft-in' ? height.feet : null,
    height_inches: height?.unit === 'ft-in' ? height.inches : null,
    weight_unit: weight?.unit ?? null,
    weight_value: weight ? weight.value : null,
    usual_period_duration_days: prefs.usualPeriodDurationDays,
    usual_cycle_length_days: prefs.usualCycleLengthDays,
    regularity: prefs.regularity,
    onboarding_completed: prefs.onboardingCompleted,
    profile_prompt_dismissed: prefs.profilePromptDismissed,
    show_ovulation_estimates: prefs.showOvulationEstimates,
  }
}

export function rowToProfile(row: ProfileRow | null | undefined): CyclePreferences {
  if (!row) return createDefaultCyclePreferences(false)

  let height: HeightPreference | null = null
  if (row.height_unit === 'cm' && typeof row.height_cm === 'number') {
    height = { unit: 'cm', cm: row.height_cm }
  } else if (
    row.height_unit === 'ft-in' &&
    typeof row.height_feet === 'number' &&
    typeof row.height_inches === 'number'
  ) {
    height = { unit: 'ft-in', feet: row.height_feet, inches: row.height_inches }
  }

  let weight: WeightPreference | null = null
  if (
    (row.weight_unit === 'kg' || row.weight_unit === 'lb') &&
    typeof row.weight_value === 'number'
  ) {
    weight = { unit: row.weight_unit, value: row.weight_value }
  }

  return {
    displayName: row.display_name ?? null,
    height,
    weight,
    usualPeriodDurationDays: row.usual_period_duration_days ?? null,
    usualCycleLengthDays: row.usual_cycle_length_days ?? null,
    regularity: row.regularity ?? null,
    onboardingCompleted: Boolean(row.onboarding_completed),
    profilePromptDismissed: Boolean(row.profile_prompt_dismissed),
    showOvulationEstimates:
      typeof row.show_ovulation_estimates === 'boolean'
        ? row.show_ovulation_estimates
        : true,
  }
}

export function periodToRow(
  userId: string,
  record: PeriodLogEntry,
): PeriodRecordRow {
  return {
    user_id: userId,
    start_date: record.startDate,
    end_date: record.endDate ?? null,
    legacy_overall_flow: record.legacyOverallFlow ?? null,
  }
}

export function rowToPeriod(row: PeriodRecordRow): PeriodLogEntry {
  return {
    startDate: row.start_date,
    ...(row.end_date ? { endDate: row.end_date } : {}),
    ...(row.legacy_overall_flow
      ? { legacyOverallFlow: row.legacy_overall_flow }
      : {}),
  }
}

export function dailyLogToRow(
  userId: string,
  date: DateString,
  entry: DailyLogEntry,
): DailyLogRow {
  return {
    user_id: userId,
    log_date: date,
    flow: entry.flow,
    mood: entry.mood,
    symptoms: [...entry.symptoms],
  }
}

export function rowToDailyLog(row: DailyLogRow): DailyLogEntry {
  return {
    flow: row.flow ?? null,
    mood: row.mood ?? null,
    symptoms: Array.isArray(row.symptoms) ? [...row.symptoms] : [],
  }
}

export function permissionsToRow(
  userId: string,
  perms: CompanionPermissions,
): AiPermissionsRow {
  return {
    user_id: userId,
    allow_period_history: perms.allowPeriodHistory,
    allow_daily_logs: perms.allowDailyLogs,
    allow_profile: perms.allowProfile,
  }
}

export function rowToPermissions(
  row: AiPermissionsRow | null | undefined,
): CompanionPermissions {
  if (!row) return createDefaultCompanionPermissions()
  return {
    allowPeriodHistory: row.allow_period_history === true,
    allowDailyLogs: row.allow_daily_logs === true,
    allowProfile: row.allow_profile === true,
  }
}

export async function pullCloudSnapshot(
  accessToken: string,
  config: SupabaseConfig = getSupabaseConfig(),
): Promise<{ ok: true; data: CloudDataSnapshot } | { ok: false; message: string }> {
  if (!config.configured) {
    return { ok: false, message: 'Cloud sync is not configured.' }
  }

  try {
    const [profileRes, periodsRes, logsRes, permsRes] = await Promise.all([
      supabaseRestFetch(config, accessToken, 'profiles?select=*&limit=1'),
      supabaseRestFetch(
        config,
        accessToken,
        'period_records?select=*&order=start_date.asc',
      ),
      supabaseRestFetch(
        config,
        accessToken,
        'daily_logs?select=*&order=log_date.asc',
      ),
      supabaseRestFetch(config, accessToken, 'ai_permissions?select=*&limit=1'),
    ])

    if (!profileRes.ok || !periodsRes.ok || !logsRes.ok || !permsRes.ok) {
      return {
        ok: false,
        message: 'Could not load your synced HerSpace data right now.',
      }
    }

    const profileRows = (await profileRes.json()) as ProfileRow[]
    const periodRows = (await periodsRes.json()) as PeriodRecordRow[]
    const logRows = (await logsRes.json()) as DailyLogRow[]
    const permRows = (await permsRes.json()) as AiPermissionsRow[]

    const logsByDate: Record<DateString, DailyLogEntry> = {}
    for (const row of logRows) {
      const entry = rowToDailyLog(row)
      if (
        entry.flow !== null ||
        entry.mood !== null ||
        entry.symptoms.length > 0
      ) {
        logsByDate[row.log_date] = entry
      }
    }

    return {
      ok: true,
      data: {
        cyclePreferences: rowToProfile(profileRows[0]),
        periodRecords: periodRows.map(rowToPeriod),
        logsByDate,
        aiPermissions: rowToPermissions(permRows[0]),
      },
    }
  } catch {
    return {
      ok: false,
      message: 'Network error while syncing your HerSpace data.',
    }
  }
}

/**
 * Idempotently pushes local state to Supabase using UNIQUE constraints & upserts
 * so retries never duplicate records. RLS verifies `auth.uid() = user_id`.
 */
export async function pushCloudSnapshot(
  userId: string,
  accessToken: string,
  snapshot: {
    periodRecords: readonly PeriodLogEntry[]
    logsByDate: Record<DateString, DailyLogEntry>
    cyclePreferences: CyclePreferences
    aiPermissions?: CompanionPermissions
  },
  config: SupabaseConfig = getSupabaseConfig(),
): Promise<{ ok: true } | { ok: false; message: string }> {
  if (!config.configured) {
    return { ok: false, message: 'Cloud sync is not configured.' }
  }

  try {
    const profileRes = await supabaseRestFetch(
      config,
      accessToken,
      'profiles?on_conflict=user_id',
      {
        method: 'POST',
        headers: { Prefer: 'resolution=merge-duplicates,return=minimal' },
        body: JSON.stringify(profileToRow(userId, snapshot.cyclePreferences)),
      },
    )
    if (!profileRes.ok) {
      return { ok: false, message: 'Could not sync profile preferences.' }
    }

    // Deduplicate period records by startDate before upsert.
    const uniquePeriods = new Map<DateString, PeriodLogEntry>()
    for (const record of snapshot.periodRecords) {
      uniquePeriods.set(record.startDate, record)
    }

    if (uniquePeriods.size > 0) {
      const periodRows = Array.from(uniquePeriods.values()).map((r) =>
        periodToRow(userId, r),
      )
      const periodsRes = await supabaseRestFetch(
        config,
        accessToken,
        'period_records?on_conflict=user_id,start_date',
        {
          method: 'POST',
          headers: { Prefer: 'resolution=merge-duplicates,return=minimal' },
          body: JSON.stringify(periodRows),
        },
      )
      if (!periodsRes.ok) {
        return { ok: false, message: 'Could not sync period history.' }
      }
    }

    const logRows = Object.entries(snapshot.logsByDate)
      .filter(
        ([, entry]) =>
          entry.flow !== null ||
          entry.mood !== null ||
          entry.symptoms.length > 0,
      )
      .map(([date, entry]) => dailyLogToRow(userId, date, entry))

    if (logRows.length > 0) {
      const logsRes = await supabaseRestFetch(
        config,
        accessToken,
        'daily_logs?on_conflict=user_id,log_date',
        {
          method: 'POST',
          headers: { Prefer: 'resolution=merge-duplicates,return=minimal' },
          body: JSON.stringify(logRows),
        },
      )
      if (!logsRes.ok) {
        return { ok: false, message: 'Could not sync daily check-ins.' }
      }
    }

    if (snapshot.aiPermissions) {
      const permsRes = await supabaseRestFetch(
        config,
        accessToken,
        'ai_permissions?on_conflict=user_id',
        {
          method: 'POST',
          headers: { Prefer: 'resolution=merge-duplicates,return=minimal' },
          body: JSON.stringify(permissionsToRow(userId, snapshot.aiPermissions)),
        },
      )
      if (!permsRes.ok) {
        return { ok: false, message: 'Could not sync Ask AI permissions.' }
      }
    }

    return { ok: true }
  } catch {
    return {
      ok: false,
      message: 'Could not sync right now — your data stays saved on this device.',
    }
  }
}

export async function deleteCloudPeriodByStartDate(
  accessToken: string,
  startDate: DateString,
  config: SupabaseConfig = getSupabaseConfig(),
): Promise<boolean> {
  if (!config.configured) return false
  try {
    const res = await supabaseRestFetch(
      config,
      accessToken,
      `period_records?start_date=eq.${encodeURIComponent(startDate)}`,
      { method: 'DELETE' },
    )
    return res.ok
  } catch {
    return false
  }
}

export async function deleteCloudDailyLogByDate(
  accessToken: string,
  logDate: DateString,
  config: SupabaseConfig = getSupabaseConfig(),
): Promise<boolean> {
  if (!config.configured) return false
  try {
    const res = await supabaseRestFetch(
      config,
      accessToken,
      `daily_logs?log_date=eq.${encodeURIComponent(logDate)}`,
      { method: 'DELETE' },
    )
    return res.ok
  } catch {
    return false
  }
}

/**
 * Deletes ONLY the authenticated user's cloud cycle records and daily logs.
 * RLS (`auth.uid() = user_id`) restricts deletion strictly to the caller.
 * Preserves profile preferences and Ask AI permissions.
 */
export async function clearAllCloudCycleData(
  userId: string,
  accessToken: string,
  config: SupabaseConfig = getSupabaseConfig(),
): Promise<{ ok: true } | { ok: false; message: string }> {
  if (!config.configured) {
    return { ok: false, message: 'Cloud sync is not configured.' }
  }
  try {
    const [periodsRes, logsRes] = await Promise.all([
      supabaseRestFetch(
        config,
        accessToken,
        `period_records?user_id=eq.${encodeURIComponent(userId)}`,
        { method: 'DELETE' },
      ),
      supabaseRestFetch(
        config,
        accessToken,
        `daily_logs?user_id=eq.${encodeURIComponent(userId)}`,
        { method: 'DELETE' },
      ),
    ])
    if (!periodsRes.ok || !logsRes.ok) {
      return {
        ok: false,
        message: 'Could not clear synced cycle data from the cloud right now.',
      }
    }
    return { ok: true }
  } catch {
    return {
      ok: false,
      message: 'Network error while clearing synced cycle data from the cloud.',
    }
  }
}

/**
 * Deletes all synced cloud tracking records and resets profile & AI permissions
 * to empty defaults for the authenticated user.
 */
export async function clearAllCloudUserData(
  userId: string,
  accessToken: string,
  config: SupabaseConfig = getSupabaseConfig(),
): Promise<{ ok: true } | { ok: false; message: string }> {
  if (!config.configured) {
    return { ok: false, message: 'Cloud sync is not configured.' }
  }
  const cycleResult = await clearAllCloudCycleData(userId, accessToken, config)
  if (!cycleResult.ok) return cycleResult

  try {
    const [profileRes, permsRes] = await Promise.all([
      supabaseRestFetch(config, accessToken, 'profiles?on_conflict=user_id', {
        method: 'POST',
        headers: { Prefer: 'resolution=merge-duplicates,return=minimal' },
        body: JSON.stringify(
          profileToRow(userId, createDefaultCyclePreferences(false)),
        ),
      }),
      supabaseRestFetch(
        config,
        accessToken,
        'ai_permissions?on_conflict=user_id',
        {
          method: 'POST',
          headers: { Prefer: 'resolution=merge-duplicates,return=minimal' },
          body: JSON.stringify(
            permissionsToRow(userId, createDefaultCompanionPermissions()),
          ),
        },
      ),
    ])
    if (!profileRes.ok || !permsRes.ok) {
      return {
        ok: false,
        message: 'Could not reset synced profile and AI permissions right now.',
      }
    }
    return { ok: true }
  } catch {
    return {
      ok: false,
      message: 'Network error while clearing synced cloud account data.',
    }
  }
}

function resolveApiBaseUrl(): string {
  const configured = import.meta.env.VITE_API_BASE_URL as string | undefined
  if (!configured || configured.trim() === '') return ''
  return configured.trim().replace(/\/+$/, '')
}

/**
 * Requests permanent server-side deletion of the authenticated account and all
 * cascading cloud records. Never sends a client-chosen user ID.
 */
export async function requestAccountDeletion(
  accessToken: string,
): Promise<{ ok: true } | { ok: false; message: string }> {
  try {
    const response = await fetch(`${resolveApiBaseUrl()}/api/account`, {
      method: 'DELETE',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        Accept: 'application/json',
      },
      signal: AbortSignal.timeout(15000),
    })

    const payload = (await response.json().catch(() => null)) as {
      deleted?: boolean
      message?: string
    } | null

    if (response.ok && payload?.deleted === true) {
      return { ok: true }
    }

    return {
      ok: false,
      message:
        payload?.message ??
        `Could not delete your account (HTTP ${response.status}).`,
    }
  } catch {
    return {
      ok: false,
      message:
        'Could not reach the HerSpace API server to delete your account. Make sure apps/api is running.',
    }
  }
}
