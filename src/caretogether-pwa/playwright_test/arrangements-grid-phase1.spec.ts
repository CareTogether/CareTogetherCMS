import { expect, test } from '@playwright/test';
import {
  Arrangement,
  ArrangementFunction,
  ArrangementPhase,
  ArrangementPolicy,
  ChildInvolvement,
  CombinedFamilyInfo,
  Family,
  FamilyRecordsAggregate,
  FunctionRequirement,
  Permission,
  RecordsAggregate,
  V1Case,
} from '../src/GeneratedClient';
import type { GridColDef } from '@mui/x-data-grid-premium';
import {
  ARRANGEMENTS_SEARCH_FIELD,
  arrangementsDefaultColumnVisibility,
  arrangementsInitialSortModel,
  buildArrangementsGridColumns,
  formatArrangementDate,
  isInternalArrangementsColumn,
  isOptionalArrangementsColumn,
} from '../src/V1Cases/Arrangements/arrangementsGridColumns';
import {
  arrangementFunctionFieldId,
  buildArrangementRowsV2,
  type ArrangementBrowserRowV2,
} from '../src/V1Cases/Arrangements/arrangementViewModel';
import { ATLANTIS_LOCATION_ID, ATLANTIS_ROUTE } from './support/constants';
import { test as appTest } from './support/fixtures';

appTest(
  'Arrangements preserves grid state and read-only navigation in List View',
  async ({ page }) => {
    const familyId = '11111111-1111-1111-1111-111111111111';
    const familyPath = `${ATLANTIS_ROUTE}families/${familyId}`;
    const fixtureType = 'ZZZ Arrangement Fixture';
    await page.route('**/api/**', (route) =>
      ['GET', 'OPTIONS'].includes(route.request().method())
        ? route.fallback()
        : route.abort()
    );
    await page.route(`**/${ATLANTIS_LOCATION_ID}/Records`, async (route) => {
      const response = await route.fetch();
      const records: RecordsAggregate[] = (await response.json()).map(
        RecordsAggregate.fromJS
      );
      const record = records.find(
        (candidate): candidate is FamilyRecordsAggregate =>
          candidate instanceof FamilyRecordsAggregate &&
          candidate.family?.family?.id === familyId
      );
      const family = record?.family;
      const openCase = family?.partneringFamilyInfo?.openV1Case;
      const arrangement = openCase?.arrangements?.[0];
      if (!family || !openCase || !arrangement) {
        throw new Error('Seeded arrangement is missing');
      }
      family.userPermissions = (family.userPermissions ?? []).filter(
        (permission) =>
          permission !== Permission.CreateArrangement &&
          permission !== Permission.EditArrangement &&
          permission !== Permission.DeleteArrangement
      );
      openCase.arrangements = [
        arrangement,
        new Arrangement({
          ...arrangement,
          id: '11111111-0000-0000-0000-000000000003',
          arrangementType: fixtureType,
        }),
      ];
      await route.fulfill({ response, json: records });
    });

    await page.setViewportSize({ width: 599, height: 850 });
    await page.goto(familyPath);
    await page.getByRole('combobox', { name: 'Section' }).click();
    await page.getByRole('option', { name: /^Arrangements/ }).click();
    const view = page.getByRole('group', { name: 'Arrangement view' });
    const list = view.getByRole('button', { name: 'List' });
    const table = view.getByRole('button', { name: 'Grid' });
    const grid = page.getByRole('grid');
    const typeHeader = grid.getByRole('columnheader', {
      name: /^Type(?: Sort)?$/,
    });
    await expect(list).toHaveAttribute('aria-pressed', 'true');
    await expect(typeHeader).toHaveCount(0);
    await page.setViewportSize({ width: 600, height: 850 });
    await expect(table).toHaveAttribute('aria-pressed', 'true');
    await expect(typeHeader).toBeVisible();
    await list.press('Enter');
    await page.setViewportSize({ width: 390, height: 850 });
    await page.setViewportSize({ width: 1100, height: 850 });
    await expect(list).toHaveAttribute('aria-pressed', 'true');

    const rows = grid.getByRole('row');
    await page.getByRole('combobox', { name: 'Sort arrangements' }).click();
    await page.getByRole('option', { name: 'Type (descending)' }).click();
    await expect(rows.first()).toContainText(fixtureType);
    await page.getByRole('button', { name: 'Search', exact: true }).click();
    const search = page.getByRole('searchbox', { name: /^Search/ });
    await search.fill(fixtureType);
    await expect(rows).toHaveCount(1);
    const fixtureRow = rows.filter({ hasText: fixtureType });
    await fixtureRow.getByRole('gridcell').press('Shift+Space');
    await expect(fixtureRow).toHaveAttribute('aria-selected', 'true');
    await table.click();
    await expect(typeHeader).toHaveAttribute('aria-sort', 'descending');
    await expect(fixtureRow).toHaveAttribute('aria-selected', 'true');

    await page.reload();
    await page.getByRole('tab', { name: /^Arrangements/ }).click();
    await expect(table).toHaveAttribute('aria-pressed', 'true');
    await expect(search).toHaveValue(fixtureType);
    await expect(
      grid.getByRole('gridcell', { name: fixtureType })
    ).toBeVisible();
    await search.fill('');
    await list.click();
    const originalRow = rows.filter({ hasNotText: fixtureType });
    await originalRow
      .getByRole('button', { name: /^Open arrangement for/ })
      .press('Enter');
    await expect(
      page.getByRole('button', { name: 'close arrangement details' })
    ).toBeVisible();
    await expect(
      page.getByRole('button', {
        name: /^(Change Type|Start|End|Cancel|Reopen|Delete)$/,
      })
    ).toHaveCount(0);
  }
);

