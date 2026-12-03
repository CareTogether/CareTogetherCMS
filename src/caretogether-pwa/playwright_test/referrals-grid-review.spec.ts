import { expect, test } from '@playwright/test';
import { build } from 'rolldown';
import { ignoreModuleLevelDirectives } from './support/harnessBuild';
import { fileURLToPath } from 'node:url';
import { readFile } from 'node:fs/promises';
import ExcelJS from '@mui/x-internal-exceljs-fork';

let bundle: string;
test.beforeAll(async () => {
  const result = await build({
    input: fileURLToPath(
      new URL('./referrals-review-harness.tsx', import.meta.url)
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
        name: 'exclude-local',
        resolveId(source, importer) {
          if (source.split(/[\\/]/).some((part) => part.includes('.local')))
            throw new Error('Excluded path');
          if (importer?.endsWith('usePersistedGridFilterModel.ts')) {
            if (source === '../Authentication/Auth')
              return '\0referrals-test-account';
            if (source === '../Model/Data') return '\0referrals-test-location';
          }
          return null;
        },
        load(id) {
          if (id === '\0referrals-test-account')
            return 'export const useAccountInfo = () => ({ userId: "test-user" });';
          if (id === '\0referrals-test-location')
            return 'const scope = { organizationId: "test-org", locationId: "test-location" }; export const useSelectedLocationContext = () => scope;';
          return null;
        },
      },
    ],
    output: { format: 'iife' },
    write: false,
  });
  const output = result.output.find((item) => item.type === 'chunk');
  if (!output || output.type !== 'chunk')
    throw new Error('Missing browser bundle');
  bundle = output.code;
});

