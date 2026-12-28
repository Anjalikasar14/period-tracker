export const ONBOARDING_STORAGE_KEY = 'herspace-onboarding-v1'
export const PENDING_SIGNUP_EMAIL_KEY = 'herspace-pending-onboarding-email'

export type OnboardingGoal =
  | 'track_cycle'
  | 'understand_patterns'
  | 'track_mood_symptoms'
  | 'learn_health'
  | 'use_ask_ai'

export type OnboardingNotificationPermission =
  | 'granted'
  | 'denied'
  | 'default'
  | 'unsupported'

export type OnboardingRecord = {
  status: 'completed' | 'skipped'
  goals: OnboardingGoal[]
  lastPeriodUnknown: boolean
  cycleLengthUnsure: boolean
  /** `null` means the user skipped this question. */
  dailyRemindersOptIn: boolean | null
  reminderNotificationPermission: OnboardingNotificationPermission | null
  updatedAt: string
}

export type OnboardingStoreMap = Record<string, OnboardingRecord>

const VALID_GOALS = new Set<OnboardingGoal>([
  'track_cycle',
  'understand_patterns',
  'track_mood_symptoms',
  'learn_health',
  'use_ask_ai',
])

const VALID_PERMISSIONS = new Set<OnboardingNotificationPermission>([
  'granted',
  'denied',
  'default',
  'unsupported',
])

function readStoreMap(): OnboardingStoreMap {
  try {
    const raw = window.localStorage.getItem(ONBOARDING_STORAGE_KEY)
    if (!raw) return {}
    const parsed = JSON.parse(raw) as unknown
    if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) {
      return {}
    }
    const result: OnboardingStoreMap = {}
    for (const [userId, value] of Object.entries(parsed)) {
      if (typeof value !== 'object' || value === null || Array.isArray(value)) {
        continue
      }
      const record = value as Partial<OnboardingRecord>
      if (record.status !== 'completed' && record.status !== 'skipped') continue
      const goals = Array.isArray(record.goals)
        ? record.goals.filter(
            (goal): goal is OnboardingGoal =>
              typeof goal === 'string' && VALID_GOALS.has(goal as OnboardingGoal),
          )
        : []
      result[userId] = {
        status: record.status,
        goals,
        lastPeriodUnknown: Boolean(record.lastPeriodUnknown),
        cycleLengthUnsure: Boolean(record.cycleLengthUnsure),
        dailyRemindersOptIn:
          typeof record.dailyRemindersOptIn === 'boolean'
            ? record.dailyRemindersOptIn
            : null,
        reminderNotificationPermission:
          typeof record.reminderNotificationPermission === 'string' &&
          VALID_PERMISSIONS.has(
            record.reminderNotificationPermission as OnboardingNotificationPermission,
          )
            ? record.reminderNotificationPermission
            : null,
        updatedAt:
          typeof record.updatedAt === 'string'
            ? record.updatedAt
            : new Date().toISOString(),
      }
    }
    return result
  } catch {
    return {}
  }
}

function writeStoreMap(map: OnboardingStoreMap): boolean {
  try {
    if (Object.keys(map).length === 0) {
      window.localStorage.removeItem(ONBOARDING_STORAGE_KEY)
    } else {
      window.localStorage.setItem(ONBOARDING_STORAGE_KEY, JSON.stringify(map))
    }
    return true
  } catch {
    return false
  }
}

export function getOnboardingRecord(userId: string): OnboardingRecord | null {
  if (!userId) return null
  return readStoreMap()[userId] ?? null
}

export function hasFinishedOnboarding(userId: string): boolean {
  const record = getOnboardingRecord(userId)
  return record?.status === 'completed' || record?.status === 'skipped'
}

export function saveOnboardingRecord(
  userId: string,
  record: OnboardingRecord,
): boolean {
  if (!userId) return false
  const map = readStoreMap()
  map[userId] = record
  return writeStoreMap(map)
}

export function clearOnboardingRecord(userId: string): void {
  if (!userId) return
  const map = readStoreMap()
  if (!(userId in map)) return
  delete map[userId]
  writeStoreMap(map)
}

export function clearAllOnboardingRecords(): void {
  try {
    window.localStorage.removeItem(ONBOARDING_STORAGE_KEY)
    window.localStorage.removeItem(PENDING_SIGNUP_EMAIL_KEY)
  } catch {
    // Non-fatal if browser storage is blocked.
  }
}

/**
 * Remembers the email that just registered so onboarding is still offered
 * after the user finishes email verification and signs in for the first time.
 */
export function markPendingOnboardingAfterSignup(email: string): void {
  const normalized = email.trim().toLowerCase()
  if (!normalized) return
  try {
    window.localStorage.setItem(PENDING_SIGNUP_EMAIL_KEY, normalized)
  } catch {
    // Non-fatal if browser storage is blocked.
  }
}

export function consumePendingOnboardingAfterSignup(
  email: string | null,
): boolean {
  if (!email) return false
  try {
    const stored = window.localStorage.getItem(PENDING_SIGNUP_EMAIL_KEY)
    if (!stored) return false
    if (stored === email.trim().toLowerCase()) {
      window.localStorage.removeItem(PENDING_SIGNUP_EMAIL_KEY)
      return true
    }
    return false
  } catch {
    return false
  }
}
