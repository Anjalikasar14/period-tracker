import type { DateString } from '../types/tracker'

export const JOURNAL_STORAGE_KEY = 'herspace-journal-v1'
export const MAX_JOURNAL_NOTE_LENGTH = 1500
const MAX_JOURNAL_NOTES = 200

export type JournalNote = {
  id: string
  date: DateString
  content: string
  updatedAt: string
}

/**
 * Loads private personal journal notes from their own isolated localStorage key.
 * Journal notes are intentionally separate from schema v4 tracking data and are
 * NEVER automatically included in Ask AI requests.
 */
export function loadJournalNotes(): JournalNote[] {
  try {
    const raw = window.localStorage.getItem(JOURNAL_STORAGE_KEY)
    if (!raw) return []
    const parsed = JSON.parse(raw) as unknown
    if (!Array.isArray(parsed)) return []

    return parsed
      .filter(
        (item): item is JournalNote =>
          typeof item === 'object' &&
          item !== null &&
          typeof (item as JournalNote).id === 'string' &&
          typeof (item as JournalNote).date === 'string' &&
          typeof (item as JournalNote).content === 'string' &&
          (item as JournalNote).content.trim().length > 0 &&
          typeof (item as JournalNote).updatedAt === 'string',
      )
      .slice(0, MAX_JOURNAL_NOTES)
  } catch {
    return []
  }
}

export function saveJournalNotes(notes: readonly JournalNote[]): boolean {
  try {
    window.localStorage.setItem(
      JOURNAL_STORAGE_KEY,
      JSON.stringify(notes.slice(0, MAX_JOURNAL_NOTES)),
    )
    return true
  } catch {
    return false
  }
}

export function clearAllJournalNotes(): boolean {
  try {
    window.localStorage.removeItem(JOURNAL_STORAGE_KEY)
    return true
  } catch {
    return false
  }
}
