import { expect, test } from '@playwright/test';
import type {
  GridColDef,
  GridMultiSelectColDef,
  GridSingleSelectColDef,
} from '@mui/x-data-grid-premium';
import {
  CombinedFamilyInfo,
  Community,
  RoleApprovalStatus,
} from '../src/GeneratedClient';
import { roleFilterValues } from '../src/Volunteers/roleFilterValues';
import { buildVolunteersGridColumns } from '../src/Volunteers/volunteersGridColumns';
import type { VolunteerBrowserRowV2 } from '../src/Volunteers/useVolunteersBrowserViewModel';
import { organizationNamesByFamilyId } from '../src/Volunteers/volunteerOrganizationModel';
import { getFamilyCounty } from '../src/Utilities/getFamilyCounty';

const testRole = 'Family Coach';
const roleStatusField = `roleStatus:${testRole}`;

function row(
  id: string,
  statuses: string[],
  county: string | null = null,
  organizationNames: string[] = []
): VolunteerBrowserRowV2 {
  return {
    arrangementAssignmentValues: {},
    county,
    family: `Family ${id}`,
    familyCustomFieldValues: {},
    familyLastName: id,
    id,
    familyId: id,
    rowKind: 'family',
    personName: '',
    treePath: [`family:${id}`],
    missingRequirementGroups: [],
    organizationNames,
    primaryContact: '',
    requirementFilterValues: ['__complete__'],
    roleFilterValues: [],
    roleStatusValues: { [testRole]: statuses },
    roles: { familyRoles: [], individualRoles: [] },
    searchableText: '',
    sourceFamily: new CombinedFamilyInfo(),
    userRoles: [],
    volunteerFamilyCount: 1,
    volunteerCustomFieldValues: {},
  };
}

function isSingleSelectColumn(
  column: GridColDef<VolunteerBrowserRowV2>
): column is GridSingleSelectColDef<VolunteerBrowserRowV2, string | null> {
  return column.type === 'singleSelect';
}

function countyColumn(
  rows: VolunteerBrowserRowV2[]
): GridSingleSelectColDef<VolunteerBrowserRowV2, string | null> {
  const column = buildVolunteersGridColumns({
    arrangementTypes: [],
    familyCustomFields: [],
    roleNames: [],
    rows,
    volunteerCustomFields: [],
  }).find((item) => item.field === 'county');

  if (!column || !isSingleSelectColumn(column)) {
    throw new Error('County single-select column was not found.');
  }

  return column;
}

function isMultiSelectColumn(
  column: GridColDef<VolunteerBrowserRowV2>
): column is GridMultiSelectColDef<VolunteerBrowserRowV2> {
  return column.type === 'multiSelect';
}

function roleStatusColumns(roleNames: string[]) {
  return buildVolunteersGridColumns({
    arrangementTypes: [],
    familyCustomFields: [],
    roleNames,
    rows: [],
    volunteerCustomFields: [],
  });
}

function statusColumn(): GridMultiSelectColDef<VolunteerBrowserRowV2> {
  const column = roleStatusColumns([testRole, 'Not Applied']).find(
    (item) => item.field === roleStatusField
  );

  if (!column) {
    throw new Error('Status column was not found.');
  }

  if (!isMultiSelectColumn(column)) {
    throw new Error('Expected Status to be a multiSelect column.');
  }

  return column;
}

function organizationColumn(
  rows: VolunteerBrowserRowV2[]
): GridMultiSelectColDef<VolunteerBrowserRowV2> {
  const column = buildVolunteersGridColumns({
    arrangementTypes: [],
    familyCustomFields: [],
    roleNames: [],
    rows,
    volunteerCustomFields: [],
  }).find((item) => item.field === 'organizationNames');

  if (!column || !isMultiSelectColumn(column)) {
    throw new Error('Organization multi-select column was not found.');
  }

  return column;
}

test('Per-role Status filters native multi-value approval statuses', () => {
  const approvedStatus = String(RoleApprovalStatus.Approved);
  const approved = row('approved', [approvedStatus]);
  const prospectiveAndApproved = row('prospective-approved', [
    String(RoleApprovalStatus.Prospective),
    approvedStatus,
  ]);
  const expired = row('expired', [String(RoleApprovalStatus.Expired)]);
  expired.roleStatusValues['Host Family'] = [approvedStatus];
  const column = statusColumn();
  const contains = column.filterOperators?.find(
    (operator) => operator.value === 'contains'
  );

  if (!contains) throw new Error('Status contains operator was not found.');

  const applyFilter = contains.getApplyFilterFn(
    { field: roleStatusField, operator: 'contains', value: [approvedStatus] },
    column
  );

  if (!applyFilter) throw new Error('Status filter function was not created.');

  if (!Array.isArray(column.valueOptions)) {
    throw new Error('Status value options were not configured.');
  }

  expect(column.valueOptions).toContainEqual({
    label: 'Approved',
    value: approvedStatus,
  });
  const getValue = column.valueGetter;
  if (!getValue)
    throw new Error('Role status value getter was not configured.');
  for (const candidate of [
    approved,
    prospectiveAndApproved,
    expired,
    row('missing', []),
  ]) {
    const value = getValue(undefined as never, candidate, column, null!);
    expect(applyFilter(value, candidate, column, null!)).toBe(
      candidate === approved || candidate === prospectiveAndApproved
    );
  }
});