const sourceArrangement = new Arrangement({
  id: 'arrangement-1',
  arrangementType: 'Hosting',
  partneringFamilyPersonId: 'person-1',
  phase: ArrangementPhase.ReadyToStart,
  requestedAtUtc: new Date('2025-03-01T12:00:00Z'),
  completedRequirements: [],
  exemptedRequirements: [],
  missingRequirements: [],
  missingOptionalRequirements: [],
  individualVolunteerAssignments: [],
  familyVolunteerAssignments: [],
  childLocationHistory: [],
  childLocationPlan: [],
});

const partneringFamily = new CombinedFamilyInfo({
  family: new Family({
    id: 'family-1',
    active: true,
    primaryFamilyContactPersonId: 'person-1',
    adults: [],
    children: [],
    custodialRelationships: [],
    uploadedDocuments: [],
    deletedDocuments: [],
    completedCustomFields: [],
    history: [],
    isTestFamily: false,
  }),
  users: [],
  notes: [],
  uploadedDocuments: [],
  missingCustomFields: [],
  userPermissions: [],
});

const v1Case = new V1Case({
  id: 'case-1',
  openedAtUtc: new Date('2025-03-01T12:00:00Z'),
  completedRequirements: [],
  exemptedRequirements: [],
  missingRequirements: [],
  completedCustomFields: [],
  missingCustomFields: [],
  arrangements: [],
  assignedIndividualVolunteers: [],
  linkedV1ReferralIds: [],
});

const hostFunction = new ArrangementFunction({
  functionName: 'Host',
  requirement: FunctionRequirement.ExactlyOne,
  variants: [],
});

function requireColumn(
  columns: readonly GridColDef<ArrangementBrowserRowV2>[],
  field: string
): GridColDef<ArrangementBrowserRowV2> {
  const column = columns.find((candidate) => candidate.field === field);
  if (!column) {
    throw new Error(`Expected ${field} column`);
  }

  return column;
}

function row(
  overrides: Partial<ArrangementBrowserRowV2> = {}
): ArrangementBrowserRowV2 {
  const field = arrangementFunctionFieldId('Hosting', null, 'Host');
  return {
    id: 'arrangement-1',
    arrangementType: 'Hosting',
    arrangementPolicyVersion: null,
    phase: ArrangementPhase.ReadyToStart,
    requestedAtUtc: new Date('2025-03-01T12:00:00Z'),
    plannedStartUtc: null,
    plannedEndUtc: null,
    startedAtUtc: null,
    endedAtUtc: null,
    cancelledAtUtc: null,
    participantLabel: 'Leia Organa',
    caseLabel: 'Open since 3/1/25',
    currentLocationLabel: null,
    searchableText: 'Hosting\nLeia Organa\nReady to start\nOpen since 3/1/25',
    functionAssignmentValues: {
      [field]: {
        assignmentIds: ['person:family-2:person-2'],
        assignmentLabels: ['Han Solo'],
      },
    },
    familyLabel: 'Organa Family',
    childOrPersonLabel: 'Leia Organa',
    hostFamilyLabel: undefined,
    volunteerLabel: 'Han Solo',
    statusLabel: 'Ready to start',
    requestedDate: '3/1/25',
    startedDate: undefined,
    endedDate: undefined,
    cancelledDate: undefined,
    plannedStartDate: undefined,
    plannedEndDate: undefined,
    reason: undefined,
    comments: undefined,
    functionSummaries: [
      {
        functionName: 'Host',
        requirementLabel: 'Exactly one',
        statusLabel: 'Assigned',
        assignmentLabels: ['Han Solo'],
        assignments: [],
        missingVariantLabels: [],
        functionPolicy: hostFunction,
      },
    ],
    source: sourceArrangement,
    arrangementPolicy: undefined,
    partneringFamily,
    v1Case,
    ...overrides,
  };
}

