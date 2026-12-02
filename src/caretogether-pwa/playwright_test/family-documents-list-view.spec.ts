import type { Page } from '@playwright/test';
import {
  FamilyRecordsAggregate,
  Permission,
  RecordsAggregate,
  UploadedDocumentInfo,
} from '../src/GeneratedClient';
import { ATLANTIS_LOCATION_ID, ATLANTIS_ROUTE } from './support/constants';
import { expect, test } from './support/fixtures';

const familyId = '11111111-1111-1111-1111-111111111111';
const documents = [
  new UploadedDocumentInfo({
    uploadedDocumentId: '11111111-0000-0000-0000-000000000001',
    uploadedFileName: 'Alpha.pdf',
    timestampUtc: new Date('2025-01-01T12:00:00Z'),
    userId: '11111111-0000-0000-0000-000000000003',
  }),
  new UploadedDocumentInfo({
    uploadedDocumentId: '11111111-0000-0000-0000-000000000002',
    uploadedFileName: 'Zulu.zip',
    timestampUtc: new Date('2025-02-01T12:00:00Z'),
    userId: '11111111-0000-0000-0000-000000000003',
  }),
];

test.beforeEach(async ({ page }) => {
  await page.route('**/api/**', (route) => {
    const method = route.request().method();
    return method === 'GET' || method === 'OPTIONS'
      ? route.fallback()
      : route.abort();
  });
});

async function openDocuments(
  page: Page,
  width: number,
  access: 'full' | 'metadata' | 'empty' = 'full'
) {
  await page.route(`**/${ATLANTIS_LOCATION_ID}/Records`, async (route) => {
    const response = await route.fetch();
    const records = (await response.json()).map(
      RecordsAggregate.fromJS
    ) as RecordsAggregate[];
    const target = records.find(
      (record): record is FamilyRecordsAggregate =>
        record instanceof FamilyRecordsAggregate &&
        record.family?.family?.id === familyId
    );
    expect(target?.family).toBeTruthy();
    const family = target!.family!;
    family.uploadedDocuments = access === 'empty' ? [] : documents;
    const permissions: Permission[] = (family.userPermissions ?? []).filter(
      (permission) =>
        permission !== Permission.ReadFamilyDocuments &&
        permission !== Permission.DeleteFamilyDocuments
    );
    permissions.push(Permission.ViewFamilyDocumentMetadata);
    if (access === 'full') {
      permissions.push(
        Permission.ReadFamilyDocuments,
        Permission.DeleteFamilyDocuments
      );
    }
    family.userPermissions = permissions;
    await route.fulfill({ response, json: records });
  });
  await page.setViewportSize({ width, height: 850 });
  await page.goto(`${ATLANTIS_ROUTE}families/${familyId}`);
  await selectDocuments(page, width);
  return page.locator('.MuiDataGrid-root');
}

async function selectDocuments(page: Page, width: number) {
  if (width < 600) {
    await page.getByRole('combobox', { name: 'Section' }).click();
    await page.getByRole('option', { name: /^Documents/ }).click();
  } else {
    await page.getByRole('tab', { name: /^Documents/ }).click();
  }
}

test('Family Documents follows the 600px breakpoint until explicitly switched', async ({
  page,
}) => {
  const grid = await openDocuments(page, 599);
  const list = page.getByRole('button', { name: 'List', exact: true });
  const table = page.getByRole('button', { name: 'Grid', exact: true });
  const header = grid.getByRole('columnheader', { name: 'Document Name' });
  await expect(list).toHaveAttribute('aria-pressed', 'true');
  await expect(header).toHaveCount(0);

  await page.setViewportSize({ width: 600, height: 850 });
  await expect(table).toHaveAttribute('aria-pressed', 'true');
  await expect(header).toBeVisible();

  await page.setViewportSize({ width: 390, height: 850 });
  await expect(list).toHaveAttribute('aria-pressed', 'true');
  await table.focus();
  await table.press('Enter');
  await expect(header).toBeVisible();
  await page.setViewportSize({ width: 1100, height: 850 });
  await page.setViewportSize({ width: 390, height: 850 });
  await expect(table).toHaveAttribute('aria-pressed', 'true');

  await list.click();
  await page.setViewportSize({ width: 1100, height: 850 });
  await expect(list).toHaveAttribute('aria-pressed', 'true');
  await expect(header).toHaveCount(0);
});

