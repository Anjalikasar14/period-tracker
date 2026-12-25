import {
  addDays,
  calculateCycleSummary,
  compareDateStrings,
  diffInDays,
  episodesOverlap,
  getTodayDateString,
  isValidDateString,
  parseDateToUtcMs,
} from '@period-tracker/shared'
import { useMemo, useState } from 'react'
import { CalendarView } from './components/calendar/CalendarView'
import { CycleOverviewCard } from './components/dashboard/CycleOverviewCard'
import { CycleHistoryView } from './components/history/CycleHistoryView'
import { InsightsView } from './components/insights/InsightsView'
import { DashboardHeader } from './components/layout/DashboardHeader'
import { Sidebar } from './components/layout/Sidebar'
import { CycleSetupModal } from './components/onboarding/CycleSetupModal'
import { DataBackupCard } from './components/settings/DataBackupCard'
import { MyProfileCard } from './components/settings/MyProfileCard'
import { PrivacySettingsCard } from './components/settings/PrivacySettingsCard'
import { Badge } from './components/ui/Badge'
import { WhiteBlossom } from './components/ui/Botanicals'
import { Card } from './components/ui/Card'
import { CheckIcon, CrescentIcon, InfoIcon, PlusIcon } from './components/ui/Icons'
import { NAV_ITEMS } from './data/mockData'
import {
  clearTrackerData,
  createDefaultCyclePreferences,
  loadTrackerData,
  saveTrackerData,
} from './lib/storage'
import {
  TRACKER_STORAGE_SCHEMA_VERSION,
  type CalendarMonth,
  type CloseStartGroup,
  type CyclePreferences,
  type DailyLogEntry,
  type DateString,
  type EstimatedFertileWindow,
  type EstimatedWindow,
  type NavId,
  type PeriodDayRole,
  type PeriodLogEntry,
  type StorageError,
  type StorageWarning,
  type StoredTrackerData,
} from './types/tracker'

const FULL_DATE_FORMATTER = new Intl.DateTimeFormat('en-US', {
  weekday: 'long',
  month: 'long',
  day: 'numeric',
  year: 'numeric',
  timeZone: 'UTC',
})

const EMPTY_DAILY_LOG: DailyLogEntry = {
  flow: null,
  mood: null,
  symptoms: [],
}

function getCalendarMonthFromDate(date: DateString): CalendarMonth {
  const parsed = new Date(parseDateToUtcMs(date))
  return {
    year: parsed.getUTCFullYear(),
    monthIndex: parsed.getUTCMonth(),
  }
}

function shiftMonth(month: CalendarMonth, delta: number): CalendarMonth {
  const shifted = new Date(Date.UTC(month.year, month.monthIndex + delta, 1))
  return {
    year: shifted.getUTCFullYear(),
    monthIndex: shifted.getUTCMonth(),
  }
}

function expandEpisodeDates(records: readonly PeriodLogEntry[]): Set<DateString> {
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

  return dates
}

/**
 * Maps each logged period day to a visual role (start / end / single / middle).
 * Ongoing periods (no endDate) mark ONLY startDate and never project into future days.
 * Safely prioritizes boundary edges when legacy records overlap.
 */
function buildPeriodDayRoles(
  records: readonly PeriodLogEntry[],
): Map<DateString, PeriodDayRole> {
  const roles = new Map<DateString, PeriodDayRole>()

  function setRole(date: DateString, nextRole: PeriodDayRole) {
    const existing = roles.get(date)
    if (!existing) {
      roles.set(date, nextRole)
      return
    }
    if (existing === 'single' || nextRole === 'single') {
      roles.set(date, 'single')
    } else if (
      (existing === 'start' && nextRole === 'end') ||
      (existing === 'end' && nextRole === 'start')
    ) {
      roles.set(date, 'single')
    } else if (existing === 'middle') {
      roles.set(date, nextRole)
    }
  }

  for (const record of records) {
    if (!isValidDateString(record.startDate)) continue

    if (!record.endDate || !isValidDateString(record.endDate)) {
      setRole(record.startDate, 'start')
      continue
    }

    if (compareDateStrings(record.endDate, record.startDate) < 0) {
      setRole(record.startDate, 'start')
      continue
    }

    if (record.startDate === record.endDate) {
      setRole(record.startDate, 'single')
      continue
    }

    setRole(record.startDate, 'start')
    setRole(record.endDate, 'end')

    let cursor = addDays(record.startDate, 1)
    let guard = 0
    while (compareDateStrings(cursor, record.endDate) < 0 && guard < 366) {
      setRole(cursor, 'middle')
      cursor = addDays(cursor, 1)
      guard += 1
    }
  }

  return roles
}

