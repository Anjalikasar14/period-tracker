import {
  COMPANION_STORAGE_KEY,
  COMPANION_STORAGE_SCHEMA_VERSION,
  MAX_COMPANION_MESSAGES,
  type CompanionMessage,
  type CompanionPermissions,
  type CompanionStorageData,
  type CompanionThread,
} from '../types/companion'
import type { StorageError } from '../types/tracker'

export const DEFAULT_THREAD_ID = 'thread-default'
const MAX_THREADS = 20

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
    threads: [],
    activeThreadId: DEFAULT_THREAD_ID,
  }
}

export function deriveThreadTitle(messages: readonly CompanionMessage[]): string {
  const firstUser = messages.find((m) => m.role === 'user')
  if (!firstUser) return 'New chat'
  const compact = firstUser.content.replace(/\s+/g, ' ').trim()
  return compact.length > 42 ? `${compact.slice(0, 42)}…` : compact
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

function sanitizeThreads(
  rawThreads: unknown,
  fallbackMessages: CompanionMessage[],
): CompanionThread[] {
  if (Array.isArray(rawThreads)) {
    const cleaned: CompanionThread[] = []
    for (const item of rawThreads) {
      if (!isPlainObject(item)) continue
      if (typeof item.id !== 'string' || item.id.trim() === '') continue
      const messages = sanitizeMessages(item.messages)
      if (messages.length === 0) continue
      cleaned.push({
        id: item.id,
        title:
          typeof item.title === 'string' && item.title.trim().length > 0
            ? item.title.trim().slice(0, 60)
            : deriveThreadTitle(messages),
        updatedAt:
          typeof item.updatedAt === 'string'
            ? item.updatedAt
            : messages[messages.length - 1].createdAt,
        messages,
      })
    }
    if (cleaned.length > 0) return cleaned.slice(-MAX_THREADS)
  }

  if (fallbackMessages.length > 0) {
    return [
      {
        id: DEFAULT_THREAD_ID,
        title: deriveThreadTitle(fallbackMessages),
        updatedAt: fallbackMessages[fallbackMessages.length - 1].createdAt,
        messages: fallbackMessages,
      },
    ]
  }

  return []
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
        'Browser storage is full — Ask AI changes are kept in memory only for this session.',
    }
  }
  if (error instanceof DOMException && error.name === 'SecurityError') {
    return {
      kind: 'unavailable',
      message:
        'Browser storage is blocked — Ask AI changes will not survive a refresh.',
    }
  }
  return {
    kind: 'unknown',
    message: 'Could not save Ask AI chat history in this browser session.',
  }
}

/**
 * Loads Ask AI chat history, conversation threads, consent flag & opt-in
 * permissions from its dedicated localStorage key ('period-tracker-companion-v1').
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
        'Browser storage is unavailable — Ask AI chat will stay in memory only.',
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

  const legacyMessages = sanitizeMessages(parsed.messages)
  const threads = sanitizeThreads(parsed.threads, legacyMessages)
  const activeThreadId =
    typeof parsed.activeThreadId === 'string' &&
    parsed.activeThreadId.trim().length > 0
      ? parsed.activeThreadId
      : (threads[threads.length - 1]?.id ?? DEFAULT_THREAD_ID)

  const activeThread = threads.find((t) => t.id === activeThreadId)
  const messages = activeThread
    ? activeThread.messages
    : Array.isArray(parsed.threads)
      ? []
      : legacyMessages

  return {
    data: {
      schemaVersion: COMPANION_STORAGE_SCHEMA_VERSION,
      permissions: sanitizePermissions(parsed.permissions),
      consentCompleted: parsed.consentCompleted === true,
      messages,
      threads,
      activeThreadId,
    },
    warning: null,
  }
}

export function saveCompanionData(
  data: CompanionStorageData,
): { ok: true } | { ok: false; error: StorageError } {
  const cappedMessages = data.messages.slice(-MAX_COMPANION_MESSAGES)
  const cappedThreads = data.threads
    ? data.threads.slice(-MAX_THREADS).map((thread) => ({
        ...thread,
        messages: thread.messages.slice(-MAX_COMPANION_MESSAGES),
      }))
    : undefined

  const capped: CompanionStorageData = {
    schemaVersion: COMPANION_STORAGE_SCHEMA_VERSION,
    permissions: data.permissions,
    consentCompleted: data.consentCompleted === true,
    messages: cappedMessages,
    ...(cappedThreads ? { threads: cappedThreads } : {}),
    ...(data.activeThreadId ? { activeThreadId: data.activeThreadId } : {}),
  }

  try {
    window.localStorage.setItem(COMPANION_STORAGE_KEY, JSON.stringify(capped))
    return { ok: true }
  } catch (error) {
    return { ok: false, error: classifyError(error) }
  }
}

/**
 * Deletes ALL Ask AI conversations (every thread and message) while preserving
 * permission toggles, explicit consent flag, and all unrelated browser keys.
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
    threads: [],
    activeThreadId: DEFAULT_THREAD_ID,
  })
}

/**
 * Completely removes the Ask AI localStorage key (chat history, threads,
 * permissions, and consent flag) without touching period-tracker-data or unrelated keys.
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
  const loaded = loadCompanionData().data
  if (loaded.threads && loaded.threads.length > 0) {
    return loaded.threads.reduce((sum, thread) => sum + thread.messages.length, 0)
  }
  return loaded.messages.length
}
