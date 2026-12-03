import { expect, test } from '@playwright/test';
import { build } from 'rolldown';
import { fileURLToPath } from 'node:url';
import { readFile } from 'node:fs/promises';
import ExcelJS from '@mui/x-internal-exceljs-fork';
import { ignoreModuleLevelDirectives } from './support/harnessBuild';
import {
  APPROVAL_LEDGER_SEARCH_FIELD,
  approvalLedgerDefaultColumnFields,
  approvalLedgerExportFields,
  approvalLedgerMemberGroupingKey,
  approvalLedgerQuickFilterParser,
  approvalLedgerSearchText,
  compareApprovalLedgerMemberKeys,
  filterApprovalLedgerRows,
  isApprovalLedgerLeafRowNode,
  subjectKey,
  type ApprovalLedgerDomainFilters,
} from '../src/Approvals/approvalLedgerDataGridViewModel';
import {
  sortApprovalLedgerRows,
  type ApprovalLedgerOccurrence,
  type ApprovalLedgerRow,
  type ApprovalLedgerStatus,
  type ApprovalLedgerSubject,
} from '../src/Approvals/approvalLedgerViewModel';
import { formatApprovalLedgerLeafValue } from '../src/Approvals/approvalLedgerGridHelpers';

test('Approval ledger preserves native List state and grouped Grid behavior', async ({
  page,
}) => {
  const result = await build({
    input: fileURLToPath(
      new URL('./approvals-grid-harness.tsx', import.meta.url)
    ),
    platform: 'browser',
    tsconfig: false,
    onLog: ignoreModuleLevelDirectives,
    transform: {
      jsx: { runtime: 'automatic' },
      define: { 'process.env.NODE_ENV': JSON.stringify('production') },
    },
    plugins: [
      {
        name: 'approval-grid-test-scope',
        resolveId(source, importer) {
          if (source.split(/[\\/]/).some((part) => part.includes('.local')))
            throw new Error('Excluded path');
          if (importer?.endsWith('usePersistedGridFilterModel.ts')) {
            if (source === '../Authentication/Auth')
              return '\0approvals-account';
            if (source === '../Model/Data') return '\0approvals-location';
          }
          if (
            importer?.endsWith('ApprovalsDataGridV2.tsx') &&
            source === '../Model/DirectoryModel'
          )
            return '\0approvals-users';
          return null;
        },
        load(id) {
          if (id === '\0approvals-account')
            return 'export const useAccountInfo = () => ({ userId: "test-user" });';
          if (id === '\0approvals-location')
            return 'const scope = { organizationId: "test-org", locationId: "test-location" }; export const useSelectedLocationContext = () => scope;';
          if (id === '\0approvals-users')
            return 'const lookup = () => undefined; export const useUserLookup = () => lookup;';
          return null;
        },
      },
    ],
    output: { format: 'iife' },
    write: false,
  });
  const bundle = result.output.find((item) => item.type === 'chunk')?.code;
  if (!bundle) throw new Error('Missing approval grid browser bundle');
  const url = 'http://localhost:3000/approvals-grid-harness';
  await page.route(url, (route) =>
    route.fulfill({
      contentType: 'text/html',
      body: '<html><body><div id="root"></div></body></html>',
    })
  );
  await page.setViewportSize({ width: 599, height: 850 });
  await page.goto(url);
  await page.addScriptTag({ content: bundle });

  const view = page.getByRole('group', { name: /^Approval view/ });
  const list = view.getByRole('button', { name: 'List' });
  const table = view.getByRole('button', { name: 'Grid' });
  const requirementHeader = page.getByRole('columnheader', {
    name: /^Requirement(?: Sort)?$/,
  });
  await expect(list).toHaveAttribute('aria-pressed', 'true');
  await expect(requirementHeader).toHaveCount(0);
  await page.setViewportSize({ width: 600, height: 850 });
  await expect(table).toHaveAttribute('aria-pressed', 'true');
  await expect(requirementHeader).toBeVisible();
  await expect(
    page.getByRole('treegrid').getByRole('columnheader', { name: 'Member' })
  ).toBeVisible();
  await page.setViewportSize({ width: 390, height: 850 });
  await expect(list).toHaveAttribute('aria-pressed', 'true');
  await list.press('Enter');
  await page.setViewportSize({ width: 900, height: 850 });
  await expect(list).toHaveAttribute('aria-pressed', 'true');

  const grid = page.getByRole('grid');
  const background = grid
    .getByRole('row')
    .filter({ hasText: 'Background check' });
  for (const width of [320, 390]) {
    await page.setViewportSize({ width, height: 850 });
    await expect
      .poll(() =>
        page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)
      )
      .toBe(true);
    await expect(
      background.getByRole('button', { name: /^Open Background check/ })
    ).toBeInViewport();
  }
  await expect(
    background.getByText('Completed', { exact: true })
  ).toBeVisible();
  await expect(background.getByText(/Valid until.*expired/)).toBeVisible();
  await page.getByRole('combobox', { name: 'Sort approvals' }).click();
  await page.getByRole('option', { name: 'Requirement (descending)' }).click();
  await expect(grid.getByRole('row').first()).toContainText('Orientation');
  await background.getByRole('gridcell').press('Shift+Space');
  await expect(background).toHaveAttribute('aria-selected', 'true');
  await background
    .getByRole('button', { name: /^Open Background check/ })
    .press('Enter');
  await expect(page.getByRole('status')).toHaveText('first');

  await table.click();
  await expect(table).toHaveAttribute('aria-pressed', 'true');
  await expect(requirementHeader).toHaveAttribute('aria-sort', 'descending');
  await expect(
    page
      .getByRole('treegrid')
      .getByRole('row')
      .filter({ hasText: 'Background check' })
  ).toHaveAttribute('aria-selected', 'true');
  const collapse = page.getByRole('button', { name: 'hide children' });
  await expect(collapse).toBeVisible();
  await collapse.click();
  await expect(
    page.getByRole('gridcell', { name: 'Orientation', exact: true })
  ).toHaveCount(0);
  await page.getByRole('button', { name: 'see children' }).press('Enter');
  await expect(
    page.getByRole('gridcell', { name: 'Orientation', exact: true })
  ).toBeVisible();
  await expect(page.getByRole('status')).toHaveText('first');
  await list.click();
  await expect(list).toHaveAttribute('aria-pressed', 'true');
  await expect(grid.getByRole('row').first()).toContainText('Orientation');
  await expect(background).toHaveAttribute('aria-selected', 'true');

  await page.getByRole('button', { name: 'Search', exact: true }).click();
  await page.getByRole('searchbox').fill('Orientation');
  await expect(grid.getByRole('row')).toHaveCount(1);
  await table.click();
  await expect(page.getByRole('searchbox')).toHaveValue('Orientation');
  await expect(
    page.getByRole('treegrid').getByRole('gridcell', { name: 'Orientation' })
  ).toBeVisible();
  await expect(
    page
      .getByRole('treegrid')
      .getByRole('gridcell', { name: /^Background check/ })
  ).toHaveCount(0);
  await list.click();
  const exportButton = page.getByRole('button', {
    name: 'Export',
    exact: true,
  });
  await exportButton.click();
  const [csv] = await Promise.all([
    page.waitForEvent('download'),
    page.getByRole('menuitem', { name: 'Download as CSV' }).click(),
  ]);
  const contents = await readFile(await csv.path(), 'utf8');
  expect(contents).toContain('Status,Requirement,Applies To');
  expect(contents).toContain('Orientation');
  expect(contents).not.toContain('Background check');
  await exportButton.click();
  const [excel] = await Promise.all([
    page.waitForEvent('download'),
    page.getByRole('menuitem', { name: 'Download as Excel' }).click(),
  ]);
  const workbook = new ExcelJS.Workbook();
  await workbook.xlsx.readFile(await excel.path());
  expect(workbook.worksheets[0].getCell('B2').value).toBe('Orientation');
  expect(workbook.worksheets[0].rowCount).toBe(2);

  const searchKey =
    'caretogether:dataGridFilterPreferences:v1:approvalsLedger:test-user:test-org:test-location';
  await expect
    .poll(() => page.evaluate((key) => localStorage.getItem(key), searchKey))
    .toContain('Orientation');
  await page.reload();
  await page.addScriptTag({ content: bundle });
  await expect(page.getByRole('searchbox')).toHaveValue('Orientation');
  await expect(grid.getByRole('row')).toHaveCount(1);
});

