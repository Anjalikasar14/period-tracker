import { isValidDateString } from '@period-tracker/shared'
import type {
  CompanionPermissions,
  CompanionPersonalContext,
  ConversationTurn,
  DailyLogContextEntry,
  PeriodHistoryContext,
  ProfileContext,
  ValidatedChatRequest,
} from './types.js'

const MAX_MESSAGE_LENGTH = 2000
const MAX_HISTORY_TURN_LENGTH = 4000
const MAX_HISTORY_TURNS = 12
const MAX_DAILY_LOG_ENTRIES = 14
const MAX_RECENT_PERIODS = 12
const MAX_STRING_FIELD_LENGTH = 120
const MAX_SYMPTOMS_PER_DAY = 16

const VALID_FLOW_VALUES = new Set([
  'none',
  'spotting',
  'light',
  'medium',
  'heavy',
])

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function stripControlChars(value: string): string {
  // Remove ASCII control characters (0x00-0x1F and 0x7F) from metadata strings.
  let out = ''
  for (let i = 0; i < value.length; i += 1) {
    const code = value.charCodeAt(i)
    if (code >= 32 && code !== 127) {
      out += value[i]
    }
  }
  return out
}

function sanitizeOptionalString(
  raw: unknown,
  maxLength = MAX_STRING_FIELD_LENGTH,
): string | null {
  if (raw === null || raw === undefined) return null
  if (typeof raw !== 'string') return null
  const trimmed = stripControlChars(raw).trim()
  return trimmed.length > 0 ? trimmed.slice(0, maxLength) : null
}

function sanitizeOptionalNumber(
  raw: unknown,
  min?: number,
  max?: number,
): number | null {
  if (raw === null || raw === undefined) return null
  if (typeof raw !== 'number' || !Number.isFinite(raw)) return null
  if (min !== undefined && raw < min) return null
  if (max !== undefined && raw > max) return null
  return raw
}

function validatePermissions(raw: unknown): CompanionPermissions | null {
  if (!isPlainObject(raw)) return null
  if (
    typeof raw.allowPeriodHistory !== 'boolean' ||
    typeof raw.allowDailyLogs !== 'boolean' ||
    typeof raw.allowProfile !== 'boolean'
  ) {
    return null
  }
  return {
    allowPeriodHistory: raw.allowPeriodHistory,
    allowDailyLogs: raw.allowDailyLogs,
    allowProfile: raw.allowProfile,
  }
}

function validateHistory(raw: unknown): ConversationTurn[] | null {
  if (raw === undefined) return []
  if (!Array.isArray(raw) || raw.length > MAX_HISTORY_TURNS) return null

  const turns: ConversationTurn[] = []
  for (const item of raw) {
    if (!isPlainObject(item)) return null
    if (item.role !== 'user' && item.role !== 'assistant') return null
    if (typeof item.content !== 'string') return null
    const content = item.content.trim()
    const maxLen =
      item.role === 'assistant' ? MAX_HISTORY_TURN_LENGTH : MAX_MESSAGE_LENGTH
    if (content.length === 0 || content.length > maxLen) return null
    turns.push({ role: item.role, content })
  }
  return turns
}

function validatePeriodHistoryContext(
  raw: unknown,
): PeriodHistoryContext | null | 'invalid' {
  if (raw === undefined) return null
  if (!isPlainObject(raw) || !Array.isArray(raw.recentPeriods)) return 'invalid'

  const recentPeriods = []
  for (const item of raw.recentPeriods.slice(0, MAX_RECENT_PERIODS)) {
    if (!isPlainObject(item) || !isValidDateString(item.startDate)) {
      return 'invalid'
    }
    if (
      item.endDate !== undefined &&
      item.endDate !== null &&
      !isValidDateString(item.endDate)
    ) {
      return 'invalid'
    }
    recentPeriods.push({
      startDate: item.startDate,
      ...(typeof item.endDate === 'string' ? { endDate: item.endDate } : {}),
    })
  }

  const estimatedWindowStart = sanitizeOptionalString(
    raw.estimatedWindowStart,
    10,
  )
  const estimatedWindowEnd = sanitizeOptionalString(raw.estimatedWindowEnd, 10)
  if (
    (estimatedWindowStart !== null && !isValidDateString(estimatedWindowStart)) ||
    (estimatedWindowEnd !== null && !isValidDateString(estimatedWindowEnd))
  ) {
    return 'invalid'
  }

  return {
    totalLoggedPeriods:
      typeof raw.totalLoggedPeriods === 'number' &&
      Number.isInteger(raw.totalLoggedPeriods) &&
      raw.totalLoggedPeriods >= 0
        ? raw.totalLoggedPeriods
        : 0,
    completedCyclesCount:
      typeof raw.completedCyclesCount === 'number' &&
      Number.isInteger(raw.completedCyclesCount) &&
      raw.completedCyclesCount >= 0
        ? raw.completedCyclesCount
        : 0,
    averageCycleLengthDays: sanitizeOptionalNumber(
      raw.averageCycleLengthDays,
      1,
      365,
    ),
    currentCycleDay: sanitizeOptionalNumber(raw.currentCycleDay, 1, 366),
    estimatedWindowStart,
    estimatedWindowEnd,
    confidence:
      typeof raw.confidence === 'string'
        ? raw.confidence.slice(0, 32)
        : 'insufficient',
    recentPeriods,
  }
}

