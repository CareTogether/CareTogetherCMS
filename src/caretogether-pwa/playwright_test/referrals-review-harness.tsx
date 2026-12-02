import { createRoot } from 'react-dom/client';
import { useState } from 'react';
import { ReferralsDataGridV2 } from '../src/V1Referrals/ReferralsDataGridV2';
import { CustomField, CustomFieldType } from '../src/GeneratedClient';
import type { ReferralBrowserRowV2 } from '../src/V1Referrals/referralBrowserTypes';

const rows: ReferralBrowserRowV2[] = ['OPEN', 'CLOSED', 'OPEN'].map(
  (status, index) => ({
    id: String(index),
    referralCount: 1,
    title: `Referral ${index}`,
    status: status as ReferralBrowserRowV2['status'],
    openedAtUtc: new Date('2026-01-01'),
    acceptedAtUtc: null,
    closedAtUtc: null,
    clientFamilyName: index === 2 ? null : 'Same family',
    county: 'North',
    comments: 'Full comment',
    searchableText: `Referral ${index}\nSame family\nFull comment`,
    assignmentNamesByRole: {},
    assignmentPersonIdsByRole: {},
    customFieldValues: { Program: 'A' },
  })
);

const listRows = rows.map((row) => ({
  ...row,
  title:
    row.id === '2'
      ? 'Referral 2 with a long title that should wrap across multiple lines on a narrow screen'
      : row.title,
  customFieldValues: { Program: row.id === '1' ? 'B' : 'A' },
}));

export function Harness() {
  const [empty, setEmpty] = useState(false);
  const [configured, setConfigured] = useState(true);
  const [navigated, setNavigated] = useState('');
  const listFixture = window.location.hash === '#list';
  return (
    <>
      <button onClick={() => setEmpty((value) => !value)}>
        Toggle authorized rows
      </button>
      <button onClick={() => setConfigured((value) => !value)}>
        Toggle configuration
      </button>
      <output>{navigated}</output>
      <div style={{ height: 600, width: '100%' }}>
        <ReferralsDataGridV2
          rows={empty ? [] : listFixture ? listRows : rows}
          counties={['North']}
          customFields={
            configured
              ? [
                  new CustomField({
                    name: 'Program',
                    type: CustomFieldType.String,
                    validValues: listFixture ? ['A', 'B'] : ['A'],
                  }),
                ]
              : []
          }
          onRowClick={(row) => setNavigated(row.id)}
        />
      </div>
    </>
  );
}

createRoot(document.getElementById('root')!).render(<Harness />);
