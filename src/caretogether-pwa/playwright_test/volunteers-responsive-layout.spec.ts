import { expect, test } from './support/fixtures';
import { ATLANTIS_ROUTE } from './support/constants';
import { expectNoHorizontalOverflow } from './support/layout';

const familyId = '3ec519ec-a262-4047-b8ef-5ad8c00a2495';
const personId = '11768904-7738-430a-81b8-fbd7b4168f11';

test.beforeEach(async ({ page }) => {
  await page.route('**/api/**', (route) =>
    ['GET', 'OPTIONS'].includes(route.request().method())
      ? route.fallback()
      : route.abort()
  );
});

test('Volunteers defaults to a flat List and restores the family tree @pr', async ({
  page,
}) => {
  await page.setViewportSize({ width: 599, height: 850 });
  await page.goto(`${ATLANTIS_ROUTE}volunteers`);
  const view = page.getByRole('group', { name: 'Volunteer view' });
  const list = view.getByRole('button', { name: 'List' });
  const table = view.getByRole('button', { name: 'Grid' });
  await expect(list).toHaveAttribute('aria-pressed', 'true');
  await page.setViewportSize({ width: 600, height: 850 });
  await expect(table).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByRole('treegrid')).toBeVisible();
  await page.setViewportSize({ width: 390, height: 850 });
  await expect(list).toHaveAttribute('aria-pressed', 'true');
  await list.press('Enter');
  await page.setViewportSize({ width: 900, height: 850 });
  await expect(list).toHaveAttribute('aria-pressed', 'true');

  const grid = page.getByRole('grid');
  await page.getByRole('button', { name: 'Search', exact: true }).click();
  await page.getByRole('toolbar').getByRole('searchbox').fill('Brambleswift');
  const family = grid.locator(`[role="row"][data-id="${familyId}"]`);
  const person = grid.locator(
    `[role="row"][data-id="${familyId}:adult:${personId}"]`
  );
  const openFamily = family.getByRole('button', {
    name: 'Open family Brambleswift Family',
    exact: true,
  });
  for (const width of [320, 390]) {
    await page.setViewportSize({ width, height: 850 });
    await expectNoHorizontalOverflow(page);
    await expect(openFamily).toBeVisible();
  }
  await expect(person).toBeVisible();
  await expect(person.getByRole('checkbox')).toHaveCount(0);
  const checkbox = family.getByRole('checkbox', {
    name: 'Select row',
    exact: true,
  });
  await expect(checkbox).toBeEnabled();
  await checkbox.check();
  await expect(family).toHaveAttribute('aria-selected', 'true');
  await table.click();
  const tree = page.getByRole('treegrid');
  await expect(tree.getByRole('row', { selected: true })).toHaveAttribute(
    'data-id',
    familyId
  );
  const treeFamily = tree.getByRole('row', { selected: true });
  await treeFamily.getByRole('button', { name: 'see children' }).click();
  await expect(
    tree.locator(`[role="row"][aria-level="2"][data-id="${familyId}:adult:${personId}"]`)
  ).toBeVisible();
  await treeFamily.getByRole('button', { name: 'hide children' }).click();
  await list.click();
  const selectedFamily = grid.getByRole('row', { selected: true });
  await expect(selectedFamily).toHaveAttribute('data-id', familyId);
  await openFamily.press('Enter');
  await expect
    .poll(() => new URL(page.url()).pathname.endsWith(`/families/${familyId}`))
    .toBe(true);
});

test('Volunteers keeps wide columns and Pivot contained on mobile @pr', async ({
  page,
}) => {
  const width = 375;
  await page.setViewportSize({ width, height: 500 });
  await page.goto(`${ATLANTIS_ROUTE}volunteers`);

  const heading = page.getByRole('heading', {
    name: 'Volunteers',
    exact: true,
  });
  const add = page.getByRole('button', { name: 'Add Volunteer Family' });
  const grid = page.locator('.MuiDataGrid-root');
  const view = page.getByRole('group', { name: 'Volunteer view' });
  const list = view.getByRole('button', { name: 'List' });
  const table = view.getByRole('button', { name: 'Grid' });
  await expect(list).toHaveAttribute('aria-pressed', 'true');
  await table.click();
  await expect(table).toHaveAttribute('aria-pressed', 'true');
  await expect(heading).toBeVisible();
  await expect(add).toBeInViewport();
  await expect(grid).toBeInViewport();
  await expect(grid.getByRole('treegrid')).toBeVisible();
  await expect(grid.getByRole('columnheader').first()).toBeInViewport();

  await expectNoHorizontalOverflow(page);
  const scroller = grid.locator('.MuiDataGrid-virtualScroller');
  await scroller.scrollIntoViewIfNeeded();
  await expect(scroller).toBeInViewport();
  const firstRow = grid.locator('.MuiDataGrid-row').first();
  await firstRow.scrollIntoViewIfNeeded();
  await expect(firstRow).toBeInViewport();
  await expect
    .poll(() =>
      scroller.evaluate((element) => {
        element.scrollTop = element.scrollHeight;
        return (
          Math.abs(
            element.scrollHeight - element.clientHeight - element.scrollTop
          ) <= 1
        );
      })
    )
    .toBe(true);
  await expect(grid.locator('.MuiDataGrid-row').last()).toBeInViewport();

  await expect
    .poll(() =>
      scroller.evaluate((element) => {
        element.scrollLeft = element.scrollWidth;
        return element.scrollLeft;
      })
    )
    .toBeGreaterThan(0);
  await expectNoHorizontalOverflow(page);

  const pivot = grid.getByRole('button', { name: 'Pivot', exact: true });
  await pivot.scrollIntoViewIfNeeded();
  await pivot.focus();
  await pivot.press('Enter');
  const sidebar = page.locator('.MuiDataGrid-sidebar');
  await expect(sidebar).toBeVisible();
  await expect
    .poll(async () => {
      const bounds = await sidebar.boundingBox();
      return Boolean(
        bounds && bounds.x >= 0 && bounds.x + bounds.width <= width + 1
      );
    })
    .toBe(true);
  await expectNoHorizontalOverflow(page);
  await sidebar.getByRole('button', { name: /close/i }).click();
  await expect(sidebar).toHaveCount(0);
  await add.scrollIntoViewIfNeeded();
  await expect(add).toBeInViewport();
});
