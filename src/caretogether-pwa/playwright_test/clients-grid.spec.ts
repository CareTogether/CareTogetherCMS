import { readFile } from 'node:fs/promises';
import { expect, test } from './support/fixtures';
import { ATLANTIS_ROUTE } from './support/constants';

test.describe('clients grid @pr', () => {
  test('switches between flat client records and the family tree', async ({
    page,
  }) => {
    await page.route('**/api/**', (route) =>
      ['GET', 'OPTIONS'].includes(route.request().method())
        ? route.fallback()
        : route.abort()
    );
    await page.setViewportSize({ width: 599, height: 850 });
    await page.goto(`${ATLANTIS_ROUTE}clients`);
    const view = page.getByRole('group', { name: 'Client view' });
    const list = view.getByRole('button', { name: 'List' });
    const table = view.getByRole('button', { name: 'Grid' });
    await expect(list).toHaveAttribute('aria-pressed', 'true');
    await page.setViewportSize({ width: 600, height: 850 });
    await expect(table).toHaveAttribute('aria-pressed', 'true');
    await expect(page.getByRole('treegrid')).toBeVisible();
    await list.press('Enter');
    await page.setViewportSize({ width: 1000, height: 850 });
    await expect(list).toHaveAttribute('aria-pressed', 'true');
    await page.getByRole('button', { name: 'Search', exact: true }).click();
    const search = page.getByRole('toolbar').getByRole('searchbox');
    await search.fill('Doe');
    const family = page.getByRole('button', {
      name: /^Open family Doe Family$/i,
    });
    const person = page.getByRole('button', {
      name: 'Open family for Eric Doe',
    });
    for (const width of [320, 390]) {
      await page.setViewportSize({ width, height: 850 });
      await expect(family).toBeVisible();
      await expect(person).toBeVisible();
      await expect
        .poll(() =>
          page.evaluate(
            () => document.documentElement.scrollWidth <= innerWidth
          )
        )
        .toBe(true);
    }
    await page.getByRole('combobox', { name: 'Sort clients' }).click();
    await page
      .getByRole('option', { name: 'Family (descending)', exact: true })
      .click();
    await expect(
      page.getByRole('combobox', { name: 'Sort clients' })
    ).toHaveText('Family (descending)');
    const personRow = page.getByRole('row').filter({ has: person });
    await personRow.getByRole('gridcell').press('Shift+Space');
    await expect(personRow).toHaveAttribute('aria-selected', 'true');
    await table.click();
    await expect(search).toHaveValue('Doe');
    const tree = page.getByRole('treegrid');
    await expect(
      tree.getByRole('columnheader', { name: /^Family(?: Sort)?$/ })
    ).toHaveAttribute('aria-sort', 'descending');
    const doe = tree
      .getByRole('row')
      .filter({ hasText: 'Doe Family' })
      .filter({
        has: page.getByRole('button', { name: /children/i }),
      });
    const expand = doe.getByRole('button', { name: 'see children' });
    if (await expand.isVisible()) await expand.click();
    await expect(
      tree.getByText('Eric Doe', { exact: false }).last()
    ).toBeVisible();
    await doe.getByRole('button', { name: 'hide children' }).click();
    await list.click();
    await expect(family).toBeVisible();
    await expect(personRow).toHaveAttribute('aria-selected', 'true');
    await expect(search).toHaveValue('Doe');
    await page.getByRole('button', { name: 'Export', exact: true }).click();
    const [download] = await Promise.all([
      page.waitForEvent('download'),
      page.getByRole('menuitem', { name: 'Download as CSV' }).click(),
    ]);
    const csv = await readFile(await download.path(), 'utf8');
    expect(csv).toMatch(/^\uFEFF?Family,/);
    expect(csv.trim().split(/\r?\n/)).toHaveLength(2);
    expect(csv).toContain('Eric Doe');
    await person.press('Enter');
    await expect(page).toHaveURL(
      /\/families\/11111111-1111-1111-1111-111111111111$/
    );
  });

  test('expands a persisted quick search when the page loads', async ({
    page,
  }) => {
    await page.goto(`${ATLANTIS_ROUTE}clients`);

    const gridToolbar = page.getByRole('toolbar');
    const searchButton = gridToolbar.getByRole('button', {
      name: /^search$/i,
    });
    await expect(searchButton).toBeVisible();
    await searchButton.click();

    const searchInput = gridToolbar.getByRole('searchbox');
    const searchText = 'persisted-search-probe';
    await searchInput.fill(searchText);
    await expect(searchInput).toHaveValue(searchText);
    await expect
      .poll(() =>
        page.evaluate(
          (expectedSearchText) =>
            Object.entries(localStorage).some(
              ([key, value]) =>
                key.includes(':clients:') && value.includes(expectedSearchText)
            ),
          searchText
        )
      )
      .toBe(true);

    await page.reload();

    await expect(searchInput).toBeVisible();
    await expect(searchInput).toHaveValue(searchText);
  });
});
