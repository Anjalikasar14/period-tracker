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
import { Badge } from './components/ui/Badge'
import { Card } from './components/ui/Card'
import { CheckIcon } from './components/ui/Icons'
import { NAV_ITEMS, SAMPLE_PROFILE_NAME } from './data/mockData'
import type {
  CalendarMonth,
  DateString,
  EstimatedWindow,
  NavId,
  PeriodLogEntry,
} from './types/tracker'

const FULL_DATE_FORMATTER = new Intl.DateTimeFormat('en-US', {
  weekday: 'long',
  month: 'long',
  day: 'numeric',
  year: 'numeric',
  timeZone: 'UTC',
})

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
  const [activeNav, setActiveNav] = useState<NavId>('dashboard')
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false)
  const [visibleMonth, setVisibleMonth] = useState<CalendarMonth>(() =>
    getCalendarMonthFromDate(todayDate),
  )
  const [selectedDate, setSelectedDate] = useState<DateString>(todayDate)
  const [isLogPeriodOpen, setIsLogPeriodOpen] = useState(false)

  // Single source of truth for period records in this session (in-memory only).
  const [periodRecords, setPeriodRecords] = useState<PeriodLogEntry[]>([])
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

  function handleSavePeriod(entry: PeriodLogEntry) {
    // Defensive guard matching modal validation: reject invalid or future dates.
    if (
      !isValidDateString(entry.startDate) ||
      compareDateStrings(entry.startDate, todayDate) > 0
    ) {
      return
    }

    const updatedExisting = periodRecords.some(
      (record) => record.startDate === entry.startDate,
    )

    setPeriodRecords((prevRecords) => {
      const existingIndex = prevRecords.findIndex(
        (record) => record.startDate === entry.startDate,
      )

      if (existingIndex === -1) {
        return [...prevRecords, entry]
      }

      return prevRecords.map((record, index) =>
        index === existingIndex ? entry : record,
      )
    })

    setSavedNotice({ entry, updatedExisting })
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

          {/* Shows feedback after saving in the Log Period modal */}
          {savedNotice && (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-blush-200/80 bg-blush-50 px-4 py-3 text-sm text-blush-700">
              <div className="flex items-center gap-2.5">
                <CheckIcon className="h-4 w-4 shrink-0 text-blush-600" />
                <span>
                  {savedNotice.updatedExisting
                    ? 'Updated existing period record:'
                    : 'Period record added (in memory):'}{' '}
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
                  <SymptomLogger selectedDate={selectedDate} />
                </div>
              </div>
            </div>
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
