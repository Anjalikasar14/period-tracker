import { useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import { PERIOD_FLOW_OPTIONS, SAMPLE_TODAY_ISO } from '../../data/mockData'
import type { PeriodFlowLevel, PeriodLogEntry } from '../../types/tracker'
import { CheckIcon, CloseIcon, DropletIcon } from '../ui/Icons'

type LogPeriodModalProps = {
  onClose: () => void
  onSave: (entry: PeriodLogEntry) => void
}

export function LogPeriodModal({ onClose, onSave }: LogPeriodModalProps) {
  // Local modal state kept completely separate from SymptomLogger.
  const [startDate, setStartDate] = useState(SAMPLE_TODAY_ISO)
  const [flow, setFlow] = useState<PeriodFlowLevel>('medium')
  const [isSaved, setIsSaved] = useState(false)

  useEffect(() => {
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        onClose()
      }
    }

    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [onClose])

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!startDate) return

    onSave({ startDate, flow })
    setIsSaved(true)
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="log-period-modal-title"
    >
      {/* Dimmed backdrop */}
      <button
        type="button"
        aria-label="Close modal"
        onClick={onClose}
        className="absolute inset-0 bg-ink/30 backdrop-blur-[2px]"
      />

      {/* Modal surface */}
      <div className="relative z-10 w-full max-w-md rounded-3xl border border-border-soft bg-surface p-6 shadow-modal sm:p-7">
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-blush-100 text-blush-600">
              <DropletIcon className="h-5 w-5" />
            </div>
            <div>
              <h2
                id="log-period-modal-title"
                className="text-lg font-semibold text-ink"
              >
                Log Period
              </h2>
              <p className="text-xs text-ink-muted">
                Preview only — saved locally in this session
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close log period modal"
            className="rounded-xl p-2 text-ink-muted transition hover:bg-surface-muted hover:text-ink"
          >
            <CloseIcon className="h-5 w-5" />
          </button>
        </div>

        {isSaved ? (
          <div className="mt-6 space-y-5 text-center">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-blush-100 text-blush-600">
              <CheckIcon className="h-6 w-6" />
            </div>
            <div>
              <p className="text-base font-semibold text-ink">
                Period log saved locally
              </p>
              <p className="mt-1 text-sm text-ink-secondary">
                Start date <span className="font-medium text-ink">{startDate}</span>{' '}
                with <span className="font-medium text-ink">{flow}</span> flow.
              </p>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="w-full rounded-2xl bg-blush-500 px-4 py-3 text-sm font-semibold text-white transition hover:bg-blush-600"
            >
              Done
            </button>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="mt-6 space-y-5">
            <div>
              <label
                htmlFor="period-start-date"
                className="block text-xs font-semibold tracking-wide text-ink-muted uppercase"
              >
                Start Date
              </label>
              <input
                id="period-start-date"
                type="date"
                value={startDate}
                onChange={(event) => setStartDate(event.target.value)}
                required
                className="mt-2 w-full rounded-2xl border border-border-strong bg-canvas px-4 py-2.5 text-sm text-ink outline-none transition focus:border-blush-400 focus:ring-2 focus:ring-blush-200"
              />
            </div>

            <div>
              <p className="text-xs font-semibold tracking-wide text-ink-muted uppercase">
                Flow Level
              </p>
              <div className="mt-2.5 grid grid-cols-2 gap-2.5">
                {PERIOD_FLOW_OPTIONS.map((option) => {
                  const isActive = flow === option.value
                  return (
                    <button
                      key={option.value}
                      type="button"
                      onClick={() => setFlow(option.value)}
                      aria-pressed={isActive}
                      className={`rounded-2xl border px-3.5 py-3 text-left transition ${
                        isActive
                          ? 'border-blush-400 bg-blush-50 text-blush-700 ring-1 ring-blush-300'
                          : 'border-border-soft bg-surface text-ink-secondary hover:border-blush-200 hover:bg-blush-50/40'
                      }`}
                    >
                      <p className="text-sm font-medium">{option.label}</p>
                      <p className="mt-0.5 text-xs text-ink-muted">
                        {option.description}
                      </p>
                    </button>
                  )
                })}
              </div>
            </div>

            <div className="flex items-center gap-3 pt-2">
              <button
                type="button"
                onClick={onClose}
                className="flex-1 rounded-2xl border border-border-soft bg-surface px-4 py-3 text-sm font-medium text-ink-secondary transition hover:bg-surface-muted hover:text-ink"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="flex-1 rounded-2xl bg-blush-500 px-4 py-3 text-sm font-semibold text-white shadow-soft transition hover:bg-blush-600 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blush-500"
              >
                Save Period
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  )
}
