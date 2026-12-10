import assert from 'node:assert/strict';
import { test } from 'vitest';
import {
  addMatrixStage,
  matrixChildCarePhrase,
  matrixChildCareStaysPreview,
  matrixStagePhrase,
} from './matrixSchedule.ts';

test('a stage reads as a phrase', () => {
  assert.equal(matrixStagePhrase('7.00:00:00', 3), '3 times, every 7 days');
  assert.equal(matrixStagePhrase('1.00:00:00', 1), 'once, after 1 day');
  assert.equal(
    matrixStagePhrase('1.00:00:00', null),
    'every day until the arrangement ends'
  );
  assert.equal(
    matrixStagePhrase('0.12:30:00', 2),
    '2 times, every 12 hours, 30 minutes'
  );
  assert.equal(matrixStagePhrase(undefined, ''), 'at an interval');
});

test('a child care schedule reads as a phrase', () => {
  assert.equal(
    matrixChildCarePhrase('1.00:00:00', 3, 0, true),
    'within 1 day of the start of stays 1, 4, 7, 10 and so on'
  );
  assert.equal(
    matrixChildCarePhrase('00:00:00', 1, 0, true),
    'on the first day of every stay'
  );
  assert.equal(matrixChildCarePhrase('1.00:00:00', 2, 5, true), undefined);
});

test('the child care preview lists the stays the schedule applies to', () => {
  assert.equal(matrixChildCareStaysPreview(1, 0, true), 'every stay');
  assert.equal(
    matrixChildCareStaysPreview(3, 1, true),
    'stays 2, 5, 8, 11 and so on'
  );
  assert.equal(
    matrixChildCareStaysPreview(3, 1, false),
    'stays 1, 3, 4, 6 and so on'
  );
});

test('the child care preview waits for a complete pattern', () => {
  assert.equal(matrixChildCareStaysPreview('', 0, true), undefined);
  assert.equal(matrixChildCareStaysPreview(2, 2, true), undefined);
});

test('a new stage goes last and the stages already set keep their values', () => {
  assert.deepEqual(
    addMatrixStage([{ delay: '3.00:00:00', maxOccurrences: null }]),
    [
      { delay: '3.00:00:00', maxOccurrences: 1 },
      { delay: '3.00:00:00', maxOccurrences: null },
    ]
  );
  assert.deepEqual(
    addMatrixStage([{ delay: '3.00:00:00', maxOccurrences: 2 }]),
    [
      { delay: '3.00:00:00', maxOccurrences: 2 },
      { delay: '3.00:00:00', maxOccurrences: 1 },
    ]
  );
  assert.deepEqual(addMatrixStage([]), [
    { delay: '1.00:00:00', maxOccurrences: 1 },
  ]);
});
