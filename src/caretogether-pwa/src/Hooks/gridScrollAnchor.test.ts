import assert from 'node:assert/strict';
import { test } from 'vitest';
import { findScrollAnchor, scrollTopForAnchor } from './gridScrollAnchor';

const rowIds = ['a', 'b', 'c'];

test('keeps the same row at the top when row heights change', () => {
  const anchor = findScrollAnchor(rowIds, [0, 100, 250], 120);
  assert.deepEqual(anchor, { rowId: 'b', offset: 20 });
  assert.equal(scrollTopForAnchor(rowIds, [0, 72, 144], anchor!), 92);
});

test('follows the row when the order changes', () => {
  const anchor = { rowId: 'b', offset: 20 };
  assert.equal(scrollTopForAnchor(['c', 'a', 'b'], [0, 72, 144], anchor), 164);
});

test('has no anchor at the top or without rows', () => {
  assert.equal(findScrollAnchor(rowIds, [0, 100, 250], 0), undefined);
  assert.equal(findScrollAnchor([], [], 120), undefined);
});

test('has no position when the row is gone', () => {
  const anchor = { rowId: 'gone', offset: 20 };
  assert.equal(scrollTopForAnchor(rowIds, [0, 100, 250], anchor), undefined);
});
