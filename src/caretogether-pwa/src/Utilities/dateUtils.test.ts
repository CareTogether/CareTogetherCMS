import assert from 'node:assert/strict';
import { format } from 'date-fns';
import { test } from 'vitest';
import {
  convertUtcDateToLocalDate,
  formatUtcDateOnly,
  isDateOnlyRangeCurrent,
  todayAsDateOnly,
} from './dateUtils.tsx';

// The generated client parses DateOnly values such as "2026-12-08" this way.
const dateOnly = (value: string) => new Date(value);

test('date-only values keep the calendar day sent by the API', () => {
  assert.equal(
    format(convertUtcDateToLocalDate(dateOnly('2026-12-08')), 'MMM d, yyyy'),
    'Dec 8, 2026'
  );
  assert.equal(formatUtcDateOnly(dateOnly('2026-11-19')), '11/19/26');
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
