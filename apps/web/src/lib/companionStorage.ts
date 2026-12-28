import {
  COMPANION_STORAGE_KEY,
  COMPANION_STORAGE_SCHEMA_VERSION,
  MAX_COMPANION_MESSAGES,
  type CompanionMessage,
  type CompanionPermissions,
  type CompanionStorageData,
} from '../types/companion'
import type { StorageError } from '../types/tracker'

/**
 * Privacy-first default: ALL personal context sharing permissions start OFF.
 * Users explicitly opt in to each category.
 */
export function createDefaultCompanionPermissions(): CompanionPermissions {
  return {
    allowPeriodHistory: false,
    allowDailyLogs: false,
    allowProfile: false,
  }
}

export function createEmptyCompanionData(): CompanionStorageData {
  return {
    schemaVersion: COMPANION_STORAGE_SCHEMA_VERSION,
    permissions: createDefaultCompanionPermissions(),
    consentCompleted: false,
    messages: [],
  }
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function sanitizePermissions(raw: unknown): CompanionPermissions {
  if (!isPlainObject(raw)) return createDefaultCompanionPermissions()
  return {
    allowPeriodHistory: raw.allowPeriodHistory === true,
    allowDailyLogs: raw.allowDailyLogs === true,
    allowProfile: raw.allowProfile === true,
  }
}

function sanitizeMessages(raw: unknown): CompanionMessage[] {
  if (!Array.isArray(raw)) return []
  const cleaned: CompanionMessage[] = []

  for (const item of raw) {
    if (!isPlainObject(item)) continue
    if (typeof item.id !== 'string' || item.id.trim() === '') continue
    if (item.role !== 'user' && item.role !== 'assistant') continue
    if (typeof item.content !== 'string' || item.content.trim() === '') continue
    if (typeof item.createdAt !== 'string') continue

    const message: CompanionMessage = {
      id: item.id,
      role: item.role,
      content: item.content,
      createdAt: item.createdAt,
    }

    if (
      isPlainObject(item.safetyNotice) &&
      (item.safetyNotice.level === 'urgent' ||
        item.safetyNotice.level === 'caution') &&
      typeof item.safetyNotice.message === 'string'
    ) {
      message.safetyNotice = {
        level: item.safetyNotice.level,
        message: item.safetyNotice.message,
      }
    }

    if (isPlainObject(item.usedContextSummary)) {
      message.usedContextSummary = {
        includedPeriodHistory:
          item.usedContextSummary.includedPeriodHistory === true,
        includedDailyLogs: item.usedContextSummary.includedDailyLogs === true,
        includedProfile: item.usedContextSummary.includedProfile === true,
      }
    }

    if (typeof item.provider === 'string') {
      message.provider = item.provider
    }
    if (typeof item.model === 'string' || item.model === null) {
      message.model = item.model
    }

    cleaned.push(message)
  }

  return cleaned.slice(-MAX_COMPANION_MESSAGES)
}

function classifyError(error: unknown): StorageError {
  if (
    error instanceof DOMException &&
    (error.name === 'QuotaExceededError' ||
      error.name === 'NS_ERROR_DOM_QUOTA_REACHED')
  ) {
    return {
      kind: 'quota-exceeded',
      message:
        'Browser storage is full — companion chat changes are kept in memory only for this session.',
    }
  }
  if (error instanceof DOMException && error.name === 'SecurityError') {
    return {
      kind: 'unavailable',
      message:
        'Browser storage is blocked — companion chat changes will not survive a refresh.',
    }
  }
  return {
    kind: 'unknown',
    message:
      'Could not save companion chat history in this browser session.',
  }
}

/**
 * Loads AI Companion chat history & opt-in permissions from its own dedicated
 * localStorage key ('period-tracker-companion-v1'), completely separate from
 * schema v4 period tracking data ('period-tracker-data').
 */
export function loadCompanionData(): {
  data: CompanionStorageData
  warning: string | null
} {
  let raw: string | null
  try {
    raw = window.localStorage.getItem(COMPANION_STORAGE_KEY)
  } catch {
    return {
      data: createEmptyCompanionData(),
      warning:
        'Browser storage is unavailable — companion chat will stay in memory only.',
    }
  }

  if (raw === null) {
    return { data: createEmptyCompanionData(), warning: null }
  }

  let parsed: unknown
  try {
    parsed = JSON.parse(raw)
  } catch {
    return {
      data: createEmptyCompanionData(),
      warning:
        'Saved Ask AI chat history could not be read and was reset to a fresh session (your HerSpace data is untouched).',
    }
  }

  if (
    !isPlainObject(parsed) ||
    parsed.schemaVersion !== COMPANION_STORAGE_SCHEMA_VERSION
  ) {
    return {
      data: createEmptyCompanionData(),
      warning:
        'Saved Ask AI chat uses an unsupported version and was not loaded (your HerSpace data is untouched).',
    }
  }

  return {
    data: {
      schemaVersion: COMPANION_STORAGE_SCHEMA_VERSION,
      permissions: sanitizePermissions(parsed.permissions),
      consentCompleted: parsed.consentCompleted === true,
      messages: sanitizeMessages(parsed.messages),
    },
    warning: null,
  }
}

export function saveCompanionData(
  data: CompanionStorageData,
): { ok: true } | { ok: false; error: StorageError } {
  const capped: CompanionStorageData = {
    schemaVersion: COMPANION_STORAGE_SCHEMA_VERSION,
    permissions: data.permissions,
    consentCompleted: data.consentCompleted === true,
    messages: data.messages.slice(-MAX_COMPANION_MESSAGES),
  }

  try {
    window.localStorage.setItem(COMPANION_STORAGE_KEY, JSON.stringify(capped))
    return { ok: true }
  } catch (error) {
    return { ok: false, error: classifyError(error) }
  }
}

/**
 * Clears ONLY chat messages while preserving the user's permission toggles,
 * explicit consent flag, and all unrelated browser keys (including period-tracker-data).
 */
export function clearCompanionMessages(
  currentPermissions: CompanionPermissions,
  consentCompleted = true,
): { ok: true } | { ok: false; error: StorageError } {
  return saveCompanionData({
    schemaVersion: COMPANION_STORAGE_SCHEMA_VERSION,
    permissions: currentPermissions,
    consentCompleted,
    messages: [],
  })
}

/**
 * Completely removes the Ask AI localStorage key (chat history, permissions,
 * and consent flag) without touching period-tracker-data or unrelated keys.
 */
export function clearAllCompanionData():
  | { ok: true }
  | { ok: false; error: StorageError } {
  try {
    window.localStorage.removeItem(COMPANION_STORAGE_KEY)
    return { ok: true }
  } catch (error) {
    return { ok: false, error: classifyError(error) }
  }
}

export function getCompanionMessageCount(): number {
  return loadCompanionData().data.messages.length
}
