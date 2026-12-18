import { expect, test } from '@playwright/test';
import {
  ArrangementEntry,
  ChildLocationHistoryEntry,
  ChildLocationPlan,
  FamilyRecordsAggregate,
  RecordsAggregate,
  VolunteerFamilyInfo,
  type IArrangementEntry,
} from '../src/GeneratedClient';
import {
  ASSIGNMENTS_SEARCH_FIELD,
  assignmentsDefaultColumnVisibility,
  assignmentsInitialSortModel,
  buildVolunteerAssignmentsGridColumns,
} from '../src/Families/volunteerAssignmentsGridColumns';
import {
  assignmentBrowserStatus,
  assignmentBrowserStatusPresentation,
  buildVolunteerAssignmentRowsV2,
} from '../src/Families/volunteerAssignmentViewModel';
import { ATLANTIS_LOCATION_ID, ATLANTIS_ROUTE } from './support/constants';
import { test as appTest } from './support/fixtures';

function assignment(
  overrides: Partial<IArrangementEntry> = {}
): ArrangementEntry {
  return new ArrangementEntry({
    id: 'assignment-1',
    arrangementType: 'Hosting',
    arrangementPolicyVersion: 'policy-version',
    active: false,
    requestedAtUtc: new Date('2025-01-01T12:00:00Z'),
    partneringFamilyPersonId: 'person-1',
    completedRequirements: [],
    exemptedRequirements: [],
    individualVolunteerAssignments: [],
    familyVolunteerAssignments: [],
    childLocationHistory: [],
    childLocationPlan: [],
    comments: 'Private comment',
    reason: 'Private reason',
    ...overrides,
  });
}

function rowsFor(assignments: ArrangementEntry[]) {
  return buildVolunteerAssignmentRowsV2({
    assignments,
    childFamilyIdForAssignment: () => 'family-2',
    familyLabel: (familyId) =>
      familyId === 'family-2' ? 'Alderaan Family' : undefined,
    personLabel: (personId) =>
      personId === 'person-1' ? 'Leia Organa' : undefined,
  });
}

test('uses typed assignment rows with native Premium browser columns', () => {
  const first = assignment({
    id: 'assignment-1',
    startedAtUtc: new Date('2025-02-01T12:00:00Z'),
  });
  const second = assignment({
    id: 'assignment-2',
    endedAtUtc: new Date('2025-02-02T12:00:00Z'),
    childLocationHistory: [
      new ChildLocationHistoryEntry({
        userId: 'user-1',
        timestampUtc: new Date('2025-02-01T12:00:00Z'),
        childLocationFamilyId: 'family-2',
        childLocationReceivingAdultId: 'person-2',
        plan: ChildLocationPlan.OvernightHousing,
      }),
    ],
  });
  const rows = rowsFor([second, first]);
  const columns = buildVolunteerAssignmentsGridColumns(rows);

  expect(rows.map((row) => row.id)).toEqual(['assignment-2', 'assignment-1']);
  expect(rows[0].source).toBe(second);
  expect(rows[0].partneringFamilyPersonId).toBe('person-1');
  expect(rows[0].childFamilyId).toBe('family-2');
  expect(rows[0].startedAtUtc).toBeNull();
  expect(rows[0].endedAtUtc).toBeInstanceOf(Date);
  expect(rows[1].startedAtUtc).toBeInstanceOf(Date);
  expect(rows[0].status).toBe('ended');
  expect(assignmentBrowserStatus(first)).toBe('pending');
  expect(assignmentBrowserStatus(assignment({ active: true }))).toBe('active');
  expect(
    assignmentBrowserStatus(
      assignment({ cancelledAtUtc: new Date('2025-02-03T12:00:00Z') })
    )
  ).toBe('cancelled');
  expect(assignmentBrowserStatusPresentation('pending')).toEqual({
    label: 'Pending',
    color: 'warning',
  });
  expect(assignmentsInitialSortModel).toEqual([
    { field: 'startedAtUtc', sort: 'desc' },
  ]);
  expect(rows[0].searchableText).toContain('Hosting');
  expect(rows[0].searchableText).toContain('Leia Organa');
  expect(rows[0].searchableText).toContain('Ended');
  expect(rows[0].searchableText).toContain('Alderaan Family');
  expect(rows[0].searchableText).not.toContain('assignment-2');
  expect(rows[0].searchableText).not.toContain('policy-version');
  expect(rows[0].searchableText).not.toContain('Private comment');
  expect(rows[0].searchableText).not.toContain('Private reason');
  expect(
    columns
      .filter(
        (column) => assignmentsDefaultColumnVisibility[column.field] !== false
      )
      .map((column) => column.field)
  ).toEqual([
    'arrangementType',
    'personLabel',
    'status',
    'startedAtUtc',
    'endedAtUtc',
    'currentLocationLabel',
    'nextPlannedLocationLabel',
    'openDetails',
  ]);
  expect(
    columns.find((column) => column.field === ASSIGNMENTS_SEARCH_FIELD)
  ).toMatchObject({
    disableExport: true,
    filterable: false,
    hideable: false,
    sortable: false,
  });
  expect(
    columns.find((column) => column.field === 'openDetails')?.disableExport
  ).toBe(true);
  expect(
    columns.some((column) =>
      [
        'source',
        'partneringFamilyPersonId',
        'childFamilyId',
        'currentLocationFamilyId',
        'nextPlannedLocationFamilyId',
        'arrangementPolicyVersion',
      ].includes(column.field)
    )
  ).toBe(false);
  expect(columns.every((column) => column.aggregable === false)).toBe(true);
  expect(columns.every((column) => column.pivotable === false)).toBe(true);
  expect(columns.every((column) => column.groupable === false)).toBe(true);
});

