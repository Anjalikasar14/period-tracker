import type { DateString } from './types.js'

const DATE_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/
const MS_PER_DAY = 86_400_000

/**
 * Strictly validates a calendar date string in `"YYYY-MM-DD"` format.
 * Rejects malformed strings (e.g., `"2026-1-5"`, `"2026/12/01"`) and
 * impossible calendar dates (e.g., `"2026-02-29"`, `"2026-04-31"`).
 */
export function isValidDateString(value: unknown): value is DateString {
  if (typeof value !== 'string') return false

  const match = DATE_PATTERN.exec(value)
  if (!match) return false

  const year = Number(match[1])
  const month = Number(match[2])
  const day = Number(match[3])

  if (month < 1 || month > 12 || day < 1 || day > 31) {
    return false
  }

  const utcDate = new Date(Date.UTC(year, month - 1, day))

  // Verify no overflow occurred (e.g., Feb 29 on a non-leap year rolling into Mar 1).
  return (
    utcDate.getUTCFullYear() === year &&
    utcDate.getUTCMonth() === month - 1 &&
    utcDate.getUTCDate() === day
  )
}

/**
 * Parses a validated `"YYYY-MM-DD"` string into UTC midnight milliseconds.
 * Throws a `RangeError` if the input is not a valid calendar date string.
 */
export function parseDateToUtcMs(date: DateString): number {
  if (!isValidDateString(date)) {
    throw new RangeError(
      `Invalid date string "${String(date)}". Expected a valid calendar date in YYYY-MM-DD format.`,
    )
  }

  const match = DATE_PATTERN.exec(date)
  if (!match) {
    throw new RangeError(`Invalid date string "${date}".`)
  }

  const year = Number(match[1])
  const month = Number(match[2])
  const day = Number(match[3])

  return Date.UTC(year, month - 1, day)
}

/**
 * Formats a UTC timestamp (milliseconds) as a `"YYYY-MM-DD"` calendar string.
 */
export function formatUtcMsToDateString(utcMs: number): DateString {
  if (!Number.isFinite(utcMs)) {
    throw new RangeError(`Invalid UTC timestamp: ${String(utcMs)}.`)
  }

  const date = new Date(utcMs)
  const year = String(date.getUTCFullYear()).padStart(4, '0')
  const month = String(date.getUTCMonth() + 1).padStart(2, '0')
  const day = String(date.getUTCDate()).padStart(2, '0')

  return `${year}-${month}-${day}`
}

/**
 * Adds (or subtracts, when negative) an integer number of calendar days to a `"YYYY-MM-DD"` string.
 * Operates purely at UTC midnight so Daylight Saving Time transitions never shift the result.
 */
export function addDays(date: DateString, days: number): DateString {
  if (!Number.isInteger(days)) {
    throw new RangeError(
      `Invalid day offset "${String(days)}". Expected an integer.`,
    )
  }

  const baseUtcMs = parseDateToUtcMs(date)
  return formatUtcMsToDateString(baseUtcMs + days * MS_PER_DAY)
}

/**
 * Returns the signed whole-day difference (`end - start`) between two `"YYYY-MM-DD"` strings.
 * Positive when `end` is after `start`, negative when `end` is before `start`, `0` when equal.
 */
export function diffInDays(start: DateString, end: DateString): number {
  const startUtcMs = parseDateToUtcMs(start)
  const endUtcMs = parseDateToUtcMs(end)

  return Math.round((endUtcMs - startUtcMs) / MS_PER_DAY)
}

/**
 * Chronologically compares two valid `"YYYY-MM-DD"` strings.
 * Returns a negative number if `a < b`, `0` if equal, or a positive number if `a > b`.
 */
export function compareDateStrings(a: DateString, b: DateString): number {
  const aUtcMs = parseDateToUtcMs(a)
  const bUtcMs = parseDateToUtcMs(b)

  if (aUtcMs < bUtcMs) return -1
  if (aUtcMs > bUtcMs) return 1
  return 0
}

/**
 * Formats a `Date` instance using its **local** calendar year, month, and day as `"YYYY-MM-DD"`.
 * This ensures a user in a positive or negative UTC offset sees their own calendar day.
 */
export function getTodayDateString(now: Date = new Date()): DateString {
  if (!(now instanceof Date) || Number.isNaN(now.getTime())) {
    throw new RangeError('Invalid Date instance passed to getTodayDateString.')
  }

  const year = String(now.getFullYear()).padStart(4, '0')
  const month = String(now.getMonth() + 1).padStart(2, '0')
  const day = String(now.getDate()).padStart(2, '0')

  return `${year}-${month}-${day}`
}