test('Family Documents retains native sorting, filtering and selection across views', async ({
  page,
}) => {
  const grid = await openDocuments(page, 1100);
  await expect(
    page.getByRole('button', { name: 'Grid', exact: true })
  ).toHaveAttribute('aria-pressed', 'true');
  await page.getByRole('button', { name: 'List', exact: true }).click();
  const rows = grid.locator('.MuiDataGrid-row');
  await expect(rows.first()).toContainText('Zulu.zip');
  await page.getByRole('combobox', { name: 'Sort documents' }).click();
  await page.getByRole('option', { name: 'Document Name (ascending)' }).click();
  await expect(rows.first()).toContainText('Alpha.pdf');
  const alpha = rows.filter({ hasText: 'Alpha.pdf' });

  await grid.getByRole('button', { name: 'Search' }).click();
  const search = grid.getByRole('searchbox', { name: 'Search…', exact: true });
  await search.fill('missing document');
  await expect(grid.getByText('No results found.')).toBeVisible();
  await search.fill('Alpha');
  await expect(rows).toHaveCount(1);
  await alpha.getByRole('gridcell').press('Shift+Space');
  await expect(alpha).toHaveAttribute('aria-selected', 'true');
  await page.getByRole('button', { name: 'Grid', exact: true }).click();
  await expect(rows).toHaveCount(1);
  await expect(alpha).toHaveAttribute('aria-selected', 'true');
  await search.fill('');
  await expect(rows).toHaveCount(2);
  await expect(rows.first()).toContainText('Alpha.pdf');

  await search.fill('Alpha');
  await expect(rows).toHaveCount(1);
  await page.reload();
  await selectDocuments(page, 1100);
  await expect(search).toHaveValue('Alpha');
  await expect(rows).toHaveCount(1);
  await expect(alpha).toBeVisible();
});

test('Family Documents opens preview by row and keyboard and keeps document actions', async ({
  page,
}) => {
  let finishPreview!: () => void;
  const previewPending = new Promise<void>((resolve) => {
    finishPreview = resolve;
  });
  await page.route('**/Files/family/**', async (route) => {
    if (new URL(route.request().url()).searchParams.get('inline') === 'true') {
      await previewPending;
      await route.fulfill({ status: 404, body: '' });
      return;
    }
    await route.fulfill({ json: new URL('/family-test.pdf', page.url()).href });
  });
  await page.route('**/family-test.pdf', (route) =>
    route.fulfill({
      headers: { 'Content-Disposition': 'attachment; filename="Alpha.pdf"' },
      contentType: 'application/pdf',
      body: '%PDF-1.4',
    })
  );
  const grid = await openDocuments(page, 390);
  const alpha = grid.getByRole('row').filter({ hasText: 'Alpha.pdf' });
  const preview = alpha.getByRole('button', { name: 'Preview Alpha.pdf' });
  const download = alpha.getByRole('button', { name: 'Download Alpha.pdf' });
  const remove = alpha.getByRole('button', { name: 'Delete Alpha.pdf' });
  const close = page.getByRole('button', { name: 'Close document preview' });
  await expect(
    grid.getByRole('button', { name: 'Preview Zulu.zip' })
  ).toHaveCount(0);

  try {
    await alpha.getByText('Alpha.pdf', { exact: true }).click();
    await expect(close).toBeVisible();
    await expect(page.getByRole('progressbar')).toBeVisible();
  } finally {
    finishPreview();
  }
  await expect(
    page.getByText('Preview is unavailable for this document.')
  ).toBeVisible();
  await close.click();
  const zipName = grid.getByText('Zulu.zip', { exact: true });
  await zipName.click();
  await page.keyboard.press('ArrowDown');
  await expect(preview).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(close).toBeVisible();
  await close.click();

  await zipName.click();
  await page.keyboard.press('ArrowDown');
  await expect(preview).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(download).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(remove).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('dialog')).toContainText("delete 'Alpha.pdf'");
  await expect(close).toHaveCount(0);
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toHaveCount(0);
  const request = page.waitForRequest(
    (req) =>
      req.url().includes('/Files/family/') &&
      new URL(req.url()).searchParams.get('inline') === 'false'
  );
  const downloaded = page.waitForEvent('download');
  await download.click();
  await request;
  expect((await downloaded).suggestedFilename()).toBe('Alpha.pdf');
  await expect(close).toHaveCount(0);
});

test('Family Documents respects metadata-only permissions in both views', async ({
  page,
}) => {
  const grid = await openDocuments(page, 390, 'metadata');
  const download = grid.getByRole('button', { name: 'Download Alpha.pdf' });
  await expect(download).toBeDisabled();
  await expect(
    grid.getByRole('button', { name: /^(Preview|Delete) / })
  ).toHaveCount(0);
  await grid.getByText('Alpha.pdf', { exact: true }).click();
  await expect(
    page.getByRole('button', { name: 'Close document preview' })
  ).toHaveCount(0);
  await page.getByRole('button', { name: 'Grid', exact: true }).click();
  await expect(download).toBeDisabled();
  await expect(
    grid.getByRole('button', { name: /^(Preview|Delete) / })
  ).toHaveCount(0);
});

test('Family Documents retains the empty state', async ({ page }) => {
  const grid = await openDocuments(page, 390, 'empty');
  await expect(page.getByText('No documents yet.')).toBeVisible();
  await expect(grid).toHaveCount(0);
});
