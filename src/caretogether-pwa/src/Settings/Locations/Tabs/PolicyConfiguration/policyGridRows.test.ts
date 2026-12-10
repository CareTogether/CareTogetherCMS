import { describe, expect, it } from 'vitest';
import { changedGridRows, sameGridRowIds } from './policyGridRows';

type Row = { id: string; value: number };
const row = (id: string, value = 0): Row => ({ id, value });
const sameValue = (left: Row, right: Row) => left.value === right.value;

describe('sameGridRowIds', () => {
  it('matches rows with the same ids in the same order', () => {
    expect(sameGridRowIds([row('a'), row('b')], [row('a', 1), row('b')])).toBe(
      true
    );
  });

  it('tells added, removed or reordered rows apart', () => {
    const rows = [row('a'), row('b')];
    expect(sameGridRowIds(rows, rows.slice(1))).toBe(false);
    expect(sameGridRowIds(rows, [...rows].reverse())).toBe(false);
  });
});

describe('changedGridRows', () => {
  it('returns only rows that differ from what the grid shows', () => {
    const shown = new Map([
      ['a', row('a', 1)],
      ['b', row('b', 2)],
    ]);
    const next = [row('a', 1), row('b', 3), row('c')];

    expect(
      changedGridRows(next, (id) => shown.get(id as string), sameValue)
    ).toEqual([row('b', 3), row('c')]);
  });
});
