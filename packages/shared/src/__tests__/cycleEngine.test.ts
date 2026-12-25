import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  DEFAULT_FALLBACK_CYCLE_LENGTH,
  FALLBACK_WINDOW_BUFFER_DAYS,
  calculateCurrentCycleDay,
  calculateCycleIntervals,
  calculateCycleSummary,
  calculatePeriodDuration,
  episodesOverlap,
  estimateNextPeriod,
  estimateOvulation,
  findCloseStartGroups,
  normalizePeriodRecords,
  validateFallbackCycleLength,
} from '../cycleEngine.js'
import { addDays } from '../dateUtils.js'
import {
  CYCLE_PREDICTION_DISCLAIMER,
  OVULATION_ESTIMATE_DISCLAIMER,
  type PeriodRecord,
} from '../types.js'

describe('cycleEngine', () => {
  describe('validateFallbackCycleLength', () => {
    it('accepts positive integers', () => {
      assert.equal(validateFallbackCycleLength(28), 28)
      assert.equal(validateFallbackCycleLength(35), 35)
      assert.equal(validateFallbackCycleLength(1), 1)
    })

    it('rejects zero, negative numbers, non-integers, NaN, and Infinity', () => {
      const invalidValues = [
        0,
        -1,
        -28,
        28.5,
        Number.NaN,
        Number.POSITIVE_INFINITY,
        Number.NEGATIVE_INFINITY,
      ]

      for (const value of invalidValues) {
        assert.throws(() => validateFallbackCycleLength(value), RangeError)
      }
    })

    it('rejects invalid fallbackCycleLength inside calculateCycleSummary even with 0 records', () => {
      assert.throws(
        () =>
          calculateCycleSummary([], '2026-12-25', {
            fallbackCycleLength: 0,
          }),
        RangeError,
      )
      assert.throws(
        () =>
          calculateCycleSummary([], '2026-12-25', {
            fallbackCycleLength: -28,
          }),
        RangeError,
      )
      assert.throws(
        () =>
          calculateCycleSummary([], '2026-12-25', {
            fallbackCycleLength: 27.3,
          }),
        RangeError,
      )
    })
  })

  describe('normalizePeriodRecords', () => {
    it('sorts unsorted records chronologically and deduplicates start dates', () => {
      const records: PeriodRecord[] = [
        { startDate: '2026-11-02' },
        { startDate: '2026-10-05', endDate: '2026-10-09' },
        { startDate: '2026-11-02', endDate: '2026-11-06' },
      ]

      const result = normalizePeriodRecords(records, { today: '2026-12-25' })

      assert.deepEqual(result.validPeriods, [
        { startDate: '2026-10-05', endDate: '2026-10-09' },
        { startDate: '2026-11-02', endDate: '2026-11-06' },
      ])
      assert.deepEqual(result.issues.duplicateStartDates, ['2026-11-02'])
      assert.equal(result.issues.invalidRecords.length, 0)
    })

    it('reports invalid start dates, invalid/inverted end dates, and future start dates', () => {
      const records: PeriodRecord[] = [
        { startDate: '2026-02-29' },
        { startDate: 'not-a-date' },
        { startDate: '2026-10-10', endDate: '2026-10-05' },
        { startDate: '2026-11-10', endDate: '2026-13-01' },
        { startDate: '2026-12-30' },
      ]

      const result = normalizePeriodRecords(records, { today: '2026-12-25' })

      assert.deepEqual(result.validPeriods, [
        { startDate: '2026-10-10' },
        { startDate: '2026-11-10' },
      ])
      assert.equal(result.issues.invalidRecords.length, 2)
      assert.equal(result.issues.invalidEndDates.length, 2)
      assert.deepEqual(result.issues.futureStartDates, ['2026-12-30'])
    })
  })

  describe('calculateCycleIntervals', () => {
    it('calculates cycle lengths from consecutive recorded start dates', () => {
      const periods: PeriodRecord[] = [
        { startDate: '2026-09-01' },
        { startDate: '2026-09-29' },
        { startDate: '2026-10-29' },
      ]

      const intervals = calculateCycleIntervals(periods)

      assert.deepEqual(intervals, [
        { startDate: '2026-09-01', nextStartDate: '2026-09-29', lengthDays: 28 },
        { startDate: '2026-09-29', nextStartDate: '2026-10-29', lengthDays: 30 },
      ])
    })

    it('returns an empty array when fewer than 2 periods exist', () => {
      assert.deepEqual(calculateCycleIntervals([]), [])
      assert.deepEqual(
        calculateCycleIntervals([{ startDate: '2026-12-01' }]),
        [],
      )
    })
  })

  describe('calculateCurrentCycleDay', () => {
    it('returns day 1 on the start date and increments daily', () => {
      assert.equal(calculateCurrentCycleDay('2026-12-25', '2026-12-25'), 1)
      assert.equal(calculateCurrentCycleDay('2026-12-12', '2026-12-25'), 14)
    })

    it('returns null for missing, future, or invalid dates', () => {
      assert.equal(calculateCurrentCycleDay(null, '2026-12-25'), null)
      assert.equal(calculateCurrentCycleDay('2026-12-26', '2026-12-25'), null)
      assert.equal(calculateCurrentCycleDay('2026-02-29', '2026-12-25'), null)
      assert.equal(calculateCurrentCycleDay('2026-12-01', 'invalid'), null)
    })
  })

  describe('estimateNextPeriod & prediction window formula', () => {
    it('returns insufficient confidence with null dates when 0 periods exist', () => {
      const estimate = estimateNextPeriod([], [])

      assert.equal(estimate.confidence, 'insufficient')
      assert.equal(estimate.estimatedStartDate, null)
      assert.equal(estimate.windowStartDate, null)
      assert.equal(estimate.windowEndDate, null)
      assert.equal(estimate.windowBufferDays, null)
      assert.equal(estimate.usedFallbackDefault, false)
      assert.equal(estimate.disclaimer, CYCLE_PREDICTION_DISCLAIMER)
    })

    it('uses clearly labeled default fallback estimate when only 1 period exists', () => {
      const estimate = estimateNextPeriod([{ startDate: '2026-12-01' }], [])

      assert.equal(estimate.confidence, 'low')
      assert.equal(estimate.usedFallbackDefault, true)
      assert.equal(estimate.basedOnCycles, 0)
      assert.equal(estimate.variabilityDays, null)
      assert.equal(estimate.estimatedCycleLength, DEFAULT_FALLBACK_CYCLE_LENGTH)
      assert.equal(estimate.windowBufferDays, FALLBACK_WINDOW_BUFFER_DAYS)
      assert.equal(estimate.estimatedStartDate, '2026-12-29')
      // Exact window formula: estimatedStartDate ± windowBufferDays
      assert.equal(
        estimate.windowStartDate,
        addDays('2026-12-29', -FALLBACK_WINDOW_BUFFER_DAYS),
      )
      assert.equal(
        estimate.windowEndDate,
        addDays('2026-12-29', FALLBACK_WINDOW_BUFFER_DAYS),
      )
      assert.match(estimate.explanation, /default estimate/i)
      assert.match(estimate.explanation, /insufficient history/i)
      assert.match(estimate.explanation, /not a reliable prediction/i)
      assert.equal(estimate.disclaimer, CYCLE_PREDICTION_DISCLAIMER)
    })

    it('uses minimum ±3-day buffer and low confidence for 1–2 completed cycles', () => {
      const periods: PeriodRecord[] = [
        { startDate: '2026-11-01' },
        { startDate: '2026-11-30' },
      ]
      const cycles = calculateCycleIntervals(periods)
      const estimate = estimateNextPeriod(periods, cycles)

      assert.equal(estimate.confidence, 'low')
      assert.equal(estimate.usedFallbackDefault, false)
      assert.equal(estimate.basedOnCycles, 1)
      assert.equal(estimate.estimatedCycleLength, 29)
      assert.equal(estimate.variabilityDays, null)
      assert.equal(estimate.windowBufferDays, 3)
      assert.equal(estimate.estimatedStartDate, '2026-12-29')
      assert.equal(estimate.windowStartDate, '2026-12-26')
      assert.equal(estimate.windowEndDate, '2027-01-01')
    })

    it('computes exact estimated date ± variability buffer for 3–5 cycles (medium confidence)', () => {
      // Intervals: 28, 30, 32 -> mean = 30, pop std dev = sqrt((4+0+4)/3) ≈ 1.63 -> rounded = 2
      const periods: PeriodRecord[] = [
        { startDate: '2026-08-01' },
        { startDate: '2026-08-29' }, // +28
        { startDate: '2026-09-28' }, // +30
        { startDate: '2026-10-30' }, // +32
      ]
      const cycles = calculateCycleIntervals(periods)
      const estimate = estimateNextPeriod(periods, cycles)

      assert.equal(estimate.confidence, 'medium')
      assert.equal(estimate.basedOnCycles, 3)
      assert.equal(estimate.estimatedCycleLength, 30)
      assert.equal(estimate.variabilityDays, 2)
      assert.equal(estimate.windowBufferDays, 2)
      assert.equal(estimate.estimatedStartDate, '2026-11-29')
      assert.equal(estimate.windowStartDate, '2026-11-27')
      assert.equal(estimate.windowEndDate, '2026-12-01')
    })

    it('returns high (historical consistency only) for 6+ consistent cycles and enforces at least ±1 day buffer', () => {
      // 6 completed cycles all exactly 28 days -> variabilityDays = 0, buffer clamped to ±1
      const periods: PeriodRecord[] = [
        { startDate: '2026-06-01' },
        { startDate: '2026-06-29' },
        { startDate: '2026-07-27' },
        { startDate: '2026-08-24' },
        { startDate: '2026-09-21' },
        { startDate: '2026-10-19' },
        { startDate: '2026-11-16' },
      ]
      const cycles = calculateCycleIntervals(periods)
      const estimate = estimateNextPeriod(periods, cycles)

      assert.equal(estimate.confidence, 'high')
      assert.equal(estimate.basedOnCycles, 6)
      assert.equal(estimate.estimatedCycleLength, 28)
      assert.equal(estimate.variabilityDays, 0)
      assert.equal(estimate.windowBufferDays, 1)
      assert.equal(estimate.estimatedStartDate, '2026-12-14')
      assert.equal(estimate.windowStartDate, '2026-12-13')
      assert.equal(estimate.windowEndDate, '2026-12-15')
      assert.match(estimate.explanation, /historical consistency only/i)
    })

    it('lowers confidence to low and caps buffer at ±7 days when historical variability is high', () => {
      // Intervals: 22, 42, 24, 44, 26, 46 -> high spread (> 7)
      const periods: PeriodRecord[] = [
        { startDate: '2026-04-01' },
        { startDate: '2026-04-23' }, // +22
        { startDate: '2026-06-04' }, // +42
        { startDate: '2026-06-28' }, // +24
        { startDate: '2026-08-11' }, // +44
        { startDate: '2026-09-06' }, // +26
        { startDate: '2026-10-22' }, // +46
      ]
      const cycles = calculateCycleIntervals(periods)
      const estimate = estimateNextPeriod(periods, cycles)

      assert.equal(estimate.confidence, 'low')
      assert.equal(estimate.basedOnCycles, 6)
      assert.equal(estimate.estimatedCycleLength, 34)
      assert.ok((estimate.variabilityDays ?? 0) > 7)
      assert.equal(estimate.windowBufferDays, 7)
      assert.equal(estimate.estimatedStartDate, '2026-11-25')
      assert.equal(estimate.windowStartDate, '2026-11-18')
      assert.equal(estimate.windowEndDate, '2026-12-02')
    })

    it('distinguishes a preference fallback from the default fallback and keeps regularity honest', () => {
      const prefEstimate = estimateNextPeriod([{ startDate: '2026-12-01' }], [], {
        fallbackCycleLength: 31,
        fallbackSource: 'preference',
      })

      assert.equal(prefEstimate.fallbackSource, 'preference')
      assert.equal(prefEstimate.estimatedCycleLength, 31)
      assert.equal(prefEstimate.estimatedStartDate, '2027-01-01')
      assert.equal(prefEstimate.confidence, 'low')
      assert.match(prefEstimate.explanation, /preference/i)

      const regular6: PeriodRecord[] = [
        { startDate: '2026-06-01' },
        { startDate: '2026-06-29' },
        { startDate: '2026-07-27' },
        { startDate: '2026-08-24' },
        { startDate: '2026-09-21' },
        { startDate: '2026-10-19' },
        { startDate: '2026-11-16' },
      ]
      const cycles = calculateCycleIntervals(regular6)
      const capped = estimateNextPeriod(regular6, cycles, {
        regularity: 'often_irregular',
      })
      assert.equal(capped.confidence, 'low')
      assert.match(capped.explanation, /self-reported cycle regularity/i)
    })
  })

  describe('period episodes, overlap exclusion, and close-start review groups', () => {
    it('calculates inclusive episode duration and returns null without endDate', () => {
      assert.equal(
        calculatePeriodDuration({ startDate: '2026-12-20', endDate: '2026-12-25' }),
        6,
      )
      assert.equal(
        calculatePeriodDuration({ startDate: '2026-12-20', endDate: '2026-12-20' }),
        1,
      )
      assert.equal(calculatePeriodDuration({ startDate: '2026-12-20' }), null)
      assert.equal(
        calculatePeriodDuration({ startDate: '2026-12-25', endDate: '2026-12-20' }),
        null,
      )
    })

    it('detects overlapping episodes and excludes bogus intervals between them', () => {
      const a: PeriodRecord = { startDate: '2026-12-20', endDate: '2026-12-25' }
      const b: PeriodRecord = { startDate: '2026-12-24', endDate: '2026-12-26' }
      const c: PeriodRecord = { startDate: '2027-01-19', endDate: '2027-01-23' }

      assert.equal(episodesOverlap(a, b), true)
      assert.equal(episodesOverlap(a, c), false)

      const normalized = normalizePeriodRecords([a, b, c], {
        today: '2027-02-01',
      })
      assert.equal(normalized.issues.overlappingPeriods.length, 1)
      assert.deepEqual(normalized.issues.overlappingPeriods[0], {
        firstStartDate: '2026-12-20',
        secondStartDate: '2026-12-24',
      })

      const intervals = calculateCycleIntervals(normalized.validPeriods)
      assert.deepEqual(intervals, [
        { startDate: '2026-12-20', nextStartDate: '2027-01-19', lengthDays: 30 },
      ])
    })

    it('groups closely spaced start dates as non-destructive review suggestions', () => {
      const periods: PeriodRecord[] = [
        { startDate: '2026-11-20', endDate: '2026-11-24' },
        { startDate: '2026-12-20' },
        { startDate: '2026-12-24' },
        { startDate: '2026-12-25' },
      ]

      const groups = findCloseStartGroups(periods, 10)
      assert.deepEqual(groups, [
        {
          startDates: ['2026-12-20', '2026-12-24', '2026-12-25'],
          suggestedStartDate: '2026-12-20',
          suggestedEndDate: '2026-12-25',
        },
      ])
    })
  })

  describe('calculateCycleSummary', () => {
    it('returns a complete summary including issues, cycle day, and disclaimer', () => {
      const records: PeriodRecord[] = [
        { startDate: '2026-10-01' },
        { startDate: '2026-10-29' },
        { startDate: '2026-11-26' },
        { startDate: '2026-11-26' }, // duplicate
        { startDate: '2026-02-29' }, // invalid
      ]

      const summary = calculateCycleSummary(records, '2026-12-09')

      assert.equal(summary.validPeriods.length, 3)
      assert.equal(summary.cycles.length, 2)
      assert.equal(summary.averageCycleLength, 28)
      assert.equal(summary.latestPeriodStartDate, '2026-11-26')
      assert.equal(summary.currentCycleDay, 14)
      assert.equal(summary.nextPeriodEstimate.estimatedStartDate, '2026-12-24')
      assert.equal(summary.nextPeriodEstimate.windowStartDate, '2026-12-21')
      assert.equal(summary.nextPeriodEstimate.windowEndDate, '2026-12-27')
      assert.deepEqual(summary.issues.duplicateStartDates, ['2026-11-26'])
      assert.equal(summary.issues.invalidRecords.length, 1)
      assert.equal(summary.disclaimer, CYCLE_PREDICTION_DISCLAIMER)
      assert.equal(summary.ovulationEstimate.estimatedOvulationDate, '2026-12-10')
      assert.equal(summary.ovulationEstimate.fertileWindowStartDate, '2026-12-05')
      assert.equal(summary.ovulationEstimate.fertileWindowEndDate, '2026-12-10')
      assert.equal(
        summary.ovulationEstimate.disclaimer,
        OVULATION_ESTIMATE_DISCLAIMER,
      )
    })
  })

  describe('estimateOvulation', () => {
    it('returns null dates and insufficient confidence when 0 periods exist', () => {
      const next = estimateNextPeriod([], [])
      const ov = estimateOvulation(next)

      assert.equal(ov.confidence, 'insufficient')
      assert.equal(ov.estimatedOvulationDate, null)
      assert.equal(ov.fertileWindowStartDate, null)
      assert.equal(ov.fertileWindowEndDate, null)
      assert.equal(ov.disclaimer, OVULATION_ESTIMATE_DISCLAIMER)
    })

    it('clearly labels default and preference fallbacks as low-confidence estimates', () => {
      const defNext = estimateNextPeriod([{ startDate: '2026-12-01' }], [])
      const defOv = estimateOvulation(defNext)
      assert.equal(defOv.fallbackSource, 'default')
      assert.equal(defOv.confidence, 'low')
      assert.equal(defOv.estimatedOvulationDate, '2026-12-15')
      assert.equal(defOv.fertileWindowStartDate, '2026-12-10')
      assert.equal(defOv.fertileWindowEndDate, '2026-12-15')
      assert.match(defOv.explanation, /not confirmed/i)

      const prefNext = estimateNextPeriod([{ startDate: '2026-12-01' }], [], {
        fallbackCycleLength: 32,
        fallbackSource: 'preference',
      })
      const prefOv = estimateOvulation(prefNext)
      assert.equal(prefOv.fallbackSource, 'preference')
      assert.equal(prefOv.estimatedOvulationDate, '2026-12-19')
      assert.match(prefOv.explanation, /preference/i)
    })

    it('returns null when estimated cycle length is shorter than 15 days', () => {
      const next = estimateNextPeriod([{ startDate: '2026-12-01' }], [], {
        fallbackCycleLength: 14,
        fallbackSource: 'preference',
      })
      const ov = estimateOvulation(next)
      assert.equal(ov.estimatedOvulationDate, null)
      assert.equal(ov.confidence, 'low')
    })

    it('states historical consistency is not proof of ovulation for 6+ consistent cycles', () => {
      const regular6: PeriodRecord[] = [
        { startDate: '2026-06-01' },
        { startDate: '2026-06-29' },
        { startDate: '2026-07-27' },
        { startDate: '2026-08-24' },
        { startDate: '2026-09-21' },
        { startDate: '2026-10-19' },
        { startDate: '2026-11-16' },
      ]
      const cycles = calculateCycleIntervals(regular6)
      const next = estimateNextPeriod(regular6, cycles)
      const ov = estimateOvulation(next)

      assert.equal(ov.confidence, 'high')
      assert.match(ov.explanation, /not proof of ovulation/i)
      assert.equal(ov.disclaimer, OVULATION_ESTIMATE_DISCLAIMER)
    })
  })
})
