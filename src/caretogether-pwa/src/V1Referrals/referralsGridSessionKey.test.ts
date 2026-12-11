import assert from 'node:assert/strict';
import { test } from 'vitest';
import { CustomField, CustomFieldType } from '../GeneratedClient';
import type { ReferralBrowserRowV2 } from './referralBrowserTypes';
import { referralsGridSessionKey } from './referralsGridSessionKey';

const row = { id: 'referral' } as ReferralBrowserRowV2;
const program = new CustomField({
  name: 'Program',
  type: CustomFieldType.String,
  validValues: ['A'],
});
const columns = [{ field: 'title' }, { field: 'referralCustomField:Program' }];
const base = { rows: [row], customFields: [program], columns };

test('keeps the grid session when rows change but the user still sees some', () => {
  assert.equal(
    referralsGridSessionKey({ ...base, rows: [row, row] }),
    referralsGridSessionKey(base)
  );
});

test('resets the grid session when the user loses access to every row', () => {
  assert.notEqual(
    referralsGridSessionKey({ ...base, rows: [] }),
    referralsGridSessionKey(base)
  );
});

test('resets the grid session when a custom field is removed or its values change', () => {
  assert.notEqual(
    referralsGridSessionKey({
      ...base,
      customFields: [],
      columns: columns.slice(0, 1),
    }),
    referralsGridSessionKey(base)
  );
  assert.notEqual(
    referralsGridSessionKey({
      ...base,
      customFields: [
        new CustomField({
          name: 'Program',
          type: CustomFieldType.String,
          validValues: ['A', 'B'],
        }),
      ],
    }),
    referralsGridSessionKey(base)
  );
});