test('Status columns are generated only for configured approval roles', () => {
  expect(roleStatusColumns([]).map(({ field }) => field)).not.toContain(
    'status'
  );
  expect(
    roleStatusColumns([testRole, 'Not Applied'])
      .filter(({ field }) => field.startsWith('roleStatus:'))
      .map(({ field }) => field)
  ).toEqual([roleStatusField]);
  const column = statusColumn();

  expect(column.filterable).not.toBe(false);
  expect(column.sortable).toBe(false);
  expect(column.aggregable).toBe(false);
  expect(column.pivotable).toBe(false);
  expect(column.chartable).toBe(false);
  expect(column.getApplyQuickFilterFn).toBeDefined();
});

test('Organization uses community membership names as a native multi-select filter', () => {
  const church = row('church', [], null, ['Downtown Church']);
  const twoChurches = row('two-churches', [], null, [
    'Downtown Church',
    'Northside Church',
  ]);
  const column = organizationColumn([church, twoChurches]);

  expect(column.valueOptions).toEqual(['Downtown Church', 'Northside Church']);
  expect(
    column.valueGetter?.(undefined as never, twoChurches, column, null!)
  ).toEqual(['Downtown Church', 'Northside Church']);
  expect(column.filterOperators?.map((operator) => operator.value)).toEqual(
    expect.arrayContaining(['contains', 'isEmpty', 'isNotEmpty'])
  );
});

test('Organization names are derived from member family IDs', () => {
  const downtownChurch = new Community();
  downtownChurch.name = 'Downtown Church';
  downtownChurch.memberFamilies = ['family-1', 'family-2'];
  const northsideChurch = new Community();
  northsideChurch.name = 'Northside Church';
  northsideChurch.memberFamilies = ['family-1'];

  expect(
    organizationNamesByFamilyId([downtownChurch, northsideChurch])
  ).toEqual(
    new Map([
      ['family-1', ['Downtown Church', 'Northside Church']],
      ['family-2', ['Downtown Church']],
    ])
  );
});

test('County uses the native single-select filter with safe missing values', () => {
  const wakeCounty = row('wake', [], 'Wake');
  const durhamCounty = row('durham', [], 'Durham');
  const missingCounty = row('missing', []);
  const column = countyColumn([wakeCounty, durhamCounty, missingCounty]);
  const isOperator = column.filterOperators?.find(
    (operator) => operator.value === 'is'
  );

  if (!isOperator) throw new Error('County is operator was not found.');

  const matchesWake = isOperator.getApplyFilterFn(
    { field: 'county', operator: 'is', value: 'Wake' },
    column
  );

  if (!matchesWake) throw new Error('County filter function was not created.');

  expect(column.type).toBe('singleSelect');
  expect(column.valueOptions).toEqual(['Durham', 'Wake']);
  expect(column.filterable).not.toBe(false);
  expect(column.pivotable).toBe(true);
  expect(column.chartable).toBe(false);
  expect(column.aggregable).toBe(false);
  expect(column.getApplyQuickFilterFn).toBeDefined();
  expect(column.valueFormatter).toBeDefined();
});

test('County resolves from the volunteer family primary contact current address', () => {
  const family = CombinedFamilyInfo.fromJS({
    family: {
      id: 'family-1',
      primaryFamilyContactPersonId: 'person-1',
      adults: [
        {
          item1: {
            id: 'person-1',
            firstName: 'Leia',
            lastName: 'Organa',
            currentAddressId: 'current-address',
            addresses: [
              { id: 'former-address', county: 'Durham' },
              { id: 'current-address', county: 'Wake' },
            ],
          },
        },
      ],
    },
    volunteerFamilyInfo: {
      familyRoleApprovals: {},
      individualVolunteers: {},
      assignments: [],
      completedCustomFields: [],
    },
  });

  expect(getFamilyCounty(family)).toBe('Wake');
});

test('Role filter values ignore un-applied role entries', () => {
  const family = CombinedFamilyInfo.fromJS({
    volunteerFamilyInfo: {
      familyRoleApprovals: {
        'Family Coach': { currentStatus: 2 },
        'Host Family': { currentStatus: null },
      },
      individualVolunteers: {
        adult: {
          approvalStatusByRole: {
            'Family Friend': { currentStatus: null },
          },
        },
      },
    },
  });

  expect(roleFilterValues(family)).toEqual(['Family Coach']);
});

test('Role filter values expose Not Applied when no roles are current', () => {
  const family = CombinedFamilyInfo.fromJS({
    volunteerFamilyInfo: {
      familyRoleApprovals: {
        'Host Family': { currentStatus: null },
      },
    },
  });

  expect(roleFilterValues(family)).toEqual(['Not Applied']);
});