function subject(
  scope: ApprovalLedgerSubject['scope'],
  id: string,
  label: string
): ApprovalLedgerSubject {
  return { scope, id, label };
}

function occurrence(
  subjectValue: ApprovalLedgerSubject
): ApprovalLedgerOccurrence {
  return {
    id: `occurrence:${subjectValue.scope}:${subjectValue.id}`,
    status: 'missing',
    subject: subjectValue,
    context:
      subjectValue.scope === 'person'
        ? {
            kind: 'Individual Volunteer',
            personId: subjectValue.id,
            volunteerFamilyId: 'family-1',
          }
        : {
            kind: 'Volunteer Family',
            volunteerFamilyId: 'family-1',
          },
    requirement: 'Background Check',
  };
}

function ledgerRow({
  id,
  status = 'missing',
  subject: subjectValue,
  requirementName = 'Background Check',
  neededForRoles = [],
  notes = [],
}: {
  id: string;
  status?: ApprovalLedgerStatus;
  subject: ApprovalLedgerSubject;
  requirementName?: string;
  neededForRoles?: string[];
  notes?: string[];
}): ApprovalLedgerRow {
  return {
    id,
    status,
    requirementName,
    appliesTo: [subjectValue],
    neededForRoles,
    neededForRoleLabels: neededForRoles,
    linkedDocumentIds: [],
    noteIds: [],
    notes,
    occurrences: [occurrence(subjectValue)],
  };
}