appTest(
  'Volunteer Assignments keeps native grid behavior and family access across layouts',
  async ({ page }) => {
    const volunteerId = '22222222-2222-2222-2222-222222222222';
    const childFamilyId = '11111111-1111-1111-1111-111111111111';
    const volunteerPath = `${ATLANTIS_ROUTE}families/${volunteerId}`;
    const linked = assignment({
      id: '11111111-0000-0000-0000-000000000001',
      arrangementType: 'Hosting',
      startedAtUtc: new Date('2025-01-01T12:00:00Z'),
      active: true,
    });
    const unlinked = assignment({
      id: '11111111-0000-0000-0000-000000000002',
      arrangementType: 'Respite',
      startedAtUtc: new Date('2025-02-01T12:00:00Z'),
    });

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
      const families = records.filter(
        (record): record is FamilyRecordsAggregate =>
          record instanceof FamilyRecordsAggregate
      );
      const volunteer = families.find(
        ({ family }) => family?.family?.id === volunteerId
      )?.family;
      const childArrangement = families.find(
        ({ family }) => family?.family?.id === childFamilyId
      )?.family?.partneringFamilyInfo?.openV1Case?.arrangements?.[0];
      if (!volunteer || !childArrangement)
        throw new Error('Seeded assignment families are missing');
      volunteer.volunteerFamilyInfo ??= new VolunteerFamilyInfo();
      volunteer.volunteerFamilyInfo.assignments = [
        assignment({
          ...linked,
          id: childArrangement.id,
          partneringFamilyPersonId: childArrangement.partneringFamilyPersonId,
        }),
        unlinked,
      ];
      await route.fulfill({ response, json: records });
    });

    await page.setViewportSize({ width: 599, height: 850 });
    await page.goto(volunteerPath);
    await page.getByRole('combobox', { name: 'Section' }).click();
    await page.getByRole('option', { name: /^Assignments/ }).click();
    const grid = page.locator('.MuiDataGrid-root');
    const list = page.getByRole('button', { name: 'List', exact: true });
    const table = page.getByRole('button', { name: 'Grid', exact: true });
    const header = grid.getByRole('columnheader', { name: /^Type(?: Sort)?$/ });
    await expect(list).toHaveAttribute('aria-pressed', 'true');
    await expect(header).toHaveCount(0);
    await page.setViewportSize({ width: 600, height: 850 });
    await expect(table).toHaveAttribute('aria-pressed', 'true');
    await expect(header).toBeVisible();
    await list.press('Enter');
    await page.setViewportSize({ width: 390, height: 850 });
    await page.setViewportSize({ width: 1100, height: 850 });
    await expect(list).toHaveAttribute('aria-pressed', 'true');
    await expect(header).toHaveCount(0);

    const rows = grid.getByRole('row');
    await expect(rows.first()).toContainText('Respite');
    await page.getByRole('combobox', { name: 'Sort assignments' }).click();
    await page.getByRole('option', { name: 'Type (ascending)' }).click();
    await expect(rows.first()).toContainText('Hosting');
    const respite = rows.filter({ hasText: 'Respite' });
    await expect(
      respite.getByRole('button', { name: /^Open family/ })
    ).toHaveCount(0);
    await respite.getByText('Respite', { exact: true }).click();
    await expect(page).toHaveURL(volunteerPath);

    await grid.getByRole('button', { name: 'Search', exact: true }).click();
    await grid.getByRole('searchbox', { name: /^Search/ }).fill('Hosting');
    await expect(rows).toHaveCount(1);
    const hosting = rows.filter({ hasText: 'Hosting' });
    await hosting.getByRole('gridcell').press('Shift+Space');
    await expect(hosting).toHaveAttribute('aria-selected', 'true');
    await table.click();
    await expect(header).toHaveAttribute('aria-sort', 'ascending');
    await expect(hosting).toHaveAttribute('aria-selected', 'true');
    await list.click();
    await hosting.getByRole('button', { name: /^Open family/ }).press('Enter');
    await expect(page).toHaveURL(`${ATLANTIS_ROUTE}families/${childFamilyId}`);
  }
);