test('Referrals List View preserves native grid behavior at mobile widths', async ({
  page,
}) => {
  const url = 'http://localhost:3000/referrals-grid-harness';
  await page.route(url, (route) =>
    route.fulfill({
      contentType: 'text/html',
      body: '<html><body><div id="root"></div></body></html>',
    })
  );
  await page.setViewportSize({ width: 599, height: 850 });
  await page.goto(`${url}#list`);
  await page.addScriptTag({ content: bundle });
  const view = page.getByRole('group', { name: 'Referral view' });
  const list = view.getByRole('button', { name: 'List' });
  const table = view.getByRole('button', { name: 'Grid' });
  const grid = page.getByRole('grid');
  const titleHeader = grid.getByRole('columnheader', {
    name: /^Referral Title(?: Sort)?$/,
  });
  await expect(list).toHaveAttribute('aria-pressed', 'true');
  await expect(titleHeader).toHaveCount(0);
  await page.setViewportSize({ width: 600, height: 850 });
  await expect(table).toHaveAttribute('aria-pressed', 'true');
  await expect(titleHeader).toBeVisible();
  await page.setViewportSize({ width: 390, height: 850 });
  await expect(list).toHaveAttribute('aria-pressed', 'true');
  await list.press('Enter');
  await page.setViewportSize({ width: 900, height: 850 });
  await expect(list).toHaveAttribute('aria-pressed', 'true');

  const sort = page.getByRole('combobox', { name: 'Sort referrals' });
  await sort.click();
  await page.getByRole('option', { name: 'Program (descending)' }).click();
  await expect(grid.getByRole('row').first()).toContainText('Referral 1');
  await sort.click();
  await page
    .getByRole('option', { name: 'Referral Title (descending)' })
    .click();
  const longTitleRow = grid.getByRole('row').filter({ hasText: 'Referral 2' });
  await expect(grid.getByRole('row').first()).toContainText('Referral 2');

  for (const width of [320, 390]) {
    await page.setViewportSize({ width, height: 850 });
    await expect
      .poll(() =>
        page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)
      )
      .toBe(true);
    await expect(
      longTitleRow.getByRole('button', { name: /^Open Referral 2/ })
    ).toBeInViewport();
  }
  await longTitleRow.getByRole('gridcell').press('Shift+Space');
  await expect(longTitleRow).toHaveAttribute('aria-selected', 'true');
  await table.click();
  await expect(titleHeader).toHaveAttribute('aria-sort', 'descending');
  await expect(longTitleRow).toHaveAttribute('aria-selected', 'true');
  await page.setViewportSize({ width: 900, height: 850 });
  const statusHeader = grid.getByRole('columnheader', {
    name: 'Status',
    exact: true,
  });
  await titleHeader.dragTo(statusHeader, { targetPosition: { x: 145, y: 20 } });
  await expect(grid.getByRole('columnheader').first()).toHaveText(/Status/);
  await page.getByRole('button', { name: 'Columns', exact: true }).click();
  await page.getByRole('checkbox', { name: 'Program' }).check();
  await page.keyboard.press('Escape');
  await page.setViewportSize({ width: 390, height: 850 });
  await list.click();

  const exportButton = page.getByRole('button', {
    name: 'Export',
    exact: true,
  });
  await exportButton.click();
  const [csvDownload] = await Promise.all([
    page.waitForEvent('download'),
    page.getByRole('menuitem', { name: 'Download as CSV' }).click(),
  ]);
  const csv = await readFile(await csvDownload.path(), 'utf8');
  expect(csv).toMatch(/Status,Referral Title,.*Program/);
  expect(csv).toContain('Referral 2');
  expect(csv).not.toContain('Referral 1');
  await exportButton.click();
  const [excelDownload] = await Promise.all([
    page.waitForEvent('download'),
    page.getByRole('menuitem', { name: 'Download as Excel' }).click(),
  ]);
  const workbook = new ExcelJS.Workbook();
  await workbook.xlsx.readFile(await excelDownload.path());
  const sheet = workbook.worksheets[0];
  expect(sheet.getCell('A1').value).toBe('Status');
  expect(sheet.getRow(1).values).toEqual(
    expect.arrayContaining(['Referral Title', 'Program'])
  );
  expect(sheet.getRow(2).values).toEqual(
    expect.arrayContaining([expect.stringMatching(/^Referral 2/), 'A'])
  );

  await page.getByRole('button', { name: 'Search', exact: true }).click();
  await page.getByRole('searchbox').fill('Referral 1');
  await expect(grid.getByRole('row')).toHaveCount(1);
  const searchKey =
    'caretogether:dataGridFilterPreferences:v1:referrals:test-user:test-org:test-location';
  await expect
    .poll(() => page.evaluate((key) => localStorage.getItem(key), searchKey))
    .toContain('Referral 1');
  await page.reload();
  await page.addScriptTag({ content: bundle });
  await expect(page.getByRole('searchbox')).toHaveValue('Referral 1');
  await expect(grid.getByRole('row')).toHaveCount(1);
  await grid.getByRole('button', { name: 'Open Referral 1' }).press('Enter');
  await expect(page.locator('output')).toHaveText('1');
  await page.evaluate((key) => {
    localStorage.setItem(
      key,
      JSON.stringify({
        version: 1,
        items: [
          { field: 'referralCustomField:Program', operator: 'is', value: 'B' },
        ],
        logicOperator: 'and',
        quickFilterValues: [],
      })
    );
  }, searchKey);
  await page.reload();
  await page.addScriptTag({ content: bundle });
  await expect(grid.getByRole('row')).toHaveCount(1);
  await expect(
    grid.getByRole('button', { name: 'Open Referral 1' })
  ).toBeVisible();
});

test('Referrals restores the preferred List layout after mobile Pivot and Charts', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 850 });
  await page.setContent('<html><body><div id="root"></div></body></html>');
  await page.addScriptTag({ content: bundle });
  const list = page.getByRole('button', { name: 'List', exact: true });
  await list.click();
  await page.getByRole('button', { name: 'Charts', exact: true }).click();
  await expect(
    page.getByText(/Use Pivot to group and summarize/)
  ).toBeVisible();
  await page.getByRole('button', { name: 'Pivot', exact: true }).click();
  const pivot = page.getByRole('switch', { name: 'Pivot', exact: true });
  await pivot.check();
  await expect(list).toBeDisabled();
  await expect(
    page.getByRole('button', { name: 'Grid', exact: true })
  ).toHaveAttribute('aria-pressed', 'true');
  await expect(
    page.getByRole('button', { name: 'Open Referral 0' })
  ).toHaveCount(0);
  await pivot.uncheck();
  await expect(list).toHaveAttribute('aria-pressed', 'true');
  await expect(
    page.getByRole('button', { name: 'Open Referral 0' })
  ).toBeVisible();
  await page.getByRole('button', { name: 'Toggle configuration' }).click();
  await page.setViewportSize({ width: 900, height: 850 });
  await expect(list).toHaveAttribute('aria-pressed', 'true');
});

