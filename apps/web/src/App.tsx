import {
  calculateCycleSummary,
  compareDateStrings,
  getTodayDateString,
  isValidDateString,
  parseDateToUtcMs,
} from '@period-tracker/shared'
import { useMemo, useState } from 'react'
import { CycleOverviewCard } from './components/dashboard/CycleOverviewCard'
import { LogPeriodModal } from './components/dashboard/LogPeriodModal'
import { PeriodCalendar } from './components/dashboard/PeriodCalendar'
import { SymptomLogger } from './components/dashboard/SymptomLogger'
import { DashboardHeader } from './components/layout/DashboardHeader'
import { Sidebar } from './components/layout/Sidebar'
import { PrivacySettingsCard } from './components/settings/PrivacySettingsCard'
import { Badge } from './components/ui/Badge'
import { Card } from './components/ui/Card'
import { CheckIcon, InfoIcon } from './components/ui/Icons'
import { NAV_ITEMS, SAMPLE_PROFILE_NAME } from './data/mockData'
import {
  clearTrackerData,
  loadTrackerData,
  saveTrackerData,
} from './lib/storage'
import {
  TRACKER_STORAGE_SCHEMA_VERSION,
  type CalendarMonth,
  type DailyLogEntry,
  type DateString,
  type EstimatedWindow,
  type NavId,
  type PeriodLogEntry,
  type StorageError,
  type StorageWarning,
} from './types/tracker'

const FULL_DATE_FORMATTER = new Intl.DateTimeFormat('en-US', {
  weekday: 'long',
  month: 'long',
  day: 'numeric',
  year: 'numeric',
  timeZone: 'UTC',
})

