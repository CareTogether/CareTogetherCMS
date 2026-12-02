import { expect, test } from './support/fixtures';
import { openAtlantisHome, sideNavigation } from './support/navigation';
import {
  createClientFamilyForReferral,
  createReferral,
  openCaseForReferral,
  openReferralsFromSideNavigation,
} from './support/referrals';

test.describe('referral workflow @workflow @pr', () => {
  test('creates a referral, client family and case, then adds a child without a DOB', async ({
    page,
  }) => {
    test.setTimeout(180_000);

    const timestamp = Date.now();
    const referralTitle = `Playwright Referral ${timestamp}`;
    const referralComment = `Created by Playwright referral workflow ${timestamp}`;
    const adultFirstName = 'Playwright';
    const adultLastName = `Client ${timestamp}`;

    await openAtlantisHome(page);
    await openReferralsFromSideNavigation(page);
    await createReferral(page, {
      title: referralTitle,
      comment: referralComment,
    });
    const familyName = await createClientFamilyForReferral(page, {
      firstName: adultFirstName,
      lastName: adultLastName,
    });
    await openCaseForReferral(page);

    await page
      .getByRole('button', { name: `${familyName} Family`, exact: true })
      .click();
    await page.getByRole('button', { name: 'Child', exact: true }).click();
    const addChildTitle = page.getByRole('heading', { name: /^Add Child to / });
    await expect(addChildTitle).toBeVisible();
    await page.getByLabel(/first name/i).fill('Child');
    await page.getByLabel(/last name/i).fill(adultLastName);

    const saveChild = page.getByRole('button', {
      name: 'Add to Family',
      exact: true,
    });
    await expect(saveChild).toBeEnabled();
    const picker = page.getByRole('group', {
      name: /Date of birth/,
    });
    await picker
      .getByRole('spinbutton', { name: 'Month', exact: true })
      .fill('02');
    await saveChild.click({ force: true });
    await expect(saveChild).toBeDisabled();
    await expect(addChildTitle).toBeVisible();

    await page.getByRole('button', { name: 'Cancel', exact: true }).click();
    await expect(addChildTitle).toHaveCount(0);
    await page.getByRole('button', { name: 'Child', exact: true }).click();
    await page.getByLabel(/first name/i).fill('Child');
    await page.getByLabel(/last name/i).fill(adultLastName);
    await saveChild.click();
    await expect(addChildTitle).toHaveCount(0);
    await page.reload();

    // Client-only families have no family-level role, so a child's missing
    // date of birth is not flagged in the inbox.
    await sideNavigation(page).getByRole('button', { name: /inbox/i }).click();
    await expect(page).toHaveURL(/\/inbox/);
    await expect(
      page.getByRole('button').filter({
        hasText: `Missing child date of birth: Child ${adultLastName}`,
      })
    ).toHaveCount(0);
  });
});