type SavedPeriodNotice = {
  action: 'added' | 'updated' | 'extended' | 'merged' | 'deleted' | 'setup'
  label: string
}

type PeriodSelectionState = {
  mode: 'create' | 'edit'
  editingRecord: PeriodLogEntry | null
  draftDates: DateString[]
  error: string | null
}

function App() {
  const [todayDate] = useState<DateString>(() => getTodayDateString())
  const [initialLoad] = useState(() => loadTrackerData(todayDate))

  const [activeNav, setActiveNav] = useState<NavId>('dashboard')
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false)
  const [visibleMonth, setVisibleMonth] = useState<CalendarMonth>(() =>
    getCalendarMonthFromDate(todayDate),
  )
  const [selectedDate, setSelectedDate] = useState<DateString>(todayDate)
  const [periodSelection, setPeriodSelection] =
    useState<PeriodSelectionState | null>(null)

  // Persisted locally via src/lib/storage.ts (schema v4).
  const [periodRecords, setPeriodRecords] = useState<PeriodLogEntry[]>(
    initialLoad.data.periodRecords,
  )
  const [logsByDate, setLogsByDate] = useState<
    Record<DateString, DailyLogEntry>
  >(initialLoad.data.logsByDate)
  const [cyclePreferences, setCyclePreferences] = useState<CyclePreferences>(
    initialLoad.data.cyclePreferences,
  )
  // Non-blocking profile setup invite opens only when the user chooses (after 1st period).
  const [isCycleSetupOpen, setIsCycleSetupOpen] = useState(false)
  const [loggerResetKey, setLoggerResetKey] = useState(0)
  const [profileResetKey, setProfileResetKey] = useState(0)

  const [storageWarning, setStorageWarning] = useState<StorageWarning | null>(
    initialLoad.warning,
  )
  const [storageError, setStorageError] = useState<StorageError | null>(null)
  const [savedNotice, setSavedNotice] = useState<SavedPeriodNotice | null>(null)

  // Actual historical calculations stay strictly separate from setup preferences.
  // `usualCycleLengthDays` is only passed as the fallback when 0 completed cycles exist.
  const cycleSummary = useMemo(
    () =>
      calculateCycleSummary(periodRecords, todayDate, {
        fallbackCycleLength: cyclePreferences.usualCycleLengthDays ?? undefined,
        fallbackSource:
          cyclePreferences.usualCycleLengthDays !== null
            ? 'preference'
            : 'default',
        regularity: cyclePreferences.regularity,
      }),
    [periodRecords, todayDate, cyclePreferences],
  )

  const periodDates = useMemo(
    () => expandEpisodeDates(periodRecords),
    [periodRecords],
  )

  const periodDayRoles = useMemo(
    () => buildPeriodDayRoles(periodRecords),
    [periodRecords],
  )

  const estimatedWindow: EstimatedWindow | null = useMemo(() => {
    const { windowStartDate, windowEndDate, fallbackSource } =
      cycleSummary.nextPeriodEstimate
    if (!windowStartDate || !windowEndDate) return null

    return {
      startDate: windowStartDate,
      endDate: windowEndDate,
      fallbackSource,
    }
  }, [cycleSummary.nextPeriodEstimate])

  const estimatedFertileWindow: EstimatedFertileWindow | null = useMemo(() => {
    if (!cyclePreferences.showOvulationEstimates) return null
    const {
      estimatedOvulationDate,
      fertileWindowStartDate,
      fertileWindowEndDate,
      fallbackSource,
    } = cycleSummary.ovulationEstimate
    if (
      !estimatedOvulationDate ||
      !fertileWindowStartDate ||
      !fertileWindowEndDate
    ) {
      return null
    }

    return {
      startDate: fertileWindowStartDate,
      endDate: fertileWindowEndDate,
      ovulationDate: estimatedOvulationDate,
      fallbackSource,
    }
  }, [cyclePreferences.showOvulationEstimates, cycleSummary.ovulationEstimate])

  const shouldShowProfileInvite =
    periodRecords.length >= 1 &&
    !cyclePreferences.onboardingCompleted &&
    !cyclePreferences.profilePromptDismissed

  const todayLabel = FULL_DATE_FORMATTER.format(
    new Date(parseDateToUtcMs(todayDate)),
  )

  const activeNavLabel =
    NAV_ITEMS.find((item) => item.id === activeNav)?.label ?? 'Dashboard'

  const currentDailyLog = logsByDate[selectedDate] ?? EMPTY_DAILY_LOG

  function persistSnapshot(
    nextPeriodRecords: PeriodLogEntry[],
    nextLogsByDate: Record<DateString, DailyLogEntry>,
    nextPreferences: CyclePreferences,
  ): boolean {
    const result = saveTrackerData({
      schemaVersion: TRACKER_STORAGE_SCHEMA_VERSION,
      periodRecords: nextPeriodRecords,
      logsByDate: nextLogsByDate,
      cyclePreferences: nextPreferences,
    })

    if (result.ok) {
      setStorageError(null)
      return true
    }

    setStorageError(result.error)
    return false
  }

  const blockedSelectionDates = useMemo(() => {
    if (!periodSelection) return new Set<DateString>()
    const otherRecords = periodSelection.editingRecord
      ? periodRecords.filter(
          (record) =>
            record.startDate !== periodSelection.editingRecord?.startDate,
        )
      : periodRecords
    return expandEpisodeDates(otherRecords)
  }, [periodRecords, periodSelection])

  function handleSelectNav(nextNav: NavId) {
    setActiveNav(nextNav)
    if (nextNav !== 'dashboard') {
      setPeriodSelection(null)
    }
  }

  function handleStartLogPeriod() {
    setSavedNotice(null)
    setActiveNav('dashboard')
    setPeriodSelection({
      mode: 'create',
      editingRecord: null,
      draftDates: [],
      error: null,
    })
  }

  function handleStartEditPeriod(record: PeriodLogEntry) {
    const initialDates = Array.from(expandEpisodeDates([record])).sort(
      compareDateStrings,
    )
    setSavedNotice(null)
    setVisibleMonth(getCalendarMonthFromDate(record.startDate))
    setSelectedDate(record.startDate)
    setActiveNav('dashboard')
    setPeriodSelection({
      mode: 'edit',
      editingRecord: record,
      draftDates: initialDates,
      error: null,
    })
  }

  function handleToggleSelectionDate(date: DateString) {
    if (!periodSelection) return

    if (compareDateStrings(date, todayDate) > 0) {
      setPeriodSelection((prev) =>
        prev
          ? {
              ...prev,
              error: `Future dates select nahi kar sakte (${todayDate} ya pehle choose karo).`,
            }
          : null,
      )
      return
    }

    if (blockedSelectionDates.has(date)) {
      setPeriodSelection((prev) =>
        prev
          ? {
              ...prev,
              error: `${date} ek existing period ka part hai. Koi aur date choose karo ya us period ko Edit Period se update karo.`,
            }
          : null,
      )
      return
    }

    setPeriodSelection((prev) => {
      if (!prev) return null
      const exists = prev.draftDates.includes(date)
      const nextDates = exists
        ? prev.draftDates.filter((d) => d !== date)
        : [...prev.draftDates, date].sort(compareDateStrings)
      return {
        ...prev,
        draftDates: nextDates,
        error: null,
      }
    })
  }

  function handleCancelSelection() {
    setPeriodSelection(null)
  }

  function handleSaveSelection() {
    if (!periodSelection) return

    const sortedDates = [...periodSelection.draftDates].sort(compareDateStrings)
    if (sortedDates.length === 0) {
      setPeriodSelection((prev) =>
        prev
          ? { ...prev, error: 'Kam se kam ek date calendar par select karo.' }
          : null,
      )
      return
    }

    const firstDate = sortedDates[0]
    const lastDate = sortedDates[sortedDates.length - 1]

    if (
      !isValidDateString(firstDate) ||
      !isValidDateString(lastDate) ||
      compareDateStrings(lastDate, todayDate) > 0
    ) {
      setPeriodSelection((prev) =>
        prev
          ? {
              ...prev,
              error: `Future dates select nahi kar sakte (${todayDate} ya pehle choose karo).`,
            }
          : null,
      )
      return
    }

    // Require consecutive calendar dates for one period — never silently fill gaps.
    const expectedCount = diffInDays(firstDate, lastDate) + 1
    if (expectedCount !== sortedDates.length) {
      const selectedSet = new Set(sortedDates)
      const missing: DateString[] = []
      let cursor = firstDate
      let guard = 0
      while (compareDateStrings(cursor, lastDate) <= 0 && guard < 366) {
        if (!selectedSet.has(cursor)) missing.push(cursor)
        cursor = addDays(cursor, 1)
        guard += 1
      }
      const gapLabel =
        missing.length === 1
          ? missing[0]
          : `${missing[0]} – ${missing[missing.length - 1]}`
      setPeriodSelection((prev) =>
        prev
          ? {
              ...prev,
              error: `Please select consecutive dates for one period (missing: ${gapLabel}).`,
            }
          : null,
      )
      return
    }

    const editingRecord = periodSelection.editingRecord
    const isEditing = periodSelection.mode === 'edit' && editingRecord !== null
    const candidate: PeriodLogEntry = {
      startDate: firstDate,
      ...(sortedDates.length > 1 ? { endDate: lastDate } : {}),
      ...(editingRecord?.legacyOverallFlow
        ? { legacyOverallFlow: editingRecord.legacyOverallFlow }
        : {}),
    }

    const otherRecords = isEditing
      ? periodRecords.filter(
          (record) => record.startDate !== editingRecord.startDate,
        )
      : periodRecords

    if (otherRecords.some((record) => record.startDate === firstDate)) {
      setPeriodSelection((prev) =>
        prev
          ? {
              ...prev,
              error: `${firstDate} par ek period pehle se logged hai.`,
            }
          : null,
      )
      return
    }

    const overlapping = otherRecords.find((record) =>
      episodesOverlap(candidate, record),
    )
    if (overlapping) {
      const range = overlapping.endDate
        ? `${overlapping.startDate} to ${overlapping.endDate}`
        : overlapping.startDate
      setPeriodSelection((prev) =>
        prev
          ? {
              ...prev,
              error: `Selected dates existing period (${range}) ke saath overlap kar rahi hain.`,
            }
          : null,
      )
      return
    }

    const nextPeriodRecords = isEditing
      ? periodRecords.map((record) =>
          record.startDate === editingRecord.startDate ? candidate : record,
        )
      : [...periodRecords, candidate]

    // Daily flow, mood, and symptom logs (logsByDate) are preserved untouched.
    setPeriodRecords(nextPeriodRecords)
    const persisted = persistSnapshot(
      nextPeriodRecords,
      logsByDate,
      cyclePreferences,
    )

    setSelectedDate(firstDate)
    setPeriodSelection(null)

    if (persisted) {
      const rangeLabel = candidate.endDate
        ? `${candidate.startDate} – ${candidate.endDate}`
        : candidate.startDate
      setSavedNotice({
        action: isEditing ? 'updated' : 'added',
        label: rangeLabel,
      })
    } else {
      setSavedNotice(null)
    }
  }

  function handleGoToToday() {
    setVisibleMonth(getCalendarMonthFromDate(todayDate))
    setSelectedDate(todayDate)
  }

  function handleSelectDate(date: DateString) {
    setSelectedDate(date)
  }

  function handleMergeCloseGroup(group: CloseStartGroup): boolean {
    const startDateSet = new Set(group.startDates)
    const groupRecords = periodRecords
      .filter((record) => startDateSet.has(record.startDate))
      .sort((a, b) => compareDateStrings(a.startDate, b.startDate))

    const earliest = groupRecords[0]
    if (!earliest) return false

    const mergedEpisode: PeriodLogEntry = {
      startDate: group.suggestedStartDate,
      endDate: group.suggestedEndDate,
      ...(earliest.legacyOverallFlow
        ? { legacyOverallFlow: earliest.legacyOverallFlow }
        : {}),
    }

    const nextPeriodRecords = [
      ...periodRecords.filter((record) => !startDateSet.has(record.startDate)),
      mergedEpisode,
    ].sort((a, b) => compareDateStrings(a.startDate, b.startDate))

    setPeriodRecords(nextPeriodRecords)
    const persisted = persistSnapshot(
      nextPeriodRecords,
      logsByDate,
      cyclePreferences,
    )

    if (persisted) {
      setSavedNotice({
        action: 'merged',
        label: `${mergedEpisode.startDate} – ${mergedEpisode.endDate}`,
      })
    } else {
      setSavedNotice(null)
    }

    return persisted
  }

  function handleDeletePeriod(startDate: DateString): boolean {
    const nextPeriodRecords = periodRecords.filter(
      (record) => record.startDate !== startDate,
    )

    setPeriodRecords(nextPeriodRecords)
    const persisted = persistSnapshot(
      nextPeriodRecords,
      logsByDate,
      cyclePreferences,
    )

    if (persisted) {
      setSavedNotice({
        action: 'deleted',
        label: startDate,
      })
    } else {
      setSavedNotice(null)
    }

    return persisted
  }

  function handleSaveCycleSetup(payload: {
    preferences: CyclePreferences
    lastPeriodStartDate: DateString | null
  }) {
    let nextPeriodRecords = periodRecords

    if (
      payload.lastPeriodStartDate &&
      !periodRecords.some(
        (record) => record.startDate === payload.lastPeriodStartDate,
      )
    ) {
      nextPeriodRecords = [
        ...periodRecords,
        {
          startDate: payload.lastPeriodStartDate,
        },
      ]
    }

    setCyclePreferences(payload.preferences)
    setPeriodRecords(nextPeriodRecords)
    setIsCycleSetupOpen(false)

    const persisted = persistSnapshot(
      nextPeriodRecords,
      logsByDate,
      payload.preferences,
    )

    if (persisted) {
      setSavedNotice({
        action: 'setup',
        label: payload.lastPeriodStartDate
          ? `Preferences updated · added period ${payload.lastPeriodStartDate}`
          : 'Cycle setup preferences saved',
      })
    } else {
      setSavedNotice(null)
    }
  }

  function handleSaveProfilePreferences(
    nextPreferences: CyclePreferences,
  ): boolean {
    setCyclePreferences(nextPreferences)
    return persistSnapshot(periodRecords, logsByDate, nextPreferences)
  }

  function handleHideOvulationEstimates() {
    const nextPreferences: CyclePreferences = {
      ...cyclePreferences,
      showOvulationEstimates: false,
    }
    setCyclePreferences(nextPreferences)
    persistSnapshot(periodRecords, logsByDate, nextPreferences)
  }

  function handleSkipCycleSetup() {
    const skippedPreferences: CyclePreferences = {
      ...cyclePreferences,
      onboardingCompleted: false,
      profilePromptDismissed: true,
    }
    setCyclePreferences(skippedPreferences)
    setIsCycleSetupOpen(false)
    persistSnapshot(periodRecords, logsByDate, skippedPreferences)
  }

  function handleUpdateDailyLog(
    date: DateString,
    updater: (prev: DailyLogEntry) => DailyLogEntry,
  ): boolean {
    const existing = logsByDate[date] ?? EMPTY_DAILY_LOG
    const nextEntry = updater(existing)
    const isEmpty =
      nextEntry.flow === null &&
      nextEntry.mood === null &&
      nextEntry.symptoms.length === 0

    const nextLogsByDate = { ...logsByDate }
    if (isEmpty) {
      delete nextLogsByDate[date]
    } else {
      nextLogsByDate[date] = nextEntry
    }

    setLogsByDate(nextLogsByDate)
    return persistSnapshot(periodRecords, nextLogsByDate, cyclePreferences)
  }

  function handleConfirmDailyLogSave(date: DateString): boolean {
    const current = logsByDate[date] ?? EMPTY_DAILY_LOG
    const isEmpty =
      current.flow === null &&
      current.mood === null &&
      current.symptoms.length === 0

    const nextLogsByDate = isEmpty
      ? { ...logsByDate }
      : { ...logsByDate, [date]: current }

    return persistSnapshot(periodRecords, nextLogsByDate, cyclePreferences)
  }

  function handleImportData(
    nextData: StoredTrackerData,
  ): { ok: true } | { ok: false; message: string } {
    // Write to storage FIRST so existing in-memory & stored data stay intact if write fails.
    const result = saveTrackerData(nextData)
    if (!result.ok) {
      setStorageError(result.error)
      return {
        ok: false,
        message:
          'Could not save imported backup to browser storage (storage may be blocked or full). Your existing data was left untouched.',
      }
    }

    setPeriodRecords(nextData.periodRecords)
    setLogsByDate(nextData.logsByDate)
    setCyclePreferences(nextData.cyclePreferences)
    setSavedNotice(null)
    setStorageWarning(null)
    setStorageError(null)
    setLoggerResetKey((count) => count + 1)
    setProfileResetKey((count) => count + 1)

    return { ok: true }
  }

  function handleClearAllData():
    | { ok: true }
    | { ok: false; message: string } {
    const result = clearTrackerData()

    if (!result.ok) {
      setStorageError(result.error)
      return {
        ok: false,
        message:
          'Could not erase data from browser storage (storage may be blocked). Your current session data was left intact.',
      }
    }

    setPeriodRecords([])
    setLogsByDate({})
    setCyclePreferences(createDefaultCyclePreferences(false))
    setSavedNotice(null)
    setStorageWarning(null)
    setStorageError(null)
    setLoggerResetKey((count) => count + 1)
    setProfileResetKey((count) => count + 1)

    return { ok: true }
  }

  function getNoticeHeading(action: SavedPeriodNotice['action']): string {
    switch (action) {
      case 'added':
        return 'Saved in your browser:'
      case 'updated':
        return 'Period updated:'
      case 'extended':
        return 'Period updated:'
      case 'merged':
        return 'Combined into one period:'
      case 'deleted':
        return 'Period deleted:'
      case 'setup':
        return 'Preferences saved:'
    }
  }

  const isAnyOverlayOpen = isMobileMenuOpen || isCycleSetupOpen

  return (
    <div className="min-h-svh bg-canvas text-ink">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:rounded-full focus:bg-burgundy-700 focus:px-4 focus:py-2 focus:text-sm focus:font-semibold focus:text-surface focus:shadow-modal"
      >
        Skip to main content
      </a>

      <Sidebar
        activeNav={activeNav}
        onSelectNav={handleSelectNav}
        isMobileOpen={isMobileMenuOpen}
        onToggleMobile={() => setIsMobileMenuOpen((open) => !open)}
        onCloseMobile={() => setIsMobileMenuOpen(false)}
        inertWhenModalOpen={isCycleSetupOpen}
      />

      <main
        id="main-content"
        tabIndex={-1}
        inert={isAnyOverlayOpen}
        className="lg:pl-64"
      >
        <div className="mx-auto max-w-6xl space-y-6 px-3 py-5 sm:px-6 sm:py-6 lg:px-8 lg:py-8">
          {activeNav === 'dashboard' ? (
            <DashboardHeader
              displayName={cyclePreferences.displayName}
              dateLabel={todayLabel}
            />
          ) : (
            <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
              <div className="space-y-1">
                <p className="text-xs font-medium tracking-wide text-ink-muted uppercase">
                  {todayLabel}
                </p>
                <h1 className="font-serif text-[28px] leading-tight font-medium tracking-tight text-burgundy-700 sm:text-[32px]">
                  {activeNavLabel}
                </h1>
              </div>

              {activeNav === 'history' && (
                <button
                  type="button"
                  onClick={handleStartLogPeriod}
                  className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-full bg-burgundy-700 px-6 py-2.5 text-sm font-semibold text-surface shadow-soft transition hover:bg-burgundy-800 active:scale-[0.99] sm:w-auto sm:shrink-0"
                >
                  <PlusIcon className="h-4 w-4" />
                  <span>Log Period</span>
                </button>
              )}
            </div>
          )}

          {/* Restoration/migration warning */}
          {storageWarning && (
            <div
              role="alert"
              className="flex flex-wrap items-start justify-between gap-3 rounded-2xl border border-sage-300 bg-sage-50 px-4 py-3.5 text-sm text-sage-800"
            >
              <div className="flex items-start gap-2.5">
                <InfoIcon className="mt-0.5 h-4 w-4 shrink-0 text-sage-700" />
                <span>{storageWarning.message}</span>
              </div>
              <button
                type="button"
                onClick={() => setStorageWarning(null)}
                aria-label="Dismiss storage warning"
                className="inline-flex min-h-[36px] shrink-0 items-center rounded-xl px-2 text-xs font-semibold text-sage-800 underline-offset-4 hover:underline"
              >
                Dismiss
              </button>
            </div>
          )}

          {/* Persistence failure warning */}
          {storageError && (
            <div
              role="alert"
              className="flex flex-wrap items-start justify-between gap-3 rounded-2xl border border-blush-300 bg-blush-100/70 px-4 py-3.5 text-sm text-blush-700"
            >
              <div className="flex items-start gap-2.5">
                <InfoIcon className="mt-0.5 h-4 w-4 shrink-0 text-blush-700" />
                <span>{storageError.message}</span>
              </div>
              <button
                type="button"
                onClick={() => setStorageError(null)}
                aria-label="Dismiss storage error"
                className="inline-flex min-h-[36px] shrink-0 items-center rounded-xl px-2 text-xs font-semibold text-blush-700 underline-offset-4 hover:underline"
              >
                Dismiss
              </button>
            </div>
          )}

          {/* Shows feedback only when changes persisted to localStorage */}
          {savedNotice && (
            <div
              role="status"
              aria-live="polite"
              className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-blush-200 bg-blush-50 px-4 py-3.5 text-sm text-blush-700"
            >
              <div className="flex items-center gap-2.5">
                <CheckIcon className="h-4 w-4 shrink-0 text-blush-700" />
                <span>
                  {getNoticeHeading(savedNotice.action)}{' '}
                  <strong className="font-semibold">{savedNotice.label}</strong>
                </span>
              </div>
              <button
                type="button"
                onClick={() => setSavedNotice(null)}
                aria-label="Dismiss saved notice"
                className="inline-flex min-h-[36px] shrink-0 items-center rounded-xl px-2 text-xs font-semibold text-blush-700 underline-offset-4 hover:underline"
              >
                Dismiss
              </button>
            </div>
          )}

          {activeNav === 'dashboard' ? (
            <div className="space-y-6">
              {shouldShowProfileInvite && (
                <div className="flex flex-col gap-3 rounded-[24px] border border-sage-200 bg-gradient-to-r from-dusty-50 via-surface to-sage-50 p-4 sm:flex-row sm:items-center sm:justify-between sm:p-5">
                  <div className="flex items-center gap-3">
                    <WhiteBlossom className="h-8 w-8 shrink-0" />
                    <div>
                      <p className="text-sm font-semibold text-burgundy-700">
                        Pehla period logged ♡ Want to complete your profile?
                      </p>
                      <p className="mt-0.5 text-xs leading-relaxed text-ink-secondary">
                        Optional hai — nickname, height, weight, aur usual cycle
                        setup kabhi bhi My Profile se update kar sakti ho.
                      </p>
                    </div>
                  </div>
                  <div className="flex shrink-0 flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={handleSkipCycleSetup}
                      className="min-h-[40px] rounded-full border border-border-strong bg-surface px-4 py-2 text-xs font-medium text-ink-secondary transition hover:bg-surface-muted hover:text-ink"
                    >
                      Abhi skip karo
                    </button>
                    <button
                      type="button"
                      onClick={() => setIsCycleSetupOpen(true)}
                      className="min-h-[40px] rounded-full bg-sage-700 px-4 py-2 text-xs font-semibold text-surface transition hover:bg-sage-800"
                    >
                      Set up My Profile
                    </button>
                  </div>
                </div>
              )}

              <CycleOverviewCard
                summary={cycleSummary}
                showOvulationEstimates={cyclePreferences.showOvulationEstimates}
                onHideOvulationEstimates={handleHideOvulationEstimates}
              />

              <CalendarView
                visibleMonth={visibleMonth}
                todayDate={todayDate}
                selectedDate={selectedDate}
                periodRecords={periodRecords}
                periodDates={periodDates}
                periodDayRoles={periodDayRoles}
                logsByDate={logsByDate}
                currentDailyLog={currentDailyLog}
                estimatedWindow={estimatedWindow}
                estimatedFertileWindow={estimatedFertileWindow}
                loggerResetKey={loggerResetKey}
                onSelectDate={handleSelectDate}
                onPrevMonth={() =>
                  setVisibleMonth((month) => shiftMonth(month, -1))
                }
                onNextMonth={() =>
                  setVisibleMonth((month) => shiftMonth(month, 1))
                }
                onGoToToday={handleGoToToday}
                onUpdateDailyLog={handleUpdateDailyLog}
                onConfirmDailyLogSave={handleConfirmDailyLogSave}
                onStartLogPeriod={handleStartLogPeriod}
                onEditPeriod={handleStartEditPeriod}
                onDeletePeriod={handleDeletePeriod}
                selectionMode={
                  periodSelection
                    ? {
                        mode: periodSelection.mode,
                        draftDates: periodSelection.draftDates,
                        blockedDates: blockedSelectionDates,
                        error: periodSelection.error,
                        onToggleDate: handleToggleSelectionDate,
                        onCancel: handleCancelSelection,
                        onSave: handleSaveSelection,
                      }
                    : null
                }
              />
            </div>
          ) : activeNav === 'history' ? (
            <CycleHistoryView
              records={periodRecords}
              logsByDate={logsByDate}
              cycleSummary={cycleSummary}
              onOpenLogPeriod={handleStartLogPeriod}
              onEditRecord={handleStartEditPeriod}
              onDeleteRecord={handleDeletePeriod}
              onMergeCloseGroup={handleMergeCloseGroup}
            />
          ) : activeNav === 'insights' ? (
            <InsightsView
              periodRecords={periodRecords}
              cycleSummary={cycleSummary}
              logsByDate={logsByDate}
              showOvulationEstimates={cyclePreferences.showOvulationEstimates}
              onOpenLogPeriod={handleStartLogPeriod}
              onOpenCalendar={() => handleSelectNav('dashboard')}
              onOpenProfile={() => handleSelectNav('profile')}
            />
          ) : activeNav === 'profile' ? (
            <MyProfileCard
              key={profileResetKey}
              preferences={cyclePreferences}
              onSavePreferences={handleSaveProfilePreferences}
            />
          ) : activeNav === 'settings' ? (
            <div className="space-y-6">
              <DataBackupCard
                todayDate={todayDate}
                currentData={{
                  schemaVersion: TRACKER_STORAGE_SCHEMA_VERSION,
                  periodRecords,
                  logsByDate,
                  cyclePreferences,
                }}
                onImportData={handleImportData}
              />
              <PrivacySettingsCard
                periodCount={periodRecords.length}
                symptomLogCount={Object.keys(logsByDate).length}
                onClearAllData={handleClearAllData}
              />
            </div>
          ) : (
            <Card className="relative overflow-hidden bg-gradient-to-br from-surface via-lavender-50/40 to-blush-50/40 p-8 text-center sm:p-12">
              <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-lavender-100 text-plum-700">
                <CrescentIcon className="h-6 w-6" />
              </div>
              <div className="mt-4">
                <Badge variant="lavender">Jaldi aa raha hai ♡</Badge>
              </div>
              <h2 className="mt-3 font-serif text-2xl font-medium text-ink">
                {activeNavLabel} space
              </h2>
              <p className="mx-auto mt-2 max-w-md text-sm leading-relaxed text-ink-secondary">
                Ye section abhi ban raha hai — no rush! Tab tak Dashboard aur
                Cycle History mein apne logged periods aur check-ins explore
                karo.
              </p>
              <button
                type="button"
                onClick={() => setActiveNav('dashboard')}
                className="mt-6 min-h-[44px] rounded-full bg-burgundy-700 px-6 py-2.5 text-sm font-semibold text-surface shadow-soft transition hover:bg-burgundy-800"
              >
                Back to Dashboard
              </button>
            </Card>
          )}
        </div>
      </main>

      {/* Optional first-time Cycle Setup modal (also re-openable from Settings) */}
      {isCycleSetupOpen && (
        <CycleSetupModal
          todayDate={todayDate}
          initialPreferences={cyclePreferences}
          hasExistingRecords={periodRecords.length > 0}
          onSkip={handleSkipCycleSetup}
          onClose={() => setIsCycleSetupOpen(false)}
          onSave={handleSaveCycleSetup}
        />
      )}
    </div>
  )
}

export default App
