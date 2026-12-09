import assert from 'node:assert/strict';
import { test } from 'vitest';
import {
  compareMatrixPhaseSections,
  matrixPhaseSection,
  sortByMatrixPhaseSection,
} from './matrixPhaseSections.ts';

test('an action is in the section of its one phase', () => {
  assert.equal(
    matrixPhaseSection({
      status: 'single',
      phase: 'Monitoring',
      contributions: [],
    }),
    'Monitoring'
  );
});

test('actions without one clear phase get their own sections', () => {
  assert.equal(
    matrixPhaseSection({ status: 'conflict', contributions: [] }),
    'Conflicting phases'
  );
  assert.equal(
    matrixPhaseSection({ status: 'ambiguous', contributions: [] }),
    'Unclear phase'
  );
  assert.equal(
    matrixPhaseSection({ status: 'unused', contributions: [] }),
    'Not used'
  );
  assert.equal(matrixPhaseSection(undefined), 'Not used');
});

test('sections follow the arrangement phases, then the unclear ones', () => {
  assert.ok(compareMatrixPhaseSections('Setup', 'Monitoring') < 0);
  assert.ok(compareMatrixPhaseSections('Monitoring', 'Closeout') < 0);
  assert.ok(compareMatrixPhaseSections('Closeout', 'Conflicting phases') < 0);
  assert.ok(compareMatrixPhaseSections('Not used', 'Unknown') < 0);
});

test('rows are ordered by section and keep their order within one', () => {
  const rows = [
    { id: 'a', phase: 'Closeout' },
    { id: 'b', phase: 'Setup' },
    { id: 'c', phase: 'Monitoring' },
    { id: 'd', phase: 'Setup' },
  ];
  assert.deepEqual(
    sortByMatrixPhaseSection(rows).map((row) => row.id),
    ['b', 'd', 'c', 'a']
  );
});
