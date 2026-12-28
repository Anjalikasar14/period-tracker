import { useRef, useState } from 'react'
import type { ChangeEvent } from 'react'
import { useInlineConfirmFocus } from '../../hooks/useDialogFocus'
import {
  MAX_IMPORT_FILE_BYTES,
  buildExportPayload,
  formatExportFilename,
  parseImportedTrackerFile,
} from '../../lib/storage'
import type {
  DateString,
  ImportPreviewDetails,
  StoredTrackerData,
} from '../../types/tracker'
import { Badge } from '../ui/Badge'
import { Card } from '../ui/Card'
import { CheckIcon, InfoIcon } from '../ui/Icons'

type DataBackupCardProps = {
  todayDate: DateString
  currentData: StoredTrackerData
  onImportData: (
    nextData: StoredTrackerData,
  ) => { ok: true } | { ok: false; message: string }
}

const EXPORT_TIMESTAMP_FORMATTER = new Intl.DateTimeFormat('en-US', {
  month: 'short',
  day: 'numeric',
  year: 'numeric',
  hour: 'numeric',
  minute: '2-digit',
  timeZoneName: 'short',
})

function summarizeProfileValues(data: StoredTrackerData): string[] {
  const fields: string[] = []
  const prefs = data.cyclePreferences
  if (prefs.displayName) fields.push(`Name: ${prefs.displayName}`)
  if (prefs.height) {
    fields.push(
      prefs.height.unit === 'cm'
        ? `Height: ${prefs.height.cm} cm`
        : `Height: ${prefs.height.feet} ft ${prefs.height.inches} in`,
    )
  }
  if (prefs.weight) {
    fields.push(`Weight: ${prefs.weight.value} ${prefs.weight.unit}`)
  }
  if (prefs.usualCycleLengthDays !== null) {
    fields.push(`Cycle length: ${prefs.usualCycleLengthDays}d`)
  }
  if (prefs.usualPeriodDurationDays !== null) {
    fields.push(`Period duration: ${prefs.usualPeriodDurationDays}d`)
  }
  if (prefs.regularity) {
    fields.push(`Regularity: ${prefs.regularity.replace('_', ' ')}`)
  }
  fields.push(
    `Ovulation estimates: ${prefs.showOvulationEstimates ? 'Shown' : 'Hidden'}`,
  )
  return fields
}