test('preserves approval-ledger business identity, ordering, and domain filters', () => {
  const family = subject('family', 'family-1', 'Family');
  const alexOne = subject('person', 'person-1', 'Alex Smith');
  const alexTwo = subject('person', 'person-2', 'Alex Smith');
  const rows = [
    ledgerRow({ id: 'completed', status: 'completed', subject: alexOne }),
    ledgerRow({ id: 'expired', status: 'expired', subject: family }),
    ledgerRow({
      id: 'missing',
      subject: alexTwo,
      neededForRoles: ['Host Family'],
      notes: ['Authorized note text'],
    }),
  ];

  expect(rows[2].occurrences).toHaveLength(1);
  expect(rows[2].occurrences[0].subject).toBe(alexTwo);
  expect(subjectKey(alexOne.scope, alexOne.id)).not.toBe(
    subjectKey(alexTwo.scope, alexTwo.id)
  );
  expect(approvalLedgerMemberGroupingKey(rows[0])).toBe('person:person-1');
  expect(sortApprovalLedgerRows(rows).map((row) => row.id)).toEqual([
    'expired',
    'missing',
    'completed',
  ]);

  const memberLabels = new Map([
    ['family:family-1', 'Family'],
    ['person:person-1', 'Alex Smith'],
    ['person:person-2', 'Alex Smith'],
  ]);
  expect(
    compareApprovalLedgerMemberKeys(
      memberLabels,
      'family:family-1',
      'person:person-1'
    )
  ).toBeLessThan(0);
  expect(
    compareApprovalLedgerMemberKeys(
      memberLabels,
      'person:person-1',
      'person:person-2'
    )
  ).toBeLessThan(0);

  const filters: ApprovalLedgerDomainFilters = {
    appliesToFilter: 'person:person-2',
    roleFilter: 'Host Family',
    statusFilter: 'missing',
  };
  expect(filterApprovalLedgerRows(rows, filters).map((row) => row.id)).toEqual([
    'missing',
  ]);
});

test('uses an internal native Quick Filter field and exports only safe leaf data', () => {
  const row = ledgerRow({
    id: 'approval-row-id',
    subject: subject('person', 'person-2', 'Alex Smith'),
    neededForRoles: ['Host Family'],
    notes: ['Authorized note text'],
  });

  const searchText = approvalLedgerSearchText(row);
  expect(searchText).toContain('Background Check');
  expect(searchText).toContain('Alex Smith');
  expect(searchText).toContain('Host Family');
  expect(searchText).toContain('Authorized note text');
  expect(searchText).not.toContain('approval-row-id');
  expect(approvalLedgerQuickFilterParser('  Alex Smith  ')).toEqual([
    'Alex Smith',
  ]);
  expect(approvalLedgerDefaultColumnFields).toEqual([
    'status',
    'requirementName',
    'appliesTo',
    'completedOrExemptedOn',
    'validUntil',
    'neededForRoles',
    'documents',
    'notes',
    'completedOrExemptedByUserId',
    'openDetails',
  ]);
  expect(approvalLedgerExportFields).not.toContain(
    APPROVAL_LEDGER_SEARCH_FIELD
  );
  expect(approvalLedgerExportFields).not.toContain(
    'completedOrExemptedByUserId'
  );
  expect(isApprovalLedgerLeafRowNode({ type: 'leaf' })).toBe(true);
  expect(isApprovalLedgerLeafRowNode({ type: 'group' })).toBe(false);
});

test('does not format generated member rows with leaf-only array formatters', () => {
  let formatterCalled = false;
  const generatedRow = {
    get linkedDocumentIds(): string[] {
      formatterCalled = true;
      throw new Error('Leaf formatter should not run for a generated row');
    },
  };

  expect(
    formatApprovalLedgerLeafValue(
      generatedRow,
      true,
      (leafRow) => `${leafRow.linkedDocumentIds.length} documents`
    )
  ).toBe('');
  expect(formatterCalled).toBe(false);
});