test('keeps arrangement browser values typed and reporting disabled', () => {
  const first = row();
  const second = row({ id: 'arrangement-2' });
  const columns = buildArrangementsGridColumns([first, second]);
  const status = requireColumn(columns, 'phase');
  const requested = requireColumn(columns, 'requestedAtUtc');
  const search = requireColumn(columns, ARRANGEMENTS_SEARCH_FIELD);
  const assignment = columns.find((column) =>
    column.field.startsWith('functionAssignment:')
  );
  if (!assignment) {
    throw new Error('Expected dynamic assignment column');
  }
  const visibility = arrangementsDefaultColumnVisibility(columns);

  expect([first.id, second.id]).toEqual(['arrangement-1', 'arrangement-2']);
  expect(first.phase).toBe(ArrangementPhase.ReadyToStart);
  expect(first.requestedAtUtc).toBeInstanceOf(Date);
  expect(first.currentLocationLabel).toBeNull();
  expect(status.type).toBe('singleSelect');
  expect(requested.type).toBe('date');
  expect(formatArrangementDate(first.requestedAtUtc)).toBe('3/1/25');
  expect(arrangementsInitialSortModel).toEqual([
    { field: 'phase', sort: 'asc' },
  ]);
  expect(search.disableExport).toBe(true);
  expect(search.filterable).toBe(false);
  expect(search.hideable).toBe(false);
  expect(isInternalArrangementsColumn(ARRANGEMENTS_SEARCH_FIELD)).toBe(true);
  expect(isOptionalArrangementsColumn('requestedAtUtc')).toBe(true);
  expect(visibility.requestedAtUtc).toBe(false);
  expect(visibility.cancelledAtUtc).toBe(false);
  expect(visibility.functionAssignments).toBe(true);
  expect(visibility[assignment.field]).toBe(false);
  expect(
    columns
      .filter((column) => visibility[column.field] !== false)
      .map((column) => column.field)
  ).toEqual([
    'arrangementType',
    'participantLabel',
    'phase',
    'caseLabel',
    'plannedStartUtc',
    'plannedEndUtc',
    'startedAtUtc',
    'endedAtUtc',
    'currentLocationLabel',
    'functionAssignments',
    'openDetails',
  ]);
  expect(assignment.type).toBe('multiSelect');
  expect(assignment.disableExport).toBeUndefined();
  expect(columns.every((column) => column.aggregable === false)).toBe(true);
  expect(columns.every((column) => column.pivotable === false)).toBe(true);
  expect(columns.every((column) => column.groupable === false)).toBe(true);
});

test('uses the configured arrangement type instead of child involvement for Type', () => {
  const arrangement = new Arrangement({
    ...sourceArrangement,
    arrangementType: 'Day Hosting',
  });
  const arrangementPolicy = new ArrangementPolicy();
  arrangementPolicy.arrangementType = 'Day Hosting';
  arrangementPolicy.childInvolvement = ChildInvolvement.DaytimeChildCareOnly;
  arrangementPolicy.arrangementFunctions = [];

  const [arrangementRow] = buildArrangementRowsV2({
    arrangements: [arrangement],
    arrangementPolicies: [arrangementPolicy],
    family: partneringFamily,
    familyLabel: () => 'Organa Family',
    personLabel: () => 'Leia Organa',
    v1Case,
  });
  const typeColumn = requireColumn(
    buildArrangementsGridColumns([arrangementRow]),
    'arrangementType'
  );

  expect(arrangementRow.arrangementType).toBe('Day Hosting');
  expect(arrangementRow.searchableText).toContain('Day Hosting');
  if (typeColumn.type !== 'singleSelect' || !('valueOptions' in typeColumn)) {
    throw new Error('Expected Type to use a single-select column');
  }
  expect(typeColumn.valueOptions).toEqual(['Day Hosting']);
});

test('preserves an arrangement type when its policy is unavailable', () => {
  const arrangement = new Arrangement({
    ...sourceArrangement,
    arrangementType: 'Retired Type',
  });

  const [arrangementRow] = buildArrangementRowsV2({
    arrangements: [arrangement],
    arrangementPolicies: [],
    family: partneringFamily,
    familyLabel: () => 'Organa Family',
    personLabel: () => 'Leia Organa',
    v1Case,
  });

  expect(arrangementRow.arrangementType).toBe('Retired Type');
});