function validateDailyLogsContext(
  raw: unknown,
): DailyLogContextEntry[] | null | 'invalid' {
  if (raw === undefined) return null
  if (!Array.isArray(raw) || raw.length > MAX_DAILY_LOG_ENTRIES) {
    return 'invalid'
  }

  const entries: DailyLogContextEntry[] = []
  for (const item of raw) {
    if (!isPlainObject(item) || !isValidDateString(item.date)) return 'invalid'
    const flow =
      item.flow === null || item.flow === undefined
        ? null
        : typeof item.flow === 'string' && VALID_FLOW_VALUES.has(item.flow)
          ? (item.flow as DailyLogContextEntry['flow'])
          : 'invalid'
    if (flow === 'invalid') return 'invalid'

    const mood = sanitizeOptionalString(item.mood, 40)
    const symptoms = Array.isArray(item.symptoms)
      ? item.symptoms
          .filter((s): s is string => typeof s === 'string')
          .map((s) => stripControlChars(s).trim().slice(0, 40))
          .filter((s) => s.length > 0)
          .slice(0, MAX_SYMPTOMS_PER_DAY)
      : []

    entries.push({ date: item.date, flow, mood, symptoms })
  }

  return entries
}

function validateProfileContext(raw: unknown): ProfileContext | null | 'invalid' {
  if (raw === undefined) return null
  if (!isPlainObject(raw)) return 'invalid'

  return {
    displayName: sanitizeOptionalString(raw.displayName, 40),
    usualCycleLengthDays: sanitizeOptionalNumber(
      raw.usualCycleLengthDays,
      1,
      365,
    ),
    usualPeriodDurationDays: sanitizeOptionalNumber(
      raw.usualPeriodDurationDays,
      1,
      60,
    ),
    regularity: sanitizeOptionalString(raw.regularity, 40),
    heightSummary: sanitizeOptionalString(raw.heightSummary, 32),
    weightSummary: sanitizeOptionalString(raw.weightSummary, 32),
  }
}

export function validateChatRequest(
  body: unknown,
): { ok: true; data: ValidatedChatRequest } | { ok: false; message: string } {
  if (!isPlainObject(body)) {
    return { ok: false, message: 'Request body must be a JSON object.' }
  }

  if (typeof body.message !== 'string') {
    return { ok: false, message: 'Field "message" must be a non-empty string.' }
  }

  const message = body.message.trim()
  if (message.length === 0) {
    return { ok: false, message: 'Please enter a message before sending.' }
  }
  if (message.length > MAX_MESSAGE_LENGTH) {
    return {
      ok: false,
      message: `Message is too long (max ${MAX_MESSAGE_LENGTH} characters).`,
    }
  }

  const permissions = validatePermissions(body.permissions)
  if (!permissions) {
    return {
      ok: false,
      message:
        'Field "permissions" must specify boolean allowPeriodHistory, allowDailyLogs, and allowProfile flags.',
    }
  }

  const history = validateHistory(body.history)
  if (history === null) {
    return {
      ok: false,
      message: `Field "history" must be an array of at most ${MAX_HISTORY_TURNS} valid user/assistant turns.`,
    }
  }

  const context: CompanionPersonalContext = {}
  if (body.context !== undefined) {
    if (!isPlainObject(body.context)) {
      return { ok: false, message: 'Field "context" must be an object.' }
    }

    const periodHistory = validatePeriodHistoryContext(
      body.context.periodHistory,
    )
    if (periodHistory === 'invalid') {
      return { ok: false, message: 'Invalid periodHistory context format.' }
    }
    if (periodHistory !== null) context.periodHistory = periodHistory

    const dailyLogs = validateDailyLogsContext(body.context.dailyLogs)
    if (dailyLogs === 'invalid') {
      return { ok: false, message: 'Invalid dailyLogs context format.' }
    }
    if (dailyLogs !== null) context.dailyLogs = dailyLogs

    const profile = validateProfileContext(body.context.profile)
    if (profile === 'invalid') {
      return { ok: false, message: 'Invalid profile context format.' }
    }
    if (profile !== null) context.profile = profile
  }

  return {
    ok: true,
    data: {
      message,
      history,
      permissions,
      context,
    },
  }
}
