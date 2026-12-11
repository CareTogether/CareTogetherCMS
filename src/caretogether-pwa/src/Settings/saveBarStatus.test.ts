import assert from 'node:assert/strict';
import { test } from 'vitest';
import { saveBarStatus } from './saveBarStatus.ts';

test('only a page with changes says there are unsaved changes', () => {
  assert.deepEqual(saveBarStatus({ dirty: false, saving: false }), {
    kind: 'clean',
    text: '',
  });
  assert.deepEqual(saveBarStatus({ dirty: true, saving: false }), {
    kind: 'draft',
    text: 'There are unsaved changes',
  });
});

test('success is explicit and cannot replace editing, pending changes or errors', () => {
  assert.deepEqual(
    saveBarStatus({ dirty: false, saving: false, saved: true }),
    { kind: 'saved', text: 'Changes saved successfully' }
  );
  assert.equal(
    saveBarStatus({ dirty: true, saving: false, saved: true }).kind,
    'draft'
  );
  assert.equal(
    saveBarStatus({
      dirty: false,
      saving: false,
      editing: true,
      saved: true,
    }).kind,
    'editing'
  );
  assert.equal(
    saveBarStatus({ dirty: false, saving: true, saved: true }).kind,
    'saving'
  );
  assert.equal(
    saveBarStatus({
      dirty: false,
      saving: false,
      saved: true,
      error: 'Failed',
    }).kind,
    'error'
  );
});

test('active edits and saving never claim that all changes are saved', () => {
  assert.deepEqual(
    saveBarStatus({ dirty: false, editing: true, saving: false }),
    { kind: 'editing', text: 'Cell edit in progress' }
  );
  assert.deepEqual(
    saveBarStatus({ dirty: true, editing: true, saving: false }),
    { kind: 'editing', text: 'Cell edit in progress' }
  );
  assert.deepEqual(
    saveBarStatus({ dirty: false, editing: true, saving: true }),
    { kind: 'saving', text: 'Saving…' }
  );
});

test('errors remain distinct from ordinary pending drafts', () => {
  assert.deepEqual(
    saveBarStatus({ dirty: true, saving: false, error: 'Failed' }),
    { kind: 'error', text: 'There are unsaved changes' }
  );
  assert.deepEqual(
    saveBarStatus({ dirty: false, saving: false, error: 'Failed' }),
    { kind: 'error', text: 'Changes could not be saved' }
  );
});
