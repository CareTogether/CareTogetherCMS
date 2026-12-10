import type { GridColDef } from '@mui/x-data-grid-premium';
import type { CustomField } from '../GeneratedClient';
import type { ReferralBrowserRowV2 } from './referralBrowserTypes';

// Identifies the data the grid reports on. A new key starts a new grid session, so a
// Pivot or chart built before never outlives the rows or fields it was built from.
export function referralsGridSessionKey({
  rows,
  customFields,
  columns,
}: {
  rows: ReferralBrowserRowV2[];
  customFields: CustomField[];
  columns: GridColDef<ReferralBrowserRowV2>[];
}) {
  return JSON.stringify([
    rows.length === 0,
    customFields.map(({ name, type, validValues }) => [
      name,
      type,
      validValues,
    ]),
    columns.map(({ field, type, pivotable, chartable }) => [
      field,
      type,
      pivotable,
      chartable,
    ]),
  ]);
}