const EMPTY_DAILY_LOG: DailyLogEntry = {
  flow: 'none',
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

type SavedPeriodNotice = {
  entry: PeriodLogEntry
  updatedExisting: boolean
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
  const [isLogPeriodOpen, setIsLogPeriodOpen] = useState(false)

  // Persisted locally via src/lib/storage.ts (single source of truth).
  const [periodRecords, setPeriodRecords] = useState<PeriodLogEntry[]>(
    initialLoad.data.periodRecords,
  )
  const [logsByDate, setLogsByDate] = useState<
    Record<DateString, DailyLogEntry>
  >(initialLoad.data.logsByDate)
  const [loggerResetKey, setLoggerResetKey] = useState(0)

  const [storageWarning, setStorageWarning] = useState<StorageWarning | null>(
    initialLoad.warning,
  )
  const [storageError, setStorageError] = useState<StorageError | null>(null)
  const [savedNotice, setSavedNotice] = useState<SavedPeriodNotice | null>(null)

  const cycleSummary = useMemo(
    () => calculateCycleSummary(periodRecords, todayDate),
    [periodRecords, todayDate],
  )

  const periodStartDates = useMemo(
    () => new Set(cycleSummary.validPeriods.map((period) => period.startDate)),
    [cycleSummary.validPeriods],
  )

  const estimatedWindow: EstimatedWindow | null = useMemo(() => {
    const { windowStartDate, windowEndDate, usedFallbackDefault } =
      cycleSummary.nextPeriodEstimate
    if (!windowStartDate || !windowEndDate) return null

    return {
      startDate: windowStartDate,
      endDate: windowEndDate,
      isFallbackDefault: usedFallbackDefault,
    }
  }, [cycleSummary.nextPeriodEstimate])

  const todayLabel = FULL_DATE_FORMATTER.format(
    new Date(parseDateToUtcMs(todayDate)),
  )

  const activeNavLabel =
    NAV_ITEMS.find((item) => item.id === activeNav)?.label ?? 'Dashboard'

  const currentDailyLog = logsByDate[selectedDate] ?? EMPTY_DAILY_LOG

  function persistSnapshot(
    nextPeriodRecords: PeriodLogEntry[],
    nextLogsByDate: Record<DateString, DailyLogEntry>,
  ): boolean {
    const result = saveTrackerData({
      schemaVersion: TRACKER_STORAGE_SCHEMA_VERSION,
      periodRecords: nextPeriodRecords,
      logsByDate: nextLogsByDate,
    })

    if (result.ok) {
      setStorageError(null)
      return true
    }

    setStorageError(result.error)
    return false
  }

  function handleSavePeriod(entry: PeriodLogEntry): boolean {
    // Defensive guard matching modal validation: reject invalid or future dates.
    if (
      !isValidDateString(entry.startDate) ||
      compareDateStrings(entry.startDate, todayDate) > 0
    ) {
      return false
    }

    const existingIndex = periodRecords.findIndex(
      (record) => record.startDate === entry.startDate,
    )
    const updatedExisting = existingIndex !== -1

    const nextPeriodRecords = updatedExisting
      ? periodRecords.map((record, index) =>
          index === existingIndex ? entry : record,
        )
      : [...periodRecords, entry]

    // Keep current in-memory session functional even if storage fails.
    setPeriodRecords(nextPeriodRecords)
    const persisted = persistSnapshot(nextPeriodRecords, logsByDate)

    // Never show a successful-save banner when persistence failed.
    if (persisted) {
      setSavedNotice({ entry, updatedExisting })
    } else {
      setSavedNotice(null)
    }

    return persisted
  }

  function handleUpdateDailyLog(
    date: DateString,
    updater: (prev: DailyLogEntry) => DailyLogEntry,
  ): boolean {
    const existing = logsByDate[date] ?? EMPTY_DAILY_LOG
    const nextEntry = updater(existing)
    const isEmpty =
      nextEntry.flow === 'none' &&
      nextEntry.mood === null &&
      nextEntry.symptoms.length === 0

    const nextLogsByDate = { ...logsByDate }
    if (isEmpty) {
      delete nextLogsByDate[date]
    } else {
      nextLogsByDate[date] = nextEntry
    }

    setLogsByDate(nextLogsByDate)
    return persistSnapshot(periodRecords, nextLogsByDate)
  }

  function handleConfirmDailyLogSave(date: DateString): boolean {
    const current = logsByDate[date] ?? EMPTY_DAILY_LOG
    const isEmpty =
      current.flow === 'none' &&
      current.mood === null &&
      current.symptoms.length === 0

    const nextLogsByDate = isEmpty
      ? { ...logsByDate }
      : { ...logsByDate, [date]: current }

    return persistSnapshot(periodRecords, nextLogsByDate)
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
    setSavedNotice(null)
    setStorageWarning(null)
    setStorageError(null)
    setLoggerResetKey((count) => count + 1)

    return { ok: true }
  }

  return (
    <div className="min-h-svh bg-canvas text-ink">
      <Sidebar
        activeNav={activeNav}
        onSelectNav={setActiveNav}
        isMobileOpen={isMobileMenuOpen}
        onToggleMobile={() => setIsMobileMenuOpen((open) => !open)}
        onCloseMobile={() => setIsMobileMenuOpen(false)}
      />

      <main className="lg:pl-64">
        <div className="mx-auto max-w-6xl space-y-6 px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
          <DashboardHeader
            userName={SAMPLE_PROFILE_NAME}
            dateLabel={todayLabel}
            onOpenLogPeriod={() => setIsLogPeriodOpen(true)}
          />

          {/* Restoration warning for corrupted, unsupported, or skipped stored records */}
          {storageWarning && (
            <div
              role="alert"
              className="flex flex-wrap items-start justify-between gap-3 rounded-2xl border border-lavender-300 bg-lavender-50 px-4 py-3 text-sm text-lavender-700"
            >
              <div className="flex items-start gap-2.5">
                <InfoIcon className="mt-0.5 h-4 w-4 shrink-0 text-lavender-600" />
                <span>{storageWarning.message}</span>
              </div>
              <button
                type="button"
                onClick={() => setStorageWarning(null)}
                className="text-xs font-medium text-lavender-700 underline-offset-2 hover:underline"
              >
                Dismiss
              </button>
            </div>
          )}

          {/* Persistence failure warning (blocked storage or quota exceeded) */}
          {storageError && (
            <div
              role="alert"
              className="flex flex-wrap items-start justify-between gap-3 rounded-2xl border border-blush-300 bg-blush-100/70 px-4 py-3 text-sm text-blush-700"
            >
              <div className="flex items-start gap-2.5">
                <InfoIcon className="mt-0.5 h-4 w-4 shrink-0 text-blush-700" />
                <span>{storageError.message}</span>
              </div>
              <button
                type="button"
                onClick={() => setStorageError(null)}
                className="text-xs font-medium text-blush-700 underline-offset-2 hover:underline"
              >
                Dismiss
              </button>
            </div>
          )}

          {/* Shows feedback only when saving in the Log Period modal persisted to localStorage */}
          {savedNotice && (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-blush-200/80 bg-blush-50 px-4 py-3 text-sm text-blush-700">
              <div className="flex items-center gap-2.5">
                <CheckIcon className="h-4 w-4 shrink-0 text-blush-600" />
                <span>
                  {savedNotice.updatedExisting
                    ? 'Updated period record in this browser:'
                    : 'Saved period record in this browser:'}{' '}
                  <strong className="font-semibold">
                    {savedNotice.entry.startDate}
                  </strong>{' '}
                  · {savedNotice.entry.flow} flow
                </span>
              </div>
              <button
                type="button"
                onClick={() => setSavedNotice(null)}
                className="text-xs font-medium text-blush-600 underline-offset-2 hover:underline"
              >
                Dismiss
              </button>
            </div>
          )}

          {activeNav === 'dashboard' ? (
            <div className="space-y-6">
              <CycleOverviewCard summary={cycleSummary} />
              <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
                <div className="xl:col-span-7">
                  <PeriodCalendar
                    visibleMonth={visibleMonth}
                    todayDate={todayDate}
                    selectedDate={selectedDate}
                    periodStartDates={periodStartDates}
                    estimatedWindow={estimatedWindow}
                    onSelectDate={setSelectedDate}
                    onPrevMonth={() =>
                      setVisibleMonth((month) => shiftMonth(month, -1))
                    }
                    onNextMonth={() =>
                      setVisibleMonth((month) => shiftMonth(month, 1))
                    }
                  />
                </div>

                <div className="xl:col-span-5">
                  <SymptomLogger
                    key={loggerResetKey}
                    selectedDate={selectedDate}
                    currentLog={currentDailyLog}
                    onUpdateLog={handleUpdateDailyLog}
                    onConfirmSave={handleConfirmDailyLogSave}
                  />
                </div>
              </div>
            </div>
          ) : activeNav === 'settings' ? (
            <PrivacySettingsCard
              periodCount={periodRecords.length}
              symptomLogCount={Object.keys(logsByDate).length}
              onClearAllData={handleClearAllData}
            />
          ) : (
            <Card className="p-8 text-center sm:p-12">
              <Badge variant="lavender">Coming Soon</Badge>
              <h2 className="mt-4 text-xl font-semibold text-ink">
                {activeNavLabel} View
              </h2>
              <p className="mx-auto mt-2 max-w-md text-sm leading-relaxed text-ink-secondary">
                This section is part of a future milestone. Switch back to
                Dashboard to explore the cycle overview, calendar, and daily
                symptom check-in.
              </p>
              <button
                type="button"
                onClick={() => setActiveNav('dashboard')}
                className="mt-6 rounded-2xl border border-blush-200 bg-blush-50 px-5 py-2.5 text-sm font-medium text-blush-700 transition hover:bg-blush-100"
              >
                Back to Dashboard
              </button>
            </Card>
          )}
        </div>
      </main>

      {/* Conditionally mounted so each open starts with fresh modal state */}
      {isLogPeriodOpen && (
        <LogPeriodModal
          defaultDate={selectedDate}
          todayDate={todayDate}
          onClose={() => setIsLogPeriodOpen(false)}
          onSave={handleSavePeriod}
        />
      )}
    </div>
  )
}

export default App
