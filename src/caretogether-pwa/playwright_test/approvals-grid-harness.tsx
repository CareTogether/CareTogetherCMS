import { createRoot } from 'react-dom/client';
import { useState } from 'react';
import { ApprovalsDataGridV2 } from '../src/Approvals/ApprovalsDataGridV2';
import type { ApprovalLedgerRow } from '../src/Approvals/approvalLedgerViewModel';

const member = {
  scope: 'person' as const,
  id: 'member',
  label: 'A long member name for a narrow approval ledger',
};

const rows: ApprovalLedgerRow[] = [
  {
    id: 'first',
    status: 'expired',
    requirementName:
      'Background check with a long requirement label that wraps',
    validUntil: new Date('2025-02-01T00:00:00Z'),
  },
  {
    id: 'second',
    status: 'missing',
    requirementName: 'Orientation',
  },
].map((row) => ({
  ...row,
  status: row.status as ApprovalLedgerRow['status'],
  appliesTo: [member],
  neededForRoles: [],
  neededForRoleLabels: [],
  linkedDocumentIds: [],
  noteIds: [],
  notes: [],
  occurrences: [],
}));

export function Harness() {
  const [opened, setOpened] = useState('');
  return (
    <>
      <output>{opened}</output>
      <ApprovalsDataGridV2
        groupByMember
        rows={rows}
        onRowClick={(row) => setOpened(row.id)}
      />
    </>
  );
}

createRoot(document.getElementById('root')!).render(<Harness />);
