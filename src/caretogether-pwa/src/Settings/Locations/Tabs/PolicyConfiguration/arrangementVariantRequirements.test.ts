import assert from 'node:assert/strict';
import { test } from 'vitest';
import type { RecurrencePolicy } from '../../../../GeneratedClient.ts';
import {
  recurrenceDelayLabel,
  variantScheduleSummary,
} from './arrangementVariantRequirements.ts';

const schedule = (data: object) => ({ toJSON: () => data }) as RecurrencePolicy;

test('stage summaries preserve timing, limits and placement scope', () => {
  const data = {
    discriminator: 'DurationStagesPerChildLocationRecurrencePolicy',
    stages: [
      { delay: '0.12:30:00', maxOccurrences: 2 },
      { delay: '14.00:00:00', maxOccurrences: null },
    ],
  };
  const before = JSON.stringify(data);
  const lines = variantScheduleSummary(schedule(data));
  assert.equal(lines[0], 'Repeats while the child is with the family');
  assert.equal(lines[1], 'Stage 1: 2 times, every 12 hours, 30 minutes');
  assert.equal(lines[2], 'Stage 2: every 14 days until the arrangement ends');
  assert.equal(JSON.stringify(data), before);
});

test('summaries cover one-time, occurrence-based, missing and unrecognized schedules accurately', () => {
  assert.deepEqual(
    variantScheduleSummary(
      schedule({
        discriminator: 'OneTimeRecurrencePolicy',
        delay: '2.00:00:00',
      })
    ),
    ['Once, due 2 days after the start']
  );
  assert.deepEqual(
    variantScheduleSummary(
      schedule({
        discriminator: 'ChildCareOccurrenceBasedRecurrencePolicy',
        frequency: 3,
        initialSkipCount: 1,
        positive: false,
        delay: '00:02:00',
      })
    ),
    [
      'When a child care stay starts',
      'Due within 2 minutes of the start of stays 1, 3, 4, 6 and so on',
    ]
  );
  assert.deepEqual(
    variantScheduleSummary(
      schedule({
        discriminator: 'DurationStagesRecurrencePolicy',
        stages: [{ delay: '7.00:00:00', maxOccurrences: null }],
      })
    ),
    [
      'Repeats during the arrangement',
      'Every 7 days until the arrangement ends',
    ]
  );
  assert.deepEqual(
    variantScheduleSummary(
      schedule({ discriminator: 'OneTimeRecurrencePolicy' })
    ),
    ['Once, no deadline']
  );
  assert.deepEqual(variantScheduleSummary(), ['No schedule configured']);
  assert.match(
    variantScheduleSummary(schedule({ discriminator: 'Unknown' }))[0],
    /cannot be summarized/
  );
  assert.equal(recurrenceDelayLabel('00:00:00.1234567'), '00:00:00.1234567');
});
