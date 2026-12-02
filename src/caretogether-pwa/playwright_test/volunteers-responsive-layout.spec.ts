import { expect, test } from './support/fixtures';
import { ATLANTIS_ROUTE } from './support/constants';
import { expectNoHorizontalOverflow } from './support/layout';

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
  for (const width of [320, 390]) {
    await page.setViewportSize({ width, height: 850 });
    await expectNoHorizontalOverflow(page);
    await expect(
      grid.getByRole('button', { name: /^Open family/ }).first()
    ).toBeVisible();
  }
  const firstFamily = grid
    .getByRole('row')
    .filter({ has: grid.getByRole('checkbox', { name: 'Select row' }) })
    .first();
  const familyId = await firstFamily.getAttribute('data-id');
  expect(familyId).toBeTruthy();
  await firstFamily.getByRole('checkbox').check();
  await expect(firstFamily).toHaveAttribute('aria-selected', 'true');
  await table.click();
  const tree = page.getByRole('treegrid');
  const expand = tree.getByRole('button', { name: 'see children' }).first();
  await expand.click();
  await expect(
    tree.locator('[role="row"][aria-level="2"]').first()
  ).toBeVisible();
  await tree.getByRole('button', { name: 'hide children' }).first().click();
  await list.click();
  const selectedFamily = grid.getByRole('row', { selected: true });
  await expect(selectedFamily).toHaveAttribute('data-id', familyId!);
  await selectedFamily
    .getByRole('button', { name: /^Open family/ })
    .press('Enter');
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
  await page
    .getByRole('group', { name: 'Volunteer view' })
    .getByRole('button', { name: 'Grid' })
    .click();
  await expect(heading).toBeVisible();
  await expect(add).toBeInViewport();
  await expect(grid).toBeInViewport();
  await expect(grid.getByRole('treegrid')).toBeVisible();
  await expect(grid.getByRole('columnheader').first()).toBeInViewport();

  await expectNoHorizontalOverflow(page);
  const scroller = grid.locator('.MuiDataGrid-virtualScroller');
  await expect(scroller).toBeInViewport();
  await expect(grid.locator('.MuiDataGrid-row').first()).toBeInViewport();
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
  await expect(add).toBeInViewport();
});
