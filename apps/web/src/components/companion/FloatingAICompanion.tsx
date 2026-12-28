import { useRef, useState } from 'react'
import { useDialogFocus } from '../../hooks/useDialogFocus'
import type {
  CyclePreferences,
  CycleSummary,
  DailyLogEntry,
  DateString,
  PeriodLogEntry,
} from '../../types/tracker'
import { CloseIcon, SparkleIcon } from '../ui/Icons'
import { AICompanionView } from './AICompanionView'

const TOOLTIP_DISMISSED_KEY = 'herspace-ask-ai-tooltip-dismissed'

function readTooltipDismissed(): boolean {
  try {
    return window.localStorage.getItem(TOOLTIP_DISMISSED_KEY) === '1'
  } catch {
    return false
  }
}

function writeTooltipDismissed() {
  try {
    window.localStorage.setItem(TOOLTIP_DISMISSED_KEY, '1')
  } catch {
    // Non-fatal if browser storage is blocked; tooltip still hides for this session.
  }
}

type FloatingAICompanionProps = {
  isOpen: boolean
  onOpen: () => void
  onClose: () => void
  accessToken?: string | null
  onUnauthorized?: () => void
  periodRecords: readonly PeriodLogEntry[]
  cycleSummary: CycleSummary
  logsByDate: Record<DateString, DailyLogEntry>
  cyclePreferences: CyclePreferences
  onMessagesCountChange?: (count: number) => void
}

export function FloatingAICompanion({
  isOpen,
  onOpen,
  onClose,
  accessToken = null,
  onUnauthorized,
  periodRecords,
  cycleSummary,
  logsByDate,
  cyclePreferences,
  onMessagesCountChange,
}: FloatingAICompanionProps) {
  const panelRef = useRef<HTMLElement | null>(null)
  const [isTooltipDismissed, setIsTooltipDismissed] = useState<boolean>(() =>
    readTooltipDismissed(),
  )
  const [isConsentModalOpen, setIsConsentModalOpen] = useState(false)

  useDialogFocus({
    isOpen: isOpen && !isConsentModalOpen,
    containerRef: panelRef,
    onClose,
  })

  function handleDismissTooltip() {
    setIsTooltipDismissed(true)
    writeTooltipDismissed()
  }

  function handleOpenAskAI() {
    if (!isTooltipDismissed) {
      handleDismissTooltip()
    }
    onOpen()
  }

  return (
    <>
      {/* Persistent bottom-right Ask AI pill launcher + dismissible first-time tooltip */}
      <div className="fixed right-4 bottom-4 z-30 flex flex-col items-end gap-2.5 sm:right-6 sm:bottom-6">
        {!isOpen && !isTooltipDismissed && (
          <div
            role="status"
            aria-live="polite"
            className="flex max-w-[260px] items-start gap-2 rounded-2xl border border-dusty-200 bg-surface px-3.5 py-2.5 text-xs leading-snug text-ink shadow-soft"
          >
            <p className="font-medium text-ink">
              Need help understanding your cycle? Ask me ♡
            </p>
            <button
              type="button"
              onClick={handleDismissTooltip}
              aria-label="Dismiss Ask AI tip"
              title="Dismiss tip"
              className="-mt-0.5 -mr-1 flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-ink-muted transition hover:bg-surface-muted hover:text-burgundy-700"
            >
              <CloseIcon className="h-3.5 w-3.5" />
            </button>
          </div>
        )}

        <button
          type="button"
          onClick={handleOpenAskAI}
          aria-label="Open Ask AI"
          aria-expanded={isOpen}
          aria-controls={isOpen ? 'ask-ai-panel' : undefined}
          title="Ask AI"
          className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-full bg-burgundy-700 px-4 py-2.5 text-sm font-semibold text-surface shadow-modal ring-2 ring-petal-pink/90 transition hover:bg-burgundy-800 active:scale-[0.98] sm:min-h-[52px] sm:px-5 sm:py-3"
        >
          <SparkleIcon className="h-[18px] w-[18px] shrink-0" />
          <span>Ask AI</span>
        </button>
      </div>

      {/* Right-side slide-over chat panel — stays mounted so draft, scroll, status & errors persist across open/close and page navigation */}
      <div className={isOpen ? 'fixed inset-0 z-40' : 'hidden'}>
        <div
          aria-hidden="true"
          onClick={onClose}
          className="absolute inset-0 bg-ink/25 backdrop-blur-[1px]"
        />
        <aside
          id="ask-ai-panel"
          ref={panelRef}
          role="dialog"
          aria-modal="true"
          aria-label="Ask AI"
          tabIndex={-1}
          className="fixed inset-y-0 right-0 z-10 h-[100dvh] w-full overflow-x-hidden bg-surface shadow-modal sm:w-[420px] sm:max-w-[92vw] sm:border-l sm:border-border-soft"
        >
          <AICompanionView
            mode="drawer"
            isVisible={isOpen}
            onClose={onClose}
            accessToken={accessToken}
            onUnauthorized={onUnauthorized}
            onConsentModalOpenChange={setIsConsentModalOpen}
            onMessagesCountChange={onMessagesCountChange}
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
