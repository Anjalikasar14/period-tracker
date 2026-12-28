import { useRef } from 'react'
import { useDialogFocus } from '../../hooks/useDialogFocus'
import type {
  CyclePreferences,
  CycleSummary,
  DailyLogEntry,
  DateString,
  PeriodLogEntry,
} from '../../types/tracker'
import { SparkleIcon } from '../ui/Icons'
import { AICompanionView } from './AICompanionView'

type FloatingAICompanionProps = {
  isOpen: boolean
  onOpen: () => void
  onClose: () => void
  periodRecords: readonly PeriodLogEntry[]
  cycleSummary: CycleSummary
  logsByDate: Record<DateString, DailyLogEntry>
  cyclePreferences: CyclePreferences
}

export function FloatingAICompanion({
  isOpen,
  onOpen,
  onClose,
  periodRecords,
  cycleSummary,
  logsByDate,
  cyclePreferences,
}: FloatingAICompanionProps) {
  const panelRef = useRef<HTMLElement | null>(null)

  useDialogFocus({
    isOpen,
    containerRef: panelRef,
    onClose,
  })

  return (
    <>
      {/* Persistent floating circular AI Companion launcher */}
      <button
        type="button"
        onClick={onOpen}
        aria-label="Open AI Period Companion"
        aria-expanded={isOpen}
        aria-controls={isOpen ? 'ai-companion-panel' : undefined}
        title="AI Period Companion"
        className="fixed right-4 bottom-4 z-30 flex h-14 w-14 items-center justify-center rounded-full bg-burgundy-700 text-surface shadow-modal ring-2 ring-dusty-200/80 transition hover:bg-burgundy-800 active:scale-[0.98] sm:right-6 sm:bottom-6"
      >
        <SparkleIcon className="h-6 w-6" />
      </button>

      {/* Right-side slide-over chat panel — stays mounted so draft, scroll, status & errors persist across open/close and page navigation */}
      <div className={isOpen ? 'fixed inset-0 z-40' : 'hidden'}>
        <div
          aria-hidden="true"
          onClick={onClose}
          className="absolute inset-0 bg-ink/25 backdrop-blur-[1px]"
        />
        <aside
          id="ai-companion-panel"
          ref={panelRef}
          role="dialog"
          aria-modal="true"
          aria-label="AI Period Companion"
          tabIndex={-1}
          className="fixed inset-y-0 right-0 z-10 h-[100dvh] w-full overflow-x-hidden bg-surface shadow-modal sm:w-[420px] sm:max-w-[92vw] sm:border-l sm:border-border-soft"
        >
          <AICompanionView
            mode="drawer"
            isVisible={isOpen}
            onClose={onClose}
            periodRecords={periodRecords}
            cycleSummary={cycleSummary}
            logsByDate={logsByDate}
            cyclePreferences={cyclePreferences}
          />
        </aside>
      </div>
    </>
  )
}
