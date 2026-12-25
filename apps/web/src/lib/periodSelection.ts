import {
  addDays,
  compareDateStrings,
  diffInDays,
  episodesOverlap,
  isValidDateString,
} from '@period-tracker/shared'
import type { DateString, PeriodLogEntry } from '../types/tracker'

export type PeriodModification = {
  before: PeriodLogEntry
  after: PeriodLogEntry
}

export type PeriodSelectionDiff = {
  proposedRecords: PeriodLogEntry[]
  added: PeriodLogEntry[]
  removed: PeriodLogEntry[]
  modified: PeriodModification[]
  unchanged: PeriodLogEntry[]
  hasChanges: boolean
  requiresConfirmation: boolean
}

function recordKey(record: PeriodLogEntry): string {
  return `${record.startDate}|${record.endDate ?? ''}`
}

/**
 * Expands valid period records into a sorted unique list of YYYY-MM-DD dates.
 * Ongoing records (no endDate) expand to ONLY their recorded startDate — never projecting forward.
 */
export function expandPeriodsToSortedDates(
  records: readonly PeriodLogEntry[],
): DateString[] {
  const dates = new Set<DateString>()

  for (const record of records) {
    if (!isValidDateString(record.startDate)) continue

    const effectiveEnd =
      record.endDate &&
      isValidDateString(record.endDate) &&
      compareDateStrings(record.endDate, record.startDate) >= 0
        ? record.endDate
        : record.startDate

    let cursor = record.startDate
    let guard = 0
    while (compareDateStrings(cursor, effectiveEnd) <= 0 && guard < 366) {
      dates.add(cursor)
      cursor = addDays(cursor, 1)
      guard += 1
    }
  }

  return Array.from(dates).sort(compareDateStrings)
}

/**
 * Groups sorted unique YYYY-MM-DD dates into contiguous period records.
 * Single-day selections stay startDate-only (no fabricated endDate).
 * Multi-day consecutive runs become { startDate, endDate }.
 * Preserves read-only legacyOverallFlow from the earliest overlapping original record.
 */
export function groupDatesIntoPeriodRecords(
  selectedDates: readonly DateString[],
  originalRecords: readonly PeriodLogEntry[],
): PeriodLogEntry[] {
  const uniqueSorted = Array.from(
    new Set(selectedDates.filter(isValidDateString)),
  ).sort(compareDateStrings)

  if (uniqueSorted.length === 0) return []

  const groups: DateString[][] = []
  let currentGroup: DateString[] = [uniqueSorted[0]]

  for (let i = 1; i < uniqueSorted.length; i += 1) {
    const prev = uniqueSorted[i - 1]
    const next = uniqueSorted[i]

    if (diffInDays(prev, next) === 1) {
      currentGroup.push(next)
    } else {
      groups.push(currentGroup)
      currentGroup = [next]
    }
  }
  groups.push(currentGroup)

  const sortedOriginals = [...originalRecords].sort((a, b) =>
    compareDateStrings(a.startDate, b.startDate),
  )

  return groups.map((group) => {
    const startDate = group[0]
    const endDate = group.length > 1 ? group[group.length - 1] : undefined
    const draft: PeriodLogEntry = {
      startDate,
      ...(endDate ? { endDate } : {}),
    }

    const legacySource = sortedOriginals.find(
      (orig) => orig.legacyOverallFlow && episodesOverlap(orig, draft),
    )

    return legacySource?.legacyOverallFlow
      ? { ...draft, legacyOverallFlow: legacySource.legacyOverallFlow }
      : draft
  })
}

/**
 * Computes exact added, removed, modified, and unchanged period records
 * when reconciling ticked calendar dates against currently saved records.
 */
export function computePeriodSelectionDiff(
  originalRecords: readonly PeriodLogEntry[],
  selectedDates: readonly DateString[],
): PeriodSelectionDiff {
  const sortedOriginals = [...originalRecords].sort((a, b) =>
    compareDateStrings(a.startDate, b.startDate),
  )
  const proposedRecords = groupDatesIntoPeriodRecords(
    selectedDates,
    sortedOriginals,
  )

  const unchanged: PeriodLogEntry[] = []
  const matchedOriginalIndices = new Set<number>()
  const matchedProposedIndices = new Set<number>()

  // Pass 1: exact matches (same startDate and endDate)
  for (let p = 0; p < proposedRecords.length; p += 1) {
    const prop = proposedRecords[p]
    const exactIdx = sortedOriginals.findIndex(
      (orig, idx) =>
        !matchedOriginalIndices.has(idx) && recordKey(orig) === recordKey(prop),
    )
    if (exactIdx !== -1) {
      matchedOriginalIndices.add(exactIdx)
      matchedProposedIndices.add(p)
      unchanged.push(prop)
    }
  }

  // Pass 2: overlapping pairs treated as modified existing periods
  const modified: PeriodModification[] = []
  for (let p = 0; p < proposedRecords.length; p += 1) {
    if (matchedProposedIndices.has(p)) continue
    const prop = proposedRecords[p]

    const overlapIdx = sortedOriginals.findIndex(
      (orig, idx) =>
        !matchedOriginalIndices.has(idx) && episodesOverlap(orig, prop),
    )
    if (overlapIdx !== -1) {
      matchedOriginalIndices.add(overlapIdx)
      matchedProposedIndices.add(p)
      modified.push({
        before: sortedOriginals[overlapIdx],
        after: prop,
      })
    }
  }

  // Remaining unmatched proposed records are brand new additions
  const added = proposedRecords.filter(
    (_, idx) => !matchedProposedIndices.has(idx),
  )

  // Remaining unmatched original records were completely unticked (removed)
  const removed = sortedOriginals.filter(
    (_, idx) => !matchedOriginalIndices.has(idx),
  )

  const hasChanges =
    added.length > 0 || removed.length > 0 || modified.length > 0
  const requiresConfirmation = removed.length > 0 || modified.length > 0

  return {
    proposedRecords,
    added,
    removed,
    modified,
    unchanged,
    hasChanges,
    requiresConfirmation,
  }
}

export function formatPeriodRange(record: PeriodLogEntry): string {
  return record.endDate
    ? `${record.startDate} – ${record.endDate}`
    : record.startDate
}
