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
    const persisted = onUpdateLog(selectedDate, (entry) => ({ ...entry, flow }))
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
    <Card className="flex h-full flex-col p-6">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold tracking-tight text-ink">
            Daily Symptom Log
          </h2>
          <p className="mt-0.5 text-sm text-ink-muted">
            Check-in for <span className="font-medium text-ink">{displayDate}</span>
          </p>
        </div>
        <Badge variant="blush">Browser local</Badge>
      </div>

      {/* Flow section */}
      <div className="mt-6">
        <p className="text-xs font-semibold tracking-wide text-ink-muted uppercase">
          Flow
        </p>
        <div className="mt-2.5 flex flex-wrap gap-2">
          {FLOW_OPTIONS.map((option) => {
            const isActive = currentLog.flow === option.value
            return (
              <button
                key={option.value}
                type="button"
                onClick={() => handleFlowChange(option.value)}
                aria-pressed={isActive}
                className={`rounded-full px-3.5 py-1.5 text-xs font-medium transition ${
                  isActive
                    ? 'bg-blush-500 text-white shadow-sm'
                    : 'border border-border-soft bg-surface-muted/60 text-ink-secondary hover:border-blush-200 hover:bg-blush-50 hover:text-blush-700'
                }`}
              >
                {option.label}
              </button>
            )
          })}
        </div>
      </div>

      {/* Mood section */}
      <div className="mt-5">
        <p className="text-xs font-semibold tracking-wide text-ink-muted uppercase">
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
                className={`rounded-full px-3.5 py-1.5 text-xs font-medium transition ${
                  isActive
                    ? 'bg-lavender-500 text-white shadow-sm'
                    : 'border border-border-soft bg-lavender-50/50 text-ink-secondary hover:border-lavender-200 hover:bg-lavender-100 hover:text-lavender-700'
                }`}
              >
                {option.label}
              </button>
            )
          })}
        </div>
      </div>

      {/* Symptoms section */}
      <div className="mt-5">
        <div className="flex items-center justify-between">
          <p className="text-xs font-semibold tracking-wide text-ink-muted uppercase">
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
                className={`rounded-full px-3.5 py-1.5 text-xs font-medium transition ${
                  isActive
                    ? 'border border-blush-300 bg-blush-100 text-blush-700'
                    : 'border border-border-soft bg-surface text-ink-secondary hover:border-border-strong hover:bg-surface-muted/60'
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
          className="flex w-full items-center justify-center gap-2 rounded-2xl bg-ink px-4 py-3 text-sm font-medium text-white transition hover:bg-ink/90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blush-500"
        >
          {activeStatus?.persisted ? (
            <>
              <CheckIcon className="h-4 w-4 text-blush-200" />
              <span>Saved locally for {displayDate}</span>
            </>
          ) : activeStatus && !activeStatus.persisted ? (
            <>
              <InfoIcon className="h-4 w-4 text-lavender-200" />
              <span>Memory only — storage unavailable</span>
            </>
          ) : (
            <span>Save Daily Check-in</span>
          )}
        </button>
        <p className="mt-2.5 text-center text-[11px] text-ink-muted">
          Stored unencrypted in this browser&apos;s localStorage.
        </p>
      </div>
    </Card>
  )
}
