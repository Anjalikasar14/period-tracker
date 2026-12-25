import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  addDays,
  compareDateStrings,
  diffInDays,
  formatUtcMsToDateString,
  getTodayDateString,
  isValidDateString,
  parseDateToUtcMs,
} from '../dateUtils.js'

describe('dateUtils', () => {
  describe('isValidDateString', () => {
    it('accepts valid YYYY-MM-DD calendar dates including leap days', () => {
      assert.equal(isValidDateString('2026-12-25'), true)
      assert.equal(isValidDateString('2024-02-29'), true)
      assert.equal(isValidDateString('2028-02-29'), true)
      assert.equal(isValidDateString('2000-02-29'), true)
    })

    it('rejects malformed formats and non-string values', () => {
      assert.equal(isValidDateString('2026-1-5'), false)
      assert.equal(isValidDateString('2026/12/25'), false)
      assert.equal(isValidDateString('25-12-2026'), false)
      assert.equal(isValidDateString('2026-12-25T00:00:00Z'), false)
      assert.equal(isValidDateString(''), false)
      assert.equal(isValidDateString('not-a-date'), false)
      assert.equal(isValidDateString(null), false)
      assert.equal(isValidDateString(20261225), false)
    })

    it('rejects impossible calendar dates', () => {
      assert.equal(isValidDateString('2026-02-29'), false)
      assert.equal(isValidDateString('1900-02-29'), false)
      assert.equal(isValidDateString('2026-04-31'), false)
      assert.equal(isValidDateString('2026-13-01'), false)
      assert.equal(isValidDateString('2026-00-10'), false)
      assert.equal(isValidDateString('2026-01-00'), false)
      assert.equal(isValidDateString('2026-01-32'), false)
    })
  })

  describe('parseDateToUtcMs & formatUtcMsToDateString', () => {
    it('round-trips a calendar date cleanly at UTC midnight', () => {
      const ms = parseDateToUtcMs('2026-12-25')
      assert.equal(ms, Date.UTC(2026, 11, 25))
      assert.equal(formatUtcMsToDateString(ms), '2026-12-25')
    })

    it('throws RangeError for invalid date inputs', () => {
      assert.throws(() => parseDateToUtcMs('2026-02-29'), RangeError)
      assert.throws(() => formatUtcMsToDateString(Number.NaN), RangeError)
    })
  })

  describe('addDays', () => {
    it('adds and subtracts across month and year boundaries', () => {
      assert.equal(addDays('2026-12-30', 5), '2027-01-04')
      assert.equal(addDays('2027-01-02', -5), '2026-12-28')
      assert.equal(addDays('2026-12-25', 0), '2026-12-25')
    })

    it('handles leap-year and non-leap-year February accurately', () => {
      assert.equal(addDays('2024-02-28', 1), '2024-02-29')
      assert.equal(addDays('2024-02-28', 2), '2024-03-01')
      assert.equal(addDays('2026-02-28', 1), '2026-03-01')
    })

    it('rejects non-integer day offsets and invalid dates', () => {
      assert.throws(() => addDays('2026-12-25', 1.5), RangeError)
      assert.throws(() => addDays('2026-12-25', Number.NaN), RangeError)
      assert.throws(() => addDays('2026-04-31', 1), RangeError)
    })
  })

  describe('diffInDays', () => {
    it('computes exact signed whole-day differences', () => {
      assert.equal(diffInDays('2026-12-01', '2026-12-29'), 28)
      assert.equal(diffInDays('2026-12-29', '2026-12-01'), -28)
      assert.equal(diffInDays('2026-12-25', '2026-12-25'), 0)
    })

    it('stays exact across leap days and common DST transition dates', () => {
      // Leap day span
      assert.equal(diffInDays('2024-02-28', '2024-03-01'), 2)
      assert.equal(diffInDays('2026-02-28', '2026-03-01'), 1)
      // US/EU spring-forward & fall-back calendar dates
      assert.equal(diffInDays('2026-03-07', '2026-03-09'), 2)
      assert.equal(diffInDays('2026-11-01', '2026-11-02'), 1)
    })
  })

  describe('compareDateStrings', () => {
    it('orders calendar dates chronologically', () => {
      assert.equal(compareDateStrings('2026-11-30', '2026-12-01'), -1)
      assert.equal(compareDateStrings('2026-12-01', '2026-12-01'), 0)
      assert.equal(compareDateStrings('2027-01-01', '2026-12-31'), 1)
    })
  })

  describe('getTodayDateString', () => {
    it('formats a Date using local calendar components', () => {
      const localDate = new Date(2026, 0, 5, 0, 30, 0)
      assert.equal(getTodayDateString(localDate), '2026-01-05')
    })

    it('rejects invalid Date instances', () => {
      assert.throws(() => getTodayDateString(new Date('invalid')), RangeError)
    })
  })
})