export function DataBackupCard({
  todayDate,
  currentData,
  onImportData,
}: DataBackupCardProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null)
  const cancelImportRef = useRef<HTMLButtonElement | null>(null)
  const [selectedFileName, setSelectedFileName] = useState<string | null>(null)
  const [preview, setPreview] = useState<ImportPreviewDetails | null>(null)

  useInlineConfirmFocus({
    isOpen: preview !== null,
    focusRef: cancelImportRef,
    onCancel: () => {
      setPreview(null)
      setSelectedFileName(null)
    },
  })
  const [statusMessage, setStatusMessage] = useState<{
    kind: 'success' | 'error'
    text: string
  } | null>(null)

  const currentPeriodCount = currentData.periodRecords.length
  const currentCheckInCount = Object.keys(currentData.logsByDate).length

  function handleExport() {
    try {
      const payload = buildExportPayload(currentData)
      const json = JSON.stringify(payload, null, 2)
      const blob = new Blob([json], { type: 'application/json' })
      const url = URL.createObjectURL(blob)

      const anchor = document.createElement('a')
      anchor.href = url
      anchor.download = formatExportFilename(todayDate)
      document.body.appendChild(anchor)
      anchor.click()
      document.body.removeChild(anchor)
      // Defer revocation briefly so browsers finish starting the download stream.
      window.setTimeout(() => URL.revokeObjectURL(url), 1000)

      setStatusMessage({
        kind: 'success',
        text: `Backup downloaded (${formatExportFilename(todayDate)}). This file holds private personal details in plain unencrypted text — please save it somewhere safe.`,
      })
    } catch {
      setStatusMessage({
        kind: 'error',
        text: 'Could not generate the backup file in this browser.',
      })
    }
  }

  async function handleFileChange(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0]
    // Reset input immediately so selecting the same file again still triggers onChange.
    event.target.value = ''

    if (!file) return

    setStatusMessage(null)
    setPreview(null)

    if (file.size > MAX_IMPORT_FILE_BYTES) {
      setStatusMessage({
        kind: 'error',
        text: 'This file is too large (max 5 MB). Please choose a HerSpace backup file.',
      })
      return
    }

    const looksLikeJson =
      file.type === 'application/json' ||
      file.name.toLowerCase().endsWith('.json')

    if (!looksLikeJson) {
      setStatusMessage({
        kind: 'error',
        text: 'Please choose the backup file you previously downloaded from HerSpace.',
      })
      return
    }

    let rawText: string
    try {
      rawText = await file.text()
    } catch {
      setStatusMessage({
        kind: 'error',
        text: 'Could not read the selected file. Please try again.',
      })
      return
    }

    const parsed = parseImportedTrackerFile(rawText, todayDate)
    if (!parsed.ok) {
      setStatusMessage({ kind: 'error', text: parsed.message })
      return
    }

    setSelectedFileName(file.name)
    setPreview(parsed.preview)
  }

  function handleCancelImport() {
    setPreview(null)
    setSelectedFileName(null)
  }

  function handleConfirmImport() {
    if (!preview) return

    const result = onImportData(preview.data)
    if (!result.ok) {
      setStatusMessage({ kind: 'error', text: result.message })
      setPreview(null)
      setSelectedFileName(null)
      return
    }

    setPreview(null)
    setSelectedFileName(null)
    setStatusMessage({
      kind: 'success',
      text: 'Backup restored cleanly in this browser ♡ Saare screens update ho gaye hain.',
    })
  }

  const previewPeriodCount = preview?.data.periodRecords.length ?? 0
  const previewCheckInCount = preview
    ? Object.keys(preview.data.logsByDate).length
    : 0
  const currentProfileValues = summarizeProfileValues(currentData)
  const previewProfileValues = preview
    ? summarizeProfileValues(preview.data)
    : []

  const formattedExportedAt =
    preview?.exportedAt !== null && preview?.exportedAt !== undefined
      ? EXPORT_TIMESTAMP_FORMATTER.format(new Date(preview.exportedAt))
      : null

  return (
    <Card className="p-5 sm:p-7">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="font-serif text-xl font-medium tracking-tight text-burgundy-700">
            Download &amp; Restore Backup
          </h2>
          <p className="mt-1 text-sm text-ink-secondary">
            Keep a safe copy of your HerSpace records, daily check-ins, and
            profile right on your device.
          </p>
        </div>
        <Badge variant="neutral">Saved on your device</Badge>
      </div>

      {/* Explicit private backup file notice */}
      <div className="mt-5 flex items-start gap-2.5 rounded-2xl border border-lavender-200 bg-lavender-50/70 px-4 py-3 text-xs leading-relaxed text-ink-secondary">
        <InfoIcon className="mt-0.5 h-4 w-4 shrink-0 text-plum-600" />
        <p>
          <strong>Privacy note:</strong> Your downloaded backup contains
          personal tracking information (periods, daily flow, moods, symptoms,
          and profile details) in plain, unencrypted text. Nothing is uploaded
          to a server — please store the file in a safe, private folder on your
          device.
        </p>
      </div>

      {/* Clear, non-technical backup & restore cards */}
      <div className="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-2">
        <div className="flex flex-col justify-between gap-3 rounded-2xl border border-dusty-200/80 bg-dusty-50/55 p-4">
          <div>
            <p className="text-sm font-semibold text-burgundy-700">
              Download my backup
            </p>
            <p className="mt-1 text-xs leading-relaxed text-ink-secondary">
              Save a copy of your HerSpace data to your device.
            </p>
          </div>
          <button
            type="button"
            onClick={handleExport}
            className="min-h-[44px] w-full rounded-full bg-burgundy-700 px-5 py-2.5 text-sm font-semibold text-surface shadow-soft transition hover:bg-burgundy-800 sm:w-auto sm:self-start"
          >
            Download my backup
          </button>
        </div>

        <div className="flex flex-col justify-between gap-3 rounded-2xl border border-sage-200/90 bg-sage-50/55 p-4">
          <div>
            <p className="text-sm font-semibold text-sage-800">
              Restore my backup
            </p>
            <p className="mt-1 text-xs leading-relaxed text-ink-secondary">
              Restore your previously saved HerSpace data. You&apos;ll preview
              everything before anything is replaced.
            </p>
          </div>
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="min-h-[44px] w-full rounded-full border border-border-strong bg-surface px-5 py-2.5 text-sm font-medium text-ink transition hover:border-sage-300 hover:bg-sage-50 hover:text-sage-800 sm:w-auto sm:self-start"
          >
            Restore my backup
          </button>
        </div>

        <input
          ref={fileInputRef}
          type="file"
          accept="application/json,.json"
          onChange={handleFileChange}
          className="sr-only"
          aria-label="Choose a saved HerSpace backup file to restore"
        />
      </div>

      {/* Status feedback */}
      {statusMessage && (
        <div
          role={statusMessage.kind === 'error' ? 'alert' : 'status'}
          aria-live="polite"
          className={`mt-4 flex items-start gap-2.5 rounded-2xl border px-4 py-3 text-xs leading-relaxed sm:text-sm ${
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

      {/* Explicit preview & replace confirmation (never silently overwrites) */}
      {preview && (
        <div
          role="alertdialog"
          aria-labelledby="import-preview-title"
          className="mt-5 space-y-4 rounded-2xl border border-lavender-300 bg-lavender-50/75 p-4 sm:p-5"
        >
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <h3
                id="import-preview-title"
                className="font-serif text-lg font-medium text-ink"
              >
                Review backup before restoring
              </h3>
              <p className="mt-0.5 text-xs text-ink-muted">
                {selectedFileName ?? 'Selected backup'}
                {formattedExportedAt
                  ? ` · Exported ${formattedExportedAt}`
                  : ''}
                {` · Schema v${preview.sourceSchemaVersion}`}
              </p>
            </div>
            <Badge variant="lavender">Preview only</Badge>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="rounded-xl border border-border-soft bg-surface p-3.5 text-xs">
              <p className="font-semibold tracking-wider text-ink-muted uppercase">
                Current Data (will be replaced)
              </p>
              <p className="mt-1.5 text-ink">
                <strong className="font-semibold tabular-nums">
                  {currentPeriodCount}
                </strong>{' '}
                {currentPeriodCount === 1 ? 'period' : 'periods'} ·{' '}
                <strong className="font-semibold tabular-nums">
                  {currentCheckInCount}
                </strong>{' '}
                daily {currentCheckInCount === 1 ? 'check-in' : 'check-ins'}
              </p>
              <p className="mt-1.5 text-ink-muted">
                Profile: {currentProfileValues.join(' · ')}
              </p>
            </div>

            <div className="rounded-xl border border-lavender-300 bg-surface p-3.5 text-xs">
              <p className="font-semibold tracking-wider text-plum-700 uppercase">
                Backup File (will restore)
              </p>
              <p className="mt-1.5 text-ink">
                <strong className="font-semibold tabular-nums">
                  {previewPeriodCount}
                </strong>{' '}
                {previewPeriodCount === 1 ? 'period' : 'periods'} ·{' '}
                <strong className="font-semibold tabular-nums">
                  {previewCheckInCount}
                </strong>{' '}
                daily {previewCheckInCount === 1 ? 'check-in' : 'check-ins'}
              </p>
              <p className="mt-1.5 text-ink-muted">
                Profile: {previewProfileValues.join(' · ')}
              </p>
            </div>
          </div>

          {preview.legacyFlowNoteCount > 0 && (
            <p className="text-xs text-ink-secondary">
              Includes{' '}
              <strong className="font-semibold text-ink">
                {preview.legacyFlowNoteCount}
              </strong>{' '}
              read-only legacy overall flow{' '}
              {preview.legacyFlowNoteCount === 1 ? 'note' : 'notes'} (preserved
              intact, never converted to daily flow entries).
            </p>
          )}

          {preview.warnings.length > 0 && (
            <div className="rounded-xl border border-dusty-300 bg-dusty-50 px-3.5 py-2.5 text-xs text-burgundy-700">
              <p className="font-semibold">
                Validation notes (skipped or adjusted during check):
              </p>
              <ul className="mt-1 list-disc space-y-0.5 pl-4">
                {preview.warnings.map((note) => (
                  <li key={note}>{note}</li>
                ))}
              </ul>
            </div>
          )}

          <p className="text-xs leading-relaxed text-ink-secondary">
            Restore karne par current browser data poori tarah is backup se{' '}
            <strong>replace</strong> ho jayega (merge nahi hoga). Ye action undo
            nahi hoga.
          </p>

          <div className="flex flex-wrap items-center justify-end gap-2.5">
            <button
              ref={cancelImportRef}
              type="button"
              onClick={handleCancelImport}
              className="min-h-[42px] rounded-full border border-border-strong bg-surface px-4 py-2 text-sm font-medium text-ink-secondary transition hover:bg-surface-muted hover:text-ink"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={handleConfirmImport}
              className="min-h-[42px] rounded-full bg-sage-700 px-5 py-2 text-sm font-semibold text-surface transition hover:bg-sage-800"
            >
              Replace Current Data &amp; Restore
            </button>
          </div>
        </div>
      )}
    </Card>
  )
}
