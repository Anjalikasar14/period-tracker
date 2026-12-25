import { useState } from 'react'
import { TRACKER_STORAGE_SCHEMA_VERSION } from '../../types/tracker'
import { Badge } from '../ui/Badge'
import { Card } from '../ui/Card'
import { CheckIcon, InfoIcon } from '../ui/Icons'

type PrivacySettingsCardProps = {
  periodCount: number
  symptomLogCount: number
  onClearAllData: () => { ok: true } | { ok: false; message: string }
}

export function PrivacySettingsCard({
  periodCount,
  symptomLogCount,
  onClearAllData,
}: PrivacySettingsCardProps) {
  const [isConfirmingClear, setIsConfirmingClear] = useState(false)
  const [statusMessage, setStatusMessage] = useState<{
    kind: 'success' | 'error'
    text: string
  } | null>(null)

  const hasStoredData = periodCount > 0 || symptomLogCount > 0

  function handleConfirmClear() {
    const result = onClearAllData()

    if (result.ok) {
      setIsConfirmingClear(false)
      setStatusMessage({
        kind: 'success',
        text: 'Both period records and symptom history have been permanently erased from this browser.',
      })
    } else {
      setIsConfirmingClear(false)
      setStatusMessage({
        kind: 'error',
        text: result.message,
      })
    }
  }

  return (
    <div className="space-y-6">
      <Card className="p-6 sm:p-7">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="text-lg font-semibold tracking-tight text-ink">
              Privacy &amp; Local Storage
            </h2>
            <p className="mt-1 text-sm text-ink-secondary">
              Manage how your menstrual health records are stored in this browser.
            </p>
          </div>
          <Badge variant="lavender">
            Schema v{TRACKER_STORAGE_SCHEMA_VERSION}
          </Badge>
        </div>

        <div className="mt-5 flex items-start gap-3 rounded-2xl border border-lavender-200/80 bg-lavender-50/70 p-4 text-sm leading-relaxed text-ink-secondary">
          <InfoIcon className="mt-0.5 h-5 w-5 shrink-0 text-lavender-600" />
          <div className="space-y-1.5">
            <p className="font-medium text-ink">
              Browser-local storage is NOT encrypted
            </p>
            <p className="text-xs leading-relaxed">
              Your period records and daily symptom logs are stored in this
              browser&apos;s <code className="font-mono">localStorage</code> as
              plain text so they stay available after refreshing. Anyone with
              access to this browser profile or scripts running on this origin
              could read them.
            </p>
            <p className="text-xs leading-relaxed">
              No tracking data is sent to external servers, no analytics scripts
              are used, and personal records are never logged to the console.
            </p>
          </div>
        </div>

        <div className="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div className="rounded-2xl border border-border-soft bg-canvas p-4">
            <p className="text-[11px] font-medium tracking-wide text-ink-muted uppercase">
              Period Records
            </p>
            <p className="mt-1 text-2xl font-semibold text-ink">
              {periodCount}
            </p>
          </div>

          <div className="rounded-2xl border border-border-soft bg-canvas p-4">
            <p className="text-[11px] font-medium tracking-wide text-ink-muted uppercase">
              Daily Symptom Logs
            </p>
            <p className="mt-1 text-2xl font-semibold text-ink">
              {symptomLogCount}
            </p>
          </div>
        </div>
      </Card>

      <Card className="border-blush-200/80 p-6 sm:p-7">
        <h3 className="text-base font-semibold text-ink">Clear Local Data</h3>
        <p className="mt-1 text-sm text-ink-secondary">
          Permanently remove your locally saved tracking history from this
          browser. This action cannot be undone.
        </p>

        {statusMessage && (
          <div
            role={statusMessage.kind === 'error' ? 'alert' : 'status'}
            className={`mt-4 flex items-start gap-2.5 rounded-2xl border px-4 py-3 text-sm ${
              statusMessage.kind === 'success'
                ? 'border-blush-200 bg-blush-50 text-blush-700'
                : 'border-blush-400 bg-blush-100/70 text-blush-700'
            }`}
          >
            {statusMessage.kind === 'success' ? (
              <CheckIcon className="mt-0.5 h-4 w-4 shrink-0 text-blush-600" />
            ) : (
              <InfoIcon className="mt-0.5 h-4 w-4 shrink-0 text-blush-700" />
            )}
            <p>{statusMessage.text}</p>
          </div>
        )}

        {isConfirmingClear ? (
          <div
            role="alertdialog"
            aria-labelledby="clear-data-confirm-title"
            className="mt-5 rounded-2xl border border-blush-300 bg-blush-50/70 p-4"
          >
            <p
              id="clear-data-confirm-title"
              className="text-sm font-semibold text-ink"
            >
              Confirm permanent deletion
            </p>
            <p className="mt-1 text-xs leading-relaxed text-ink-secondary">
              Both your <strong>period records</strong> and your{' '}
              <strong>symptom history</strong> will be permanently erased from
              this browser. This cannot be undone.
            </p>

            <div className="mt-4 flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={() => setIsConfirmingClear(false)}
                className="rounded-2xl border border-border-strong bg-surface px-4 py-2 text-sm font-medium text-ink-secondary transition hover:bg-surface-muted hover:text-ink"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmClear}
                className="rounded-2xl bg-blush-600 px-4 py-2 text-sm font-semibold text-white transition hover:bg-blush-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blush-600"
              >
                Erase All Data
              </button>
            </div>
          </div>
        ) : (
          <div className="mt-5">
            <button
              type="button"
              onClick={() => {
                setStatusMessage(null)
                setIsConfirmingClear(true)
              }}
              className="rounded-2xl border border-blush-300 bg-blush-50 px-5 py-2.5 text-sm font-semibold text-blush-700 transition hover:bg-blush-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blush-500"
            >
              {hasStoredData ? 'Clear Local Data' : 'Clear Saved Storage Key'}
            </button>
            <p className="mt-2 text-xs text-ink-muted">
              Removes the local storage entry even if older or unreadable data
              exists in this browser.
            </p>
          </div>
        )}
      </Card>
    </div>
  )
}
