import { useState } from 'react'
import { CycleOverviewCard } from './components/dashboard/CycleOverviewCard'
import { LogPeriodModal } from './components/dashboard/LogPeriodModal'
import { PeriodCalendar } from './components/dashboard/PeriodCalendar'
import { SymptomLogger } from './components/dashboard/SymptomLogger'
import { DashboardHeader } from './components/layout/DashboardHeader'
import { Sidebar } from './components/layout/Sidebar'
import { Badge } from './components/ui/Badge'
import { Card } from './components/ui/Card'
import { CheckIcon } from './components/ui/Icons'
import {
  NAV_ITEMS,
  SAMPLE_CALENDAR_MONTH,
  SAMPLE_CYCLE_OVERVIEW,
  SAMPLE_PROFILE_NAME,
  SAMPLE_TODAY_LABEL,
} from './data/mockData'
import type { NavId, PeriodLogEntry } from './types/tracker'
function CycleStatus() {
  function handleClick() {
    alert('Button clicked')
  }

  return (
    <div>
      <h2>Your Cycle</h2>
      <p>Day 12</p>
      <p>Follicular Phase</p>
      <button onClick={handleClick}>
        View Cycle Details
      </button>
    </div>
  )
}

function App() {
  const [activeNav, setActiveNav] = useState<NavId>('dashboard')
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false)
  const [selectedDay, setSelectedDay] = useState(SAMPLE_CALENDAR_MONTH.todayDay)
  const [isLogPeriodOpen, setIsLogPeriodOpen] = useState(false)
  const [lastLoggedPeriod, setLastLoggedPeriod] = useState<PeriodLogEntry | null>(
    null,
  )

  const activeNavLabel =
    NAV_ITEMS.find((item) => item.id === activeNav)?.label ?? 'Dashboard'

  function handleSavePeriod(entry: PeriodLogEntry) {
    setLastLoggedPeriod(entry)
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
            dateLabel={SAMPLE_TODAY_LABEL}
            onOpenLogPeriod={() => setIsLogPeriodOpen(true)}
          />

          {/* Shows feedback after saving in the Log Period modal */}
          {lastLoggedPeriod && (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-blush-200/80 bg-blush-50 px-4 py-3 text-sm text-blush-700">
              <div className="flex items-center gap-2.5">
                <CheckIcon className="h-4 w-4 shrink-0 text-blush-600" />
                <span>
                  Last modal entry (local preview): started{' '}
                  <strong className="font-semibold">
                    {lastLoggedPeriod.startDate}
                  </strong>{' '}
                  · {lastLoggedPeriod.flow} flow
                </span>
              </div>
              <button
                type="button"
                onClick={() => setLastLoggedPeriod(null)}
                className="text-xs font-medium text-blush-600 underline-offset-2 hover:underline"
              >
                Dismiss
              </button>
            </div>
          )}

          {activeNav === 'dashboard' ? (
            <div className="space-y-6">
              <CycleOverviewCard data={SAMPLE_CYCLE_OVERVIEW} />
              <CycleStatus />
              <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
                <div className="xl:col-span-7">
                  <PeriodCalendar
                    month={SAMPLE_CALENDAR_MONTH}
                    selectedDay={selectedDay}
                    onSelectDay={setSelectedDay}
                  />
                </div>

                <div className="xl:col-span-5">
                  <SymptomLogger
                    monthLabel={SAMPLE_CALENDAR_MONTH.label}
                    selectedDay={selectedDay}
                  />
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
                Dashboard to explore the sample cycle overview, calendar, and
                daily symptom check-in.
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
          onClose={() => setIsLogPeriodOpen(false)}
          onSave={handleSavePeriod}
        />
      )}
    </div>
  )
}

export default App
