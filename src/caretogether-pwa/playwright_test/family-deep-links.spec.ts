import { expect, test } from './support/fixtures';
import { ATLANTIS_ROUTE } from './support/constants';
import {
  FamilyRecordsAggregate,
  Permission,
  RecordsAggregate,
} from '../src/GeneratedClient';

const SKYWALKER_FAMILY_ID = '22222222-2222-2222-2222-222222222222';
const BEN_SOLO_PERSON_ID = '77777777-7777-7777-7777-777777777777';
const DOE_FAMILY_ID = '11111111-1111-1111-1111-111111111111';
const DOE_V1_CASE_ID = '11111111-1111-1111-1111-111111111111';
const DOE_ARRANGEMENT_ID = '11111111-1111-1111-1111-111111111111';

function familyRoute(familyId: string, searchParams?: URLSearchParams) {
  const search = searchParams?.size ? `?${searchParams.toString()}` : '';
  return `${ATLANTIS_ROUTE}families/${familyId}${search}`;
}

test.describe('family quick actions @pr', () => {
  for (const [notes, upload] of [
    [true, true],
    [true, false],
    [false, true],
    [false, false],
  ]) {
    test(`quick action permissions notes=${notes}, upload=${upload}`, async ({
      page,
    }) => {
      await page.setViewportSize({ width: 390, height: 900 });
      await page.route('**/Records', async (route) => {
        const response = await route.fetch();
        const records = (await response.json()).map(
          RecordsAggregate.fromJS
        ) as RecordsAggregate[];
        const target = records.find(
          (record) =>
            record instanceof FamilyRecordsAggregate &&
            record.family?.family?.id === SKYWALKER_FAMILY_ID
        ) as FamilyRecordsAggregate;
        expect(target).toBeTruthy();
        target.family!.userPermissions = (
          target.family!.userPermissions ?? []
        ).filter(
          (permission) =>
            ![
              Permission.AddEditDraftNotes,
              Permission.AddEditOwnDraftNotes,
              Permission.UploadFamilyDocuments,
            ].includes(permission)
        );
        if (notes)
          target.family!.userPermissions.push(Permission.AddEditOwnDraftNotes);
        if (upload)
          target.family!.userPermissions.push(Permission.UploadFamilyDocuments);
        await route.fulfill({ response, json: records });
      });
      await page.goto(familyRoute(SKYWALKER_FAMILY_ID));
      await expect(
        page.getByRole('button', { name: 'family actions', exact: true })
      ).toBeVisible();
      await expect(
        page.getByRole('toolbar', { name: 'Record actions', exact: true })
      ).toHaveCount(notes || upload ? 1 : 0);

      for (const [allowed, name, heading] of [
        [notes, 'Add note', 'Add New Note'],
        [upload, 'Upload', 'Upload Family Documents'],
      ] as const) {
        const action = page.getByRole('button', { name, exact: true });
        await expect(action).toHaveCount(allowed ? 1 : 0);
        if (!allowed) continue;

        await action.click();
        const drawer = page.locator('.MuiDrawer-root').filter({
          has: page.getByRole('heading', { name: heading, exact: true }),
        });
        await expect(drawer).toBeVisible();
        await drawer
          .getByRole('button', { name: 'Cancel', exact: true })
          .click();
        await expect(drawer).toBeHidden();
      }
    });
  }
});

