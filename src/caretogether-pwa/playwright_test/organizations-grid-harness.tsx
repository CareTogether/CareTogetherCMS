import { createRoot } from 'react-dom/client';
import { useEffect, useState } from 'react';
import type { GridFilterModel } from '@mui/x-data-grid-premium';
import { OrganizationsDataGrid } from '../src/Communities/CommunitiesList';
import { buildOrganizationsGridColumns } from '../src/Communities/organizationsGridColumns';
import type { OrganizationGridRow } from '../src/Communities/organizationsDataGridViewModel';

const rows: OrganizationGridRow[] = [
  {
    id: 'organization-alpha',
    name: 'Alpha Organization',
    description: 'Family support',
    categoryLabels: ['Housing'],
    memberFamilyCount: 2,
    organizationCount: 1,
    roleAssignmentCount: 1,
  },
  {
    id: 'organization-beta',
    name: 'Beta Organization',
    description: 'Community support',
    categoryLabels: ['Advocacy'],
    memberFamilyCount: 5,
    organizationCount: 1,
    roleAssignmentCount: 3,
  },
];

const columns = buildOrganizationsGridColumns({
  organizationCategoriesEnabled: true,
});

const displayedRows =
  window.location.hash === '#pagination'
    ? [
        ...rows,
        ...Array.from({ length: 25 }, (_, index) => ({
          ...rows[0],
          id: `organization-extra-${index}`,
          name: `Extra Organization ${String(index + 1).padStart(2, '0')}`,
        })),
      ]
    : rows;

export function Harness() {
  const [filterModel, setFilterModel] = useState<GridFilterModel>({
    items: [],
  });
  const [filterModelRestored, setFilterModelRestored] = useState(false);

  useEffect(() => {
    const savedQuickFilter = window.localStorage.getItem(
      'organizations-grid-quick-filter'
    );
    if (savedQuickFilter) {
      setFilterModel({ items: [], quickFilterValues: [savedQuickFilter] });
    }
    setFilterModelRestored(true);
  }, []);

  return (
    <div style={{ width: '100%' }}>
      <OrganizationsDataGrid
        columns={columns}
        filterModel={filterModel}
        filterModelRestored={filterModelRestored}
        onFilterModelChange={setFilterModel}
        onRowClick={(row) => {
          window.history.pushState(
            {},
            '',
            `/organizations/organization/${row.id}`
          );
        }}
        rows={displayedRows}
      />
    </div>
  );
}

createRoot(document.getElementById('root')!).render(<Harness />);
