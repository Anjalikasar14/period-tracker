import { useRef, useState } from 'react'
import { useInlineConfirmFocus } from '../../hooks/useDialogFocus'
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
  const cancelClearRef = useRef<HTMLButtonElement | null>(null)

  useInlineConfirmFocus({
    isOpen: isConfirmingClear,
    focusRef: cancelClearRef,
    onCancel: () => setIsConfirmingClear(false),
  })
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
        text: 'Saara local data — profile, period records, symptom history aur preferences — is browser se permanently erase ho gaya.',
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
      <Card className="p-5 sm:p-7">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="font-serif text-xl font-medium tracking-tight text-burgundy-700">
              Privacy &amp; Local Storage
            </h2>
            <p className="mt-1 text-sm text-ink-secondary">
              Tumhara data kaise aur kaha store hota hai — clear and honest.
            </p>
          </div>
          <Badge variant="lavender">
            Schema v{TRACKER_STORAGE_SCHEMA_VERSION}
          </Badge>
        </div>

        <div className="mt-5 flex items-start gap-3 rounded-2xl border border-lavender-200 bg-lavender-50/80 p-4 text-sm leading-relaxed text-ink-secondary">
          <InfoIcon className="mt-0.5 h-5 w-5 shrink-0 text-plum-600" />
          <div className="space-y-2">
            <p className="font-semibold text-ink">
              Browser-local storage is NOT encrypted
            </p>
            <p className="text-xs leading-relaxed">
              Display name, height, weight, period records, daily check-ins, aur
              cycle preferences is browser ke{' '}
              <code className="font-mono">localStorage</code> mein plain text
              ke roop mein saved hain. Koi bhi jiske paas is browser profile ya
              origin scripts ka access ho, woh inhe padh sakta hai.
            </p>
            <p className="text-xs leading-relaxed">
              <strong>No server sync right now:</strong> Koi cloud account,
              external server, analytics script, ya console logging use nahi
              hoti. Data sirf isi browser mein rehta hai.
            </p>
            <p className="text-xs leading-relaxed">
              <strong>Clearing browser data or switching devices:</strong> Agar
              browser site data clear karo, incognito band karo, ya doosra
              browser/phone use karo, toh yaha ka data waha nahi dikhega. Safe
              backup ke liye upar se apna backup copy download kar sakti ho.
            </p>
            <p className="text-xs leading-relaxed">
              <strong>External font requests:</strong> Typography ke liye{' '}
              <em>Lora</em> aur <em>DM Sans</em> Google Fonts (
              <code className="font-mono">fonts.googleapis.com</code> /{' '}
              <code className="font-mono">fonts.gstatic.com</code>) se load
              hote hain. Ye sirf standard font requests hain — inme tumhara
              koi bhi health ya personal data include nahi hota.
            </p>
          </div>
        </div>

        <div className="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div className="rounded-2xl border border-border-soft bg-canvas p-4">
            <p className="text-[11px] font-medium tracking-wider text-ink-muted uppercase">
              Periods Logged
            </p>
            <p className="mt-1.5 font-serif text-3xl font-medium tabular-nums text-ink">
              {periodCount}
            </p>
          </div>

          <div className="rounded-2xl border border-border-soft bg-canvas p-4">
            <p className="text-[11px] font-medium tracking-wider text-ink-muted uppercase">
              Daily Check-ins
            </p>
            <p className="mt-1.5 font-serif text-3xl font-medium tabular-nums text-ink">
              {symptomLogCount}
            </p>
          </div>
        </div>
      </Card>

      <Card className="border-dusty-200 p-5 sm:p-7">
        <h2 className="font-serif text-xl font-medium text-burgundy-700">
          Clear Local Data
        </h2>
        <p className="mt-1 text-sm text-ink-secondary">
          Is browser se apni saari saved history permanently delete karo. Ye
          action undo nahi hoga.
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
              <CheckIcon className="mt-0.5 h-4 w-4 shrink-0 text-blush-700" />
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
            className="mt-5 rounded-2xl border border-blush-300 bg-blush-50/80 p-4"
          >
            <p
              id="clear-data-confirm-title"
              className="text-sm font-semibold text-ink"
            >
              Pakka saara data erase karna hai?
            </p>
            <p className="mt-1 text-xs leading-relaxed text-ink-secondary">
              Tumhari <strong>profile (name, height, weight, preferences)</strong>
              ,{' '}
              <strong>
                {periodCount} {periodCount === 1 ? 'period' : 'periods'}
              </strong>
              , aur{' '}
              <strong>
                {symptomLogCount} daily{' '}
                {symptomLogCount === 1 ? 'check-in' : 'check-ins'}
              </strong>{' '}
              is browser se permanently delete ho jayenge. Ye undo nahi hoga.
            </p>

            <div className="mt-4 flex flex-wrap items-center gap-3">
              <button
                ref={cancelClearRef}
                type="button"
                onClick={() => setIsConfirmingClear(false)}
                className="min-h-[42px] rounded-full border border-border-strong bg-surface px-4 py-2 text-sm font-medium text-ink-secondary transition hover:bg-surface-muted hover:text-ink"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmClear}
                className="min-h-[42px] rounded-full bg-burgundy-700 px-5 py-2 text-sm font-semibold text-surface transition hover:bg-burgundy-800"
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
              className="min-h-[44px] rounded-full border border-dusty-300 bg-dusty-50 px-5 py-2.5 text-sm font-semibold text-burgundy-700 transition hover:bg-dusty-100"
            >
              {hasStoredData ? 'Clear Local Data' : 'Clear Saved Storage Key'}
            </button>
            <p className="mt-2 text-xs text-ink-muted">
              Older ya unreadable local storage entry ko bhi safely clear karta
              hai.
            </p>
          </div>
        )}
      </Card>
    </div>
  )
}
