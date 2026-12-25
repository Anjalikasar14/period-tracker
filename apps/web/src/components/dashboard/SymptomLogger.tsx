import { parseDateToUtcMs } from '@period-tracker/shared'
import { useState } from 'react'
import { FLOW_OPTIONS, MOOD_OPTIONS, SYMPTOM_OPTIONS } from '../../data/mockData'
import type {
  DailyLogEntry,
  DateString,
  FlowLevel,
  MoodOption,
} from '../../types/tracker'
import { Badge } from '../ui/Badge'
import { ButterBlossom, WavyRule } from '../ui/Botanicals'
import { Card } from '../ui/Card'
import { CheckIcon, InfoIcon } from '../ui/Icons'

type SymptomLoggerProps = {
  selectedDate: DateString
  currentLog: DailyLogEntry
  onUpdateLog: (
    date: DateString,
    updater: (prev: DailyLogEntry) => DailyLogEntry,
  ) => boolean
  onConfirmSave: (date: DateString) => boolean
}

const DISPLAY_DATE_FORMATTER = new Intl.DateTimeFormat('en-US', {
  month: 'short',
  day: 'numeric',
  year: 'numeric',
  timeZone: 'UTC',
})

type SaveStatus = {
  date: DateString
  persisted: boolean
}

export function SymptomLogger({
  selectedDate,
  currentLog,
  onUpdateLog,
  onConfirmSave,
}: SymptomLoggerProps) {
  const [saveStatus, setSaveStatus] = useState<SaveStatus | null>(null)

  function handleFlowChange(flow: FlowLevel) {
    // Clicking the active chip toggles back to `null` ("Not logged").
    const persisted = onUpdateLog(selectedDate, (entry) => ({
      ...entry,
      flow: entry.flow === flow ? null : flow,
    }))
    setSaveStatus(persisted ? null : { date: selectedDate, persisted: false })
  }

  function handleMoodChange(mood: MoodOption) {
    const persisted = onUpdateLog(selectedDate, (entry) => ({
      ...entry,
      mood: entry.mood === mood ? null : mood,
    }))
    setSaveStatus(persisted ? null : { date: selectedDate, persisted: false })
  }

  function handleToggleSymptom(symptomId: string) {
    const persisted = onUpdateLog(selectedDate, (entry) => {
      const alreadySelected = entry.symptoms.includes(symptomId)
      const nextSymptoms = alreadySelected
        ? entry.symptoms.filter((id) => id !== symptomId)
        : [...entry.symptoms, symptomId]

      return { ...entry, symptoms: nextSymptoms }
    })
    setSaveStatus(persisted ? null : { date: selectedDate, persisted: false })
  }

  function handleSave() {
    const persisted = onConfirmSave(selectedDate)
    setSaveStatus({ date: selectedDate, persisted })
  }

  const displayDate = DISPLAY_DATE_FORMATTER.format(
    new Date(parseDateToUtcMs(selectedDate)),
  )
  const activeStatus = saveStatus?.date === selectedDate ? saveStatus : null

  return (
    <Card className="flex h-full flex-col p-5 sm:p-6">
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-start gap-2.5">
          <ButterBlossom className="mt-0.5 h-6 w-6 shrink-0" />
          <div>
            <h2 className="font-serif text-xl font-medium tracking-tight text-burgundy-700">
              Daily Check-in
            </h2>
            <p className="mt-0.5 text-sm text-ink-muted">
              How are you feeling? ·{' '}
              <span className="font-medium text-ink">{displayDate}</span>
            </p>
          </div>
        </div>
        <Badge variant="blush">Local only</Badge>
      </div>

      {/* Daily flow section — works on ANY date, including outside period ranges */}
      <div className="mt-6">
        <div className="flex items-center justify-between gap-2">
          <p className="text-[11px] font-semibold tracking-wider text-ink-muted uppercase">
            Daily Flow
          </p>
          <span className="text-xs text-ink-muted">
            {currentLog.flow === null
              ? 'Not logged'
              : currentLog.flow === 'none'
                ? 'No bleeding'
                : currentLog.flow.charAt(0).toUpperCase() +
                  currentLog.flow.slice(1)}
          </span>
        </div>
        <div className="mt-2.5 flex flex-wrap gap-2">
          {FLOW_OPTIONS.map((option) => {
            const isActive = currentLog.flow === option.value
            return (
              <button
                key={option.value}
                type="button"
                onClick={() => handleFlowChange(option.value)}
                aria-pressed={isActive}
                className={`min-h-[38px] rounded-full px-4 py-1.5 text-xs font-medium transition ${
                  isActive
                    ? option.value === 'none'
                      ? 'bg-ink text-white shadow-sm'
                      : 'bg-blush-600 text-white shadow-sm'
                    : 'border border-border-soft bg-surface-muted/65 text-ink-secondary hover:border-blush-200 hover:bg-blush-50 hover:text-blush-700'
                }`}
              >
                {option.label}
              </button>
            )
          })}
        </div>
      </div>

      <WavyRule className="my-4 h-2.5 w-full opacity-75" />

      {/* Mood section */}
      <div>
        <p className="text-[11px] font-semibold tracking-wider text-ink-muted uppercase">
          Mood
        </p>
        <div className="mt-2.5 flex flex-wrap gap-2">
          {MOOD_OPTIONS.map((option) => {
            const isActive = currentLog.mood === option.value
            return (
              <button
                key={option.value}
                type="button"
                onClick={() => handleMoodChange(option.value)}
                aria-pressed={isActive}
                className={`min-h-[38px] rounded-full px-4 py-1.5 text-xs font-medium transition ${
                  isActive
                    ? 'bg-plum-600 text-white shadow-sm'
                    : 'border border-border-soft bg-lavender-50/70 text-ink-secondary hover:border-lavender-200 hover:bg-lavender-100 hover:text-plum-700'
                }`}
              >
                {option.label}
              </button>
            )
          })}
        </div>
      </div>

      <WavyRule className="my-4 h-2.5 w-full opacity-75" />

      {/* Symptoms section */}
      <div>
        <div className="flex items-center justify-between">
          <p className="text-[11px] font-semibold tracking-wider text-ink-muted uppercase">
            Symptoms
          </p>
          <span className="text-xs text-ink-muted">
            {currentLog.symptoms.length} selected
          </span>
        </div>
        <div className="mt-2.5 flex flex-wrap gap-2">
          {SYMPTOM_OPTIONS.map((symptom) => {
            const isActive = currentLog.symptoms.includes(symptom.id)
            return (
              <button
                key={symptom.id}
                type="button"
                onClick={() => handleToggleSymptom(symptom.id)}
                aria-pressed={isActive}
                className={`min-h-[38px] rounded-full px-4 py-1.5 text-xs font-medium transition ${
                  isActive
                    ? 'border border-blush-300 bg-blush-100 text-blush-700'
                    : 'border border-border-soft bg-surface text-ink-secondary hover:border-border-strong hover:bg-surface-muted/70'
                }`}
              >
                {symptom.label}
              </button>
            )
          })}
        </div>
      </div>

      {/* Save footer */}
      <div className="mt-auto pt-6">
        <button
          type="button"
          onClick={handleSave}
          className="flex min-h-[46px] w-full items-center justify-center gap-2 rounded-2xl bg-ink px-4 py-3 text-sm font-medium text-white transition hover:bg-ink/90"
        >
          {activeStatus?.persisted ? (
            <>
              <CheckIcon className="h-4 w-4 text-blush-200" />
              <span>Saved locally for {displayDate} ♡</span>
            </>
          ) : activeStatus && !activeStatus.persisted ? (
            <>
              <InfoIcon className="h-4 w-4 text-lavender-200" />
              <span>Memory only — storage unavailable</span>
            </>
          ) : (
            <span>Save check-in</span>
          )}
        </button>
        <p className="mt-2.5 text-center text-[11px] text-ink-muted">
          Toggles save automatically in this browser (unencrypted).
        </p>
      </div>
    </Card>
  )
}