test('native Referrals grid mounts and resets incompatible reporting data', async ({
  page,
}) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.setContent('<html><body><div id="root"></div></body></html>');
  await page.addScriptTag({ content: bundle });
  await expect(page.getByRole('grid')).toBeVisible();
  await page.getByRole('button', { name: 'Export', exact: true }).click();
  await expect(
    page.getByRole('menuitem', { name: 'Download as CSV', exact: true })
  ).toBeVisible();
  await expect(
    page.getByRole('menuitem', { name: 'Download as Excel', exact: true })
  ).toBeVisible();
  await expect(
    page.getByRole('menuitem', { name: 'Print', exact: true })
  ).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByText('Referral 0', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Search', exact: true }).click();
  await page.getByRole('searchbox').first().fill(' REFERRAL 0 ');
  await expect(page.getByText('Referral 1', { exact: true })).toHaveCount(0);
  await expect(page.getByText('Referral 0', { exact: true })).toBeVisible();
  await page.getByRole('searchbox').first().fill('');
  await expect(page.getByText('Referral 1', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: /pivot/i }).click();
  await expect(
    page.getByText('Program', { exact: true }).first()
  ).toBeVisible();
  await page.getByRole('switch', { name: 'Pivot', exact: true }).check();
  await expect(
    page.getByRole('switch', { name: 'Pivot', exact: true })
  ).toBeChecked();
  await page
    .locator('.MuiDataGrid-pivotPanelField')
    .filter({ has: page.getByText('Program', { exact: true }) })
    .dragTo(page.locator('[data-section="rows"]'));
  await page
    .locator('.MuiDataGrid-pivotPanelField')
    .filter({ has: page.getByText('Referral count', { exact: true }) })
    .dragTo(page.locator('[data-section="values"]'));
  await expect(
    page.getByRole('gridcell').filter({ hasText: /^3$/ }).first()
  ).toBeVisible();
  await page.getByRole('gridcell').filter({ hasText: /^3$/ }).first().click();
  await expect(page.locator('output')).toHaveText('');
  await page.getByRole('button', { name: 'Toggle authorized rows' }).click();
  await expect(page.getByText('Referral 0', { exact: true })).toHaveCount(0);
  await page.getByRole('button', { name: 'Toggle authorized rows' }).click();
  await expect(page.getByText('Referral 0', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: /pivot/i }).click();
  await page.getByRole('switch', { name: 'Pivot', exact: true }).check();
  await page
    .locator('.MuiDataGrid-pivotPanelField')
    .filter({ has: page.getByText('Program', { exact: true }) })
    .dragTo(page.locator('[data-section="rows"]'));
  await page
    .locator('.MuiDataGrid-pivotPanelField')
    .filter({ has: page.getByText('Referral count', { exact: true }) })
    .dragTo(page.locator('[data-section="values"]'));
  await expect(
    page.getByRole('gridcell').filter({ hasText: /^3$/ }).first()
  ).toBeVisible();
  await page.getByRole('button', { name: 'Toggle configuration' }).click();
  await expect(page.getByText('Referral 0', { exact: true })).toBeVisible();
  await page.getByText('Referral 0', { exact: true }).click();
  await expect(page.locator('output')).toHaveText('0');
  await page.getByRole('button', { name: /pivot/i }).click();
  await expect(page.getByText('Program', { exact: true })).toHaveCount(0);
  expect(errors).toEqual([]);
});
