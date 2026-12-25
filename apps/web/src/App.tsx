import {
  addDays,
  calculateCycleSummary,
  compareDateStrings,
  getTodayDateString,
  isValidDateString,
  parseDateToUtcMs,
} from '@period-tracker/shared'
import { useMemo, useState } from 'react'
import { CalendarView } from './components/calendar/CalendarView'
import { FloatingAICompanion } from './components/companion/FloatingAICompanion'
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
  computePeriodSelectionDiff,
  expandPeriodsToSortedDates,
  formatPeriodRange,
  type PeriodSelectionDiff,
} from './lib/periodSelection'
import {
  clearTrackerData,
  createDefaultCyclePreferences,
  loadTrackerData,
  readRawStoredTrackerData,
  saveTrackerData,
} from './lib/storage'
import {
  TRACKER_STORAGE_SCHEMA_VERSION,
  type CalendarMonth,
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
  draftDates: DateString[]
  pendingDiff: PeriodSelectionDiff | null
  error: string | null
}

function App() {
  const [todayDate] = useState<DateString>(() => getTodayDateString())
  const [initialLoad] = useState(() => loadTrackerData(todayDate))

  const [activeNav, setActiveNav] = useState<NavId>('dashboard')
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false)
  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState(false)
  const [isCompanionOpen, setIsCompanionOpen] = useState(false)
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
  const [storageBlockedReason, setStorageBlockedReason] = useState<
    'corrupted' | 'unsupported-version' | null
  >(initialLoad.storageBlockedReason)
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
      draftDates: expandPeriodsToSortedDates(periodRecords),
      pendingDiff: null,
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

    setPeriodSelection((prev) => {
      if (!prev) return null
      const exists = prev.draftDates.includes(date)
      const nextDates = exists
        ? prev.draftDates.filter((d) => d !== date)
        : [...prev.draftDates, date].sort(compareDateStrings)
      return {
        ...prev,
        draftDates: nextDates,
        pendingDiff: null,
        error: null,
      }
    })
  }

  function handleCancelSelection() {
    setPeriodSelection(null)
  }

  function handleDismissSelectionConfirm() {
    setPeriodSelection((prev) =>
      prev ? { ...prev, pendingDiff: null } : null,
    )
  }

  function applySelectionDiff(diff: PeriodSelectionDiff) {
    // Reject any impossible future dates defensively before saving.
    if (
      diff.proposedRecords.some(
        (record) =>
          !isValidDateString(record.startDate) ||
          compareDateStrings(record.startDate, todayDate) > 0 ||
          (record.endDate !== undefined &&
            (!isValidDateString(record.endDate) ||
              compareDateStrings(record.endDate, record.startDate) < 0 ||
              compareDateStrings(record.endDate, todayDate) > 0)),
      )
    ) {
      setPeriodSelection((prev) =>
        prev
          ? {
              ...prev,
              pendingDiff: null,
              error: `Future or invalid dates save nahi kar sakte (${todayDate} ya pehle choose karo).`,
            }
          : null,
      )
      return
    }

    // Daily flow, mood, and symptom logs (logsByDate) are NEVER touched or deleted.
    setPeriodRecords(diff.proposedRecords)
    const persisted = persistSnapshot(
      diff.proposedRecords,
      logsByDate,
      cyclePreferences,
    )
    setPeriodSelection(null)

    if (!persisted) {
      setSavedNotice(null)
      return
    }

    const parts: string[] = []
    if (diff.added.length === 1 && diff.modified.length === 0 && diff.removed.length === 0) {
      parts.push(formatPeriodRange(diff.added[0]))
    } else {
      if (diff.added.length > 0) parts.push(`${diff.added.length} added`)
      if (diff.modified.length > 0) parts.push(`${diff.modified.length} updated`)
      if (diff.removed.length > 0) parts.push(`${diff.removed.length} removed`)
    }

    const action: SavedPeriodNotice['action'] =
      diff.removed.length > 0 && diff.added.length === 0 && diff.modified.length === 0
        ? 'deleted'
        : diff.modified.length > 0 || diff.removed.length > 0
          ? 'updated'
          : 'added'

    setSavedNotice({
      action,
      label: parts.join(' · '),
    })
  }

  function handleRequestSaveSelection() {
    if (!periodSelection) return

    const diff = computePeriodSelectionDiff(
      periodRecords,
      periodSelection.draftDates,
    )

    if (!diff.hasChanges) {
      setPeriodSelection(null)
      return
    }

    // Never silently modify or remove existing period records — show summary first.
    if (diff.requiresConfirmation) {
      setPeriodSelection((prev) =>
        prev ? { ...prev, pendingDiff: diff, error: null } : null,
      )
      return
    }

    applySelectionDiff(diff)
  }

  function handleConfirmSaveSelection() {
    if (!periodSelection?.pendingDiff) return
    applySelectionDiff(periodSelection.pendingDiff)
  }

  function handleGoToToday() {
    setVisibleMonth(getCalendarMonthFromDate(todayDate))
    setSelectedDate(todayDate)
  }

  function handleSelectDate(date: DateString) {
    setSelectedDate(date)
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
          result.error.kind === 'protected'
            ? result.error.message
            : 'Could not save imported backup to browser storage (storage may be blocked or full). Your existing data was left untouched.',
      }
    }

    setPeriodRecords(nextData.periodRecords)
    setLogsByDate(nextData.logsByDate)
    setCyclePreferences(nextData.cyclePreferences)
    setSavedNotice(null)
    setStorageWarning(null)
    setStorageBlockedReason(null)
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
    setStorageBlockedReason(null)
    setStorageError(null)
    setLoggerResetKey((count) => count + 1)
    setProfileResetKey((count) => count + 1)

    return { ok: true }
  }

  function handleDownloadRawRecoveryCopy() {
    const raw = readRawStoredTrackerData()
    if (raw === null) return

    const blob = new Blob([raw], { type: 'text/plain' })
    const url = URL.createObjectURL(blob)
    const anchor = document.createElement('a')
    anchor.href = url
    anchor.download = `period-tracker-raw-recovery-${todayDate}.txt`
    document.body.appendChild(anchor)
    anchor.click()
    document.body.removeChild(anchor)
    window.setTimeout(() => URL.revokeObjectURL(url), 1000)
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

  const isAnyOverlayOpen = isMobileMenuOpen || isCycleSetupOpen || isCompanionOpen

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
        isCollapsed={isSidebarCollapsed}
        onToggleCollapse={() => setIsSidebarCollapsed((collapsed) => !collapsed)}
        inertWhenModalOpen={isCycleSetupOpen || isCompanionOpen}
      />

      <main
        id="main-content"
        tabIndex={-1}
        inert={isAnyOverlayOpen}
        className={`transition-[padding] duration-200 ${
          isSidebarCollapsed ? 'lg:pl-[68px]' : 'lg:pl-[220px]'
        }`}
      >
        <div className="mx-auto max-w-6xl space-y-6 px-3 pt-5 pb-24 sm:px-6 sm:pt-6 sm:pb-24 lg:px-8 lg:pt-8 lg:pb-24">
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

          {/* Restoration/migration warning (non-dismissible while writes are protected) */}
          {storageWarning && (
            <div
              role="alert"
              className={`flex flex-wrap items-start justify-between gap-3 rounded-2xl border px-4 py-3.5 text-sm ${
                storageBlockedReason
                  ? 'border-dusty-300 bg-dusty-50 text-burgundy-700'
                  : 'border-sage-300 bg-sage-50 text-sage-800'
              }`}
            >
              <div className="flex items-start gap-2.5">
                <InfoIcon
                  className={`mt-0.5 h-4 w-4 shrink-0 ${
                    storageBlockedReason ? 'text-burgundy-700' : 'text-sage-700'
                  }`}
                />
                <span>{storageWarning.message}</span>
              </div>
              {storageBlockedReason ? (
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={handleDownloadRawRecoveryCopy}
                    className="inline-flex min-h-[36px] shrink-0 items-center rounded-full border border-dusty-300 bg-surface px-3.5 text-xs font-semibold text-burgundy-700 transition hover:bg-dusty-100"
                  >
                    Download raw copy
                  </button>
                  {activeNav !== 'settings' && (
                    <button
                      type="button"
                      onClick={() => handleSelectNav('settings')}
                      className="inline-flex min-h-[36px] shrink-0 items-center rounded-full bg-burgundy-700 px-3.5 text-xs font-semibold text-surface transition hover:bg-burgundy-800"
                    >
                      Open Settings
                    </button>
                  )}
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setStorageWarning(null)}
                  aria-label="Dismiss storage warning"
                  className="inline-flex min-h-[36px] shrink-0 items-center rounded-xl px-2 text-xs font-semibold text-sage-800 underline-offset-4 hover:underline"
                >
                  Dismiss
                </button>
              )}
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
                selectionMode={
                  periodSelection
                    ? {
                        draftDates: periodSelection.draftDates,
                        pendingDiff: periodSelection.pendingDiff,
                        error: periodSelection.error,
                        onToggleDate: handleToggleSelectionDate,
                        onCancel: handleCancelSelection,
                        onRequestSave: handleRequestSaveSelection,
                        onConfirmSave: handleConfirmSaveSelection,
                        onDismissConfirm: handleDismissSelectionConfirm,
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

      {/* Persistent floating AI Companion button & right-side chat panel */}
      {!isCycleSetupOpen && (
        <FloatingAICompanion
          isOpen={isCompanionOpen}
          onOpen={() => setIsCompanionOpen(true)}
          onClose={() => setIsCompanionOpen(false)}
          periodRecords={periodRecords}
          cycleSummary={cycleSummary}
          logsByDate={logsByDate}
          cyclePreferences={cyclePreferences}
        />
      )}
    </div>
  )
}

export default App