test('retains a Family V2 primary-contact draft through sections and header remounts @pr', async ({
  page,
}) => {
  let saveRequests = 0;
  await page.route('**/Records/atomicRecordsCommand', async (route) => {
    saveRequests += 1;
    await route.abort();
  });
  await page.setViewportSize({ width: 599, height: 900 });
  await page.goto(familyRoute(SKYWALKER_FAMILY_ID));

  const header = page.locator('[data-tour="family-screen-header"]');
  const edit = header.getByRole('button', { name: 'Edit', exact: true });
  await edit.click();
  const contact = header.getByRole('combobox', { name: 'Primary Contact' });
  const original = await contact.innerText();
  await contact.click();
  const alternative = page
    .getByRole('option')
    .and(page.locator(':not([aria-disabled="true"])'))
    .filter({ hasNotText: original })
    .first();
  const draft = await alternative.innerText();
  await alternative.click();
  await expect(contact).toHaveText(draft);

  const section = page.locator('#family-screen-section-select');
  await section.click();
  await page.getByRole('option', { name: /^Documents/ }).click();
  await expect(contact).toHaveCount(0);
  await section.click();
  await page.getByRole('option', { name: /^Overview/ }).click();
  await expect(contact).toHaveText(draft);

  for (const width of [600, 1200, 599]) {
    await page.setViewportSize({ width, height: 900 });
    await expect(contact).toHaveText(draft);
    await expect(header.getByRole('button', { name: 'Save' })).toBeEnabled();
  }
  expect(saveRequests).toBe(0);

  await header.getByRole('button', { name: 'Cancel' }).click();
  await edit.click();
  await expect(contact).toHaveText(original);
  await expect(header.getByRole('button', { name: 'Save' })).toBeDisabled();
  expect(saveRequests).toBe(0);
});

test.describe('family deep links @pr', () => {
  test('opens and closes the family member drawer from familyMemberId', async ({
    page,
  }) => {
    const searchParams = new URLSearchParams({
      familyMemberId: BEN_SOLO_PERSON_ID,
      source: 'playwright',
    });

    await page.goto(familyRoute(SKYWALKER_FAMILY_ID, searchParams));

    await expect(page.getByRole('heading', { name: 'Ben Solo' })).toBeVisible();
    await expect(
      page.getByRole('button', { name: 'Close family member drawer' })
    ).toBeVisible();

    await page
      .getByRole('button', { name: 'Close family member drawer' })
      .click();

    await expect(page.getByRole('heading', { name: 'Ben Solo' })).toHaveCount(
      0
    );
    await expect(page).toHaveURL(/source=playwright/);
    await expect(page).not.toHaveURL(/familyMemberId=/);
  });

  test('ignores an invalid familyMemberId', async ({ page }) => {
    const searchParams = new URLSearchParams({
      familyMemberId: 'not-a-real-person',
    });

    await page.goto(familyRoute(SKYWALKER_FAMILY_ID, searchParams));

    await expect(
      page.getByRole('button', { name: 'Close family member drawer' })
    ).toHaveCount(0);
  });

  test('opens and closes the arrangement drawer from arrangementId', async ({
    page,
  }) => {
    const searchParams = new URLSearchParams({
      v1CaseId: DOE_V1_CASE_ID,
      arrangementId: DOE_ARRANGEMENT_ID,
    });

    await page.goto(familyRoute(DOE_FAMILY_ID, searchParams));

    await expect(
      page.getByRole('button', { name: 'close arrangement details' })
    ).toBeVisible();

    await page
      .getByRole('button', { name: 'close arrangement details' })
      .click();

    await expect(
      page.getByRole('button', { name: 'close arrangement details' })
    ).toHaveCount(0);
    await expect(page).toHaveURL(/v1CaseId=/);
    await expect(page).not.toHaveURL(/arrangementId=/);
  });

  test('opens the arrangement drawer from a Calendar event', async ({
    page,
  }) => {
    await page.goto(`${ATLANTIS_ROUTE}calendar`);

    await page.getByRole('button', { name: /previous/i }).click();
    const safetyVisit = page.getByText(
      '✅ Eric Doe - Family Coach Safety Visit',
      { exact: true }
    );

    if (!(await safetyVisit.isVisible())) {
      const eventDay = page.getByRole('gridcell').filter({
        has: page.getByText('14', { exact: true }),
      });
      await eventDay.getByRole('button', { name: /more/i }).click();
    }

    await safetyVisit.click();

    await expect(page).toHaveURL(new RegExp(`v1CaseId=${DOE_V1_CASE_ID}`));
    await expect(page).toHaveURL(
      new RegExp(`arrangementId=${DOE_ARRANGEMENT_ID}`)
    );
    await expect(
      page.getByRole('button', { name: 'close arrangement details' })
    ).toBeVisible();
  });
});
