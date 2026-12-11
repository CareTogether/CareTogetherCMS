import assert from 'node:assert/strict';
import { test } from 'vitest';
import {
  assignmentPersonIds,
  canReconcileAssignmentPeople,
  saveCaseAssignmentChanges,
  trackAssignmentSnapshots,
} from './familyCaseAssignmentDraft.ts';
import type { FunctionAssignmentChange } from '../FunctionAssignments/functionAssignmentModel.ts';

const role = 'Case Manager';
const remove: FunctionAssignmentChange = {
  kind: 'unassign',
  personId: 'original',
  assignmentRole: role,
};
const replace: FunctionAssignmentChange = {
  kind: 'assign',
  personId: 'replacement',
  assignmentRole: role,
};

test('keeps acknowledged progress and accepts the observed result of an ambiguous failure', async () => {
  const operations: FunctionAssignmentChange[] = [];
  const result = await saveCaseAssignmentChanges(
    [remove, replace],
    ['original'],
    () => true,
    async (change) => {
      operations.push(change);
      if (change.kind === 'assign') throw new Error('Failed request');
    },
    trackAssignmentSnapshots(['original'], ['original'])
  );
  assert.deepEqual(operations, [remove, replace]);
  assert.deepEqual(result, {
    status: 'failed',
    acknowledged: [],
    attempted: ['replacement'],
  });
  assert.equal(canReconcileAssignmentPeople([], [], ['replacement']), true);
  assert.equal(
    canReconcileAssignmentPeople(['replacement'], [], ['replacement']),
    true
  );
  assert.equal(
    canReconcileAssignmentPeople(['other'], [], ['replacement']),
    false
  );
  assert.equal(
    canReconcileAssignmentPeople(['original'], [], ['replacement']),
    false
  );
});

test('stops later commands after the editor loses its case or permission', async () => {
  let maySubmit = true;
  const operations: FunctionAssignmentChange[] = [];
  const result = await saveCaseAssignmentChanges(
    [remove, replace],
    ['original'],
    () => maySubmit,
    async (change) => {
      operations.push(change);
      maySubmit = false;
    },
    trackAssignmentSnapshots(['original'], ['original'])
  );
  assert.deepEqual(operations, [remove]);
  assert.deepEqual(result, { status: 'interrupted', acknowledged: [] });
});

test('normalizes reference refreshes that do not change assigned people', () => {
  const current = assignmentPersonIds([
    { personId: 'b' },
    { personId: 'a' },
    { personId: 'b' },
  ]);
  assert.equal(canReconcileAssignmentPeople(current, ['a', 'b']), true);
});

test('reports conflict when the observed post-removal snapshot regresses', async () => {
  const snapshots = trackAssignmentSnapshots(['original'], ['original']);
  const operations: FunctionAssignmentChange[] = [];
  const result = await saveCaseAssignmentChanges(
    [remove, replace],
    ['original'],
    () => true,
    async (change) => {
      operations.push(change);
      snapshots.observe([]);
      assert.equal(snapshots.hasConflict(), false);
      snapshots.observe(['original']);
      snapshots.observe([]);
    },
    snapshots
  );

  assert.deepEqual(operations, [remove]);
  assert.deepEqual(result, { status: 'conflict', acknowledged: [] });
});

test('accepts normal replacement with or without a committed removal snapshot', async () => {
  for (const observeRemoval of [true, false]) {
    const snapshots = trackAssignmentSnapshots(['original'], ['original']);
    const operations: FunctionAssignmentChange[] = [];
    const result = await saveCaseAssignmentChanges(
      [remove, replace],
      ['original'],
      () => true,
      async (change) => {
        operations.push(change);
        if (change.kind === 'unassign') {
          snapshots.observe(['original']);
          if (observeRemoval) snapshots.observe([]);
        } else {
          snapshots.observe(['replacement']);
        }
      },
      snapshots
    );

    assert.deepEqual(operations, [remove, replace]);
    assert.deepEqual(result, {
      status: 'saved',
      acknowledged: ['replacement'],
    });
  }
});

test('accepts a stale pre-retry snapshot until the refreshed baseline is observed', async () => {
  const snapshots = trackAssignmentSnapshots(['original'], []);
  const operations: FunctionAssignmentChange[] = [];
  const result = await saveCaseAssignmentChanges(
    [replace],
    [],
    () => true,
    async (change) => {
      operations.push(change);
      snapshots.observe(['original']);
      snapshots.observe([]);
      snapshots.observe(['replacement']);
    },
    snapshots
  );

  assert.deepEqual(operations, [replace]);
  assert.deepEqual(result, { status: 'saved', acknowledged: ['replacement'] });
});
