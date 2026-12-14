import assert from 'node:assert/strict';
import { test } from 'vitest';
import {
  dateOnlyAsLocalDate,
  formatDateOnly,
  isDateOnlyRangeCurrent,
  todayAsDateOnly,
} from './dateOnly.ts';

// The generated client parses "2026-12-08" this way.
const dateOnly = (value: string) => new Date(value);

test('formatDateOnly shows the calendar day sent by the API', () => {
  assert.equal(
    formatDateOnly(dateOnly('2026-12-08'), 'MMM d, yyyy'),
    'Dec 8, 2026'
  );
  assert.equal(formatDateOnly(dateOnly('2026-11-19'), 'M/d/yy'), '11/19/26');
});

test('dateOnlyAsLocalDate keeps the calendar day in the local time zone', () => {
  const local = dateOnlyAsLocalDate(dateOnly('2026-01-01'));

  assert.equal(local.getFullYear(), 2026);
  assert.equal(local.getMonth(), 0);
  assert.equal(local.getDate(), 1);
});

test('todayAsDateOnly uses the local calendar day', () => {
  const lateEvening = new Date(2026, 11, 8, 23, 30);

  assert.equal(
    todayAsDateOnly(lateEvening).getTime(),
    dateOnly('2026-12-08').getTime()
  );
});

test('isDateOnlyRangeCurrent includes the start and end days', () => {
  const evening = new Date(2026, 11, 8, 20, 0);

  assert.equal(
    isDateOnlyRangeCurrent({ start: dateOnly('2026-12-08') }, evening),
    true
  );
  assert.equal(
    isDateOnlyRangeCurrent(
      { start: dateOnly('2026-11-01'), end: dateOnly('2026-12-08') },
      evening
    ),
    true
  );
});

test('isDateOnlyRangeCurrent excludes ranges outside today', () => {
  const evening = new Date(2026, 11, 8, 20, 0);

  assert.equal(
    isDateOnlyRangeCurrent({ start: dateOnly('2026-12-09') }, evening),
    false
  );
  assert.equal(
    isDateOnlyRangeCurrent(
      { start: dateOnly('2026-11-01'), end: dateOnly('2026-12-07') },
      evening
    ),
    false
  );
  assert.equal(isDateOnlyRangeCurrent({}, evening), false);
});
