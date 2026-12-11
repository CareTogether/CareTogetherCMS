import type { APIRequestContext, APIResponse, Page } from '@playwright/test';
import { expect, test } from './support/fixtures';
import {
  ATLANTIS_LOCATION_ID,
  ATLANTIS_ORGANIZATION_ID,
  ATLANTIS_ROUTE,
  EL_DORADO_LOCATION_ID,
  locationRoute,
} from './support/constants';
import {
  AssignedIndividualVolunteer,
  EffectiveLocationPolicy,
  FamilyRecordsAggregate,
  FunctionAssignmentPolicy,
  Permission,
  RecordsAggregate,
} from '../src/GeneratedClient';
import {
  FAMILY_SCREEN_V2_EARLY_ACCESS_FEATURE_FLAG,
  FUNCTION_ASSIGNMENTS_FEATURE_FLAG,
} from '../src/featureFlags';

const familyId = '11111111-1111-1111-1111-111111111111';
const historicalCaseId = familyId;
const openCaseId = '22222222-2222-2222-2222-222222222222';
const firstPersonId = '55555555-5555-5555-5555-555555555555';
const secondPersonId = '66666666-6666-6666-6666-666666666666';
const assignmentRole = 'Case Manager';
const coordinatorRole = 'Case Coordinator';
const removedPolicyRole = 'Policy Removal Test';
const policyPath =
  `/api/${ATLANTIS_ORGANIZATION_ID}/${ATLANTIS_LOCATION_ID}` +
  '/Configuration/policy';
const recordsCommandPath =
  `/api/${ATLANTIS_ORGANIZATION_ID}/${ATLANTIS_LOCATION_ID}` +
  '/Records/atomicRecordsCommand';

function assignmentField(page: Page, role = assignmentRole) {
  return page.getByRole('group', { name: role, exact: true });
}

function selectedCaseUrl(caseId: string) {
  return new RegExp(`[?&]v1CaseId=${caseId}(?:&|$)`);
}

async function clearAssignedPerson(page: Page, expectedName: string) {
  const input = page.getByRole('combobox', { name: 'Assigned person' });
  await expect(input).toHaveValue(expectedName);
  await input.focus();
  await page.getByRole('button', { name: 'Clear', exact: true }).click();
}

const featureFlags = {
  [FAMILY_SCREEN_V2_EARLY_ACCESS_FEATURE_FLAG]: true,
  [FUNCTION_ASSIGNMENTS_FEATURE_FLAG]: true,
};

type AssignmentCommand = {
  discriminator: string;
  familyId: string;
  referralId: string;
  personId: string;
  assignmentRole: string;
};

type AssignmentSetupOptions = {
  access?: 'view' | 'none';
  unassigned?: boolean;
  noCase?: boolean;
  commandRole?: string;
  beforeAssignResponse?: () => Promise<void>;
};

// Use the seeded assignments by default. Only override data for scenarios the
// shared dataset does not represent, and mock writes so editing tests are
// repeatable without changing that dataset.
async function prepareAssignments(
  page: Page,
  options: AssignmentSetupOptions = {}
) {
  const commands: AssignmentCommand[] = [];
  let target: FamilyRecordsAggregate | undefined;
  const needsRecordsOverride =
    options.access !== undefined ||
    options.unassigned ||
    options.noCase ||
    options.commandRole !== undefined;
  if (needsRecordsOverride) {
    await page.route('**/Records', async (route) => {
      if (!route.request().url().includes(`/${ATLANTIS_LOCATION_ID}/`)) {
        await route.continue();
        return;
      }
      const response = await route.fetch();
      const records = (await response.json()).map(
        RecordsAggregate.fromJS
      ) as RecordsAggregate[];
      target = records.find(
        (record) =>
          record instanceof FamilyRecordsAggregate &&
          record.family?.family?.id === familyId
      ) as FamilyRecordsAggregate;
      expect(target, 'Seeded Doe family exists').toBeTruthy();
      const family = target.family!;
      if (options.access !== undefined) {
        family.userPermissions = (family.userPermissions ?? []).filter(
          (permission) =>
            permission !== Permission.ViewV1CaseFunctionAssignments &&
            permission !== Permission.EditV1CaseFunctionAssignments
        );
        if (options.access === 'view')
          family.userPermissions.push(Permission.ViewV1CaseFunctionAssignments);
      }
      const openCase = family.partneringFamilyInfo!.openV1Case!;
      if (options.unassigned) {
        openCase.assignedIndividualVolunteers =
          openCase.assignedIndividualVolunteers?.filter(
            (assignment) => assignment.assignmentRole !== assignmentRole
          ) ?? [];
      }
      if (options.noCase) {
        family.partneringFamilyInfo!.openV1Case = undefined;
        family.partneringFamilyInfo!.closedV1Cases = [];
      }
      await route.fulfill({ response, json: records });
    });
  }
  if (options.commandRole !== undefined) {
    await page.route('**/Records/atomicRecordsCommand', async (route) => {
      const body = route.request().postDataJSON();
      expect(body.discriminator).toBe('ReferralRecordsCommand');
      const command = body.command as AssignmentCommand;
      commands.push(command);
      expect(command.familyId).toBe(familyId);
      expect(command.assignmentRole).toBe(options.commandRole);
      expect(target, 'Seeded Doe family was loaded').toBeTruthy();
      const info = target!.family!.partneringFamilyInfo!;
      const selectedCase = [info.openV1Case!, ...info.closedV1Cases!].find(
        (v1Case) => v1Case.id === command.referralId
      )!;
      expect(selectedCase, 'Command targets an existing case').toBeTruthy();
      const assignments = selectedCase.assignedIndividualVolunteers ?? [];
      if (command.discriminator === 'UnassignIndividualVolunteer') {
        selectedCase.assignedIndividualVolunteers = assignments.filter(
          (assignment) =>
            assignment.personId !== command.personId ||
            assignment.assignmentRole !== command.assignmentRole
        );
      } else {
        expect(command.discriminator).toBe('AssignIndividualVolunteer');
        selectedCase.assignedIndividualVolunteers = assignments.concat(
          AssignedIndividualVolunteer.fromJS({
            ...command,
            assignedAtUtc: new Date().toISOString(),
          })
        );
        await options.beforeAssignResponse?.();
      }
      await route.fulfill({ json: [target] });
    });
  }
  return commands;
}

async function expectSuccessfulResponse(
  response: APIResponse,
  operation: string
) {
  const responseBody = await response.text();
  expect(
    response.ok(),
    `${operation} failed with ${response.status()}: ${responseBody}`
  ).toBe(true);
  return responseBody;
}

async function getPolicy(
  request: APIRequestContext,
  apiOrigin: string,
  authorization: string
) {
  const response = await request.get(
    new URL(policyPath, apiOrigin).toString(),
    {
      headers: { authorization },
    }
  );
  const responseBody = await expectSuccessfulResponse(response, 'Get policy');
  return EffectiveLocationPolicy.fromJS(JSON.parse(responseBody));
}

async function setRemovedPolicyScenarioPolicy(
  request: APIRequestContext,
  apiOrigin: string,
  authorization: string,
  present: boolean
) {
  const policy = await getPolicy(request, apiOrigin, authorization);
  const policies = policy.referralPolicy!.functionAssignmentPolicies.filter(
    ({ assignmentRole }) => assignmentRole !== removedPolicyRole
  );
  policy.referralPolicy!.functionAssignmentPolicies = present
    ? policies.concat(
        FunctionAssignmentPolicy.fromJS({
          assignmentRole: removedPolicyRole,
          eligibility: {
            eligibleLocationRoles: [],
            eligibleIndividualVolunteerRoles: [],
            eligibleVolunteerFamilyRoles: [],
            eligiblePeople: [secondPersonId],
          },
        })
      )
    : policies;
  const response = await request.put(
    new URL(policyPath, apiOrigin).toString(),
    {
      headers: { authorization },
      data: policy.toJSON(),
    }
  );
  await expectSuccessfulResponse(
    response,
    present ? 'Create test policy' : 'Remove test policy'
  );
}

async function unassignRemovedPolicyScenario(
  request: APIRequestContext,
  apiOrigin: string,
  authorization: string
) {
  const response = await request.post(
    new URL(recordsCommandPath, apiOrigin).toString(),
    {
      headers: { authorization },
      data: {
        discriminator: 'ReferralRecordsCommand',
        command: {
          discriminator: 'UnassignIndividualVolunteer',
          familyId,
          referralId: openCaseId,
          personId: secondPersonId,
          assignmentRole: removedPolicyRole,
        },
      },
    }
  );
  await expectSuccessfulResponse(response, 'Remove test assignment');
}

async function captureApiAccess(page: Page) {
  const policyRequest = page.waitForRequest(
    (request) =>
      request.method() === 'GET' &&
      new URL(request.url()).pathname === policyPath
  );
  await openFamily(page);
  const capturedRequest = await policyRequest;
  const authorization = capturedRequest.headers()['authorization'];
  expect(
    authorization,
    'Policy request has an authorization header'
  ).toBeTruthy();
  return {
    apiOrigin: new URL(capturedRequest.url()).origin,
    authorization: authorization!,
  };
}

async function openFamily(page: Page, caseId = openCaseId) {
  await page.goto(`${ATLANTIS_ROUTE}families/${familyId}?v1CaseId=${caseId}`);
  await expect(page.getByRole('tab', { name: /Case History/ })).toBeVisible();
}

test.describe('UIV2 case function assignments @pr', () => {
  test.use({ featureFlags });

  for (const caseId of [openCaseId, historicalCaseId]) {
    test(`displays, changes and clears Case Manager on case ${caseId}`, async ({
      page,
    }) => {
      const commands = await prepareAssignments(page, {
        commandRole: assignmentRole,
      });
      const historical = caseId === historicalCaseId;
      const originalName = historical ? 'Leia Skywalker' : 'Han Solo';
      const replacementName = historical ? 'Han Solo' : 'Leia Skywalker';
      const originalId = historical ? secondPersonId : firstPersonId;
      const replacementId = historical ? firstPersonId : secondPersonId;
      await openFamily(page, caseId);
      await expect(assignmentField(page, 'Historical Support')).toHaveCount(
        historical ? 1 : 0
      );
      if (historical) {
        await expect(
          assignmentField(page, 'Historical Support').getByText('Han Solo', {
            exact: true,
          })
        ).toBeVisible();
        await expect(
          assignmentField(page, coordinatorRole).getByText('Not assigned', {
            exact: true,
          })
        ).toBeVisible();
      }
      await expect(
        page.getByText('Case Manager', { exact: true })
      ).toBeVisible();
      const original = assignmentField(page).getByText(originalName, {
        exact: true,
      });
      await expect(original).toBeVisible();
      expect(
        await original.evaluate((element) => !!element.closest('.ph-unmask'))
      ).toBe(false);
      await page
        .getByRole('button', { name: 'Edit Case Manager', exact: true })
        .click();
      await expect(
        page.getByRole('heading', { name: 'Edit Case Manager', exact: true })
      ).toBeVisible();
      const input = page.getByRole('combobox', { name: 'Assigned person' });
      await expect(input).toHaveValue(originalName);
      // Other configured and assigned roles must not enter this focused editor.
      await expect(page.getByRole('combobox')).toHaveCount(1);

      expect(
        await input.evaluate((element) => !!element.closest('.ph-unmask'))
      ).toBe(false);
      await input.fill(replacementName);
      const option = page.getByRole('option', {
        name: replacementName,
        exact: true,
      });
      expect(
        await option.evaluate((element) => !!element.closest('.ph-unmask'))
      ).toBe(false);
      await option.click();
      await page.getByRole('button', { name: 'Save', exact: true }).click();
      await expect(
        page.getByRole('heading', { name: 'Edit Case Manager' })
      ).toHaveCount(0);
      await expect(
        assignmentField(page).getByText(replacementName, { exact: true })
      ).toBeVisible();
      expect(
        commands.map(({ discriminator, referralId, personId }) => ({
          discriminator,
          referralId,
          personId,
        }))
      ).toEqual([
        {
          discriminator: 'UnassignIndividualVolunteer',
          referralId: caseId,
          personId: originalId,
        },
        {
          discriminator: 'AssignIndividualVolunteer',
          referralId: caseId,
          personId: replacementId,
        },
      ]);
      await page
        .getByRole('button', { name: 'Edit Case Manager', exact: true })
        .click();
      await clearAssignedPerson(page, replacementName);
      await page.getByRole('button', { name: 'Save', exact: true }).click();
      await expect(
        page.getByRole('heading', { name: 'Edit Case Manager' })
      ).toHaveCount(0);
      await expect(
        assignmentField(page).getByText('Not assigned', { exact: true })
      ).toBeVisible();
      if (!historical)
        await expect(
          assignmentField(page, coordinatorRole).getByText('Han Solo', {
            exact: true,
          })
        ).toBeVisible();
      expect(commands).toHaveLength(3);
      expect(commands[2]).toMatchObject({
        discriminator: 'UnassignIndividualVolunteer',
        referralId: caseId,
        personId: replacementId,
      });
    });
  }

  test('assigns a Case Manager when none is assigned', async ({ page }) => {
    const commands = await prepareAssignments(page, {
      unassigned: true,
      commandRole: assignmentRole,
    });
    await openFamily(page);
    await expect(
      assignmentField(page).getByText('Not assigned', { exact: true })
    ).toBeVisible();
    await page
      .getByRole('button', { name: 'Edit Case Manager', exact: true })
      .click();
    await page.getByRole('combobox', { name: 'Assigned person' }).fill('Leia');
    await page
      .getByRole('option', { name: 'Leia Skywalker', exact: true })
      .click();
    await page.getByRole('button', { name: 'Save', exact: true }).click();
    await expect(
      page.getByRole('heading', { name: 'Edit Case Manager' })
    ).toHaveCount(0);
    await expect(
      assignmentField(page).getByText('Leia Skywalker', { exact: true })
    ).toBeVisible();
    expect(commands).toHaveLength(1);
    expect(commands[0]).toMatchObject({
      discriminator: 'AssignIndividualVolunteer',
      referralId: openCaseId,
      personId: secondPersonId,
    });
  });

  for (const access of ['view', 'none'] as const) {
    test(`${access} permission respects assignment visibility and editing`, async ({
      page,
    }) => {
      await prepareAssignments(page, { access });
      await openFamily(page);
      await expect(page.getByText('Case Manager', { exact: true })).toHaveCount(
        access === 'view' ? 1 : 0
      );
      await expect(
        page.getByRole('button', { name: 'Edit Case Manager', exact: true })
      ).toHaveCount(0);
      await expect(
        assignmentField(page).getByText('Han Solo', { exact: true })
      ).toHaveCount(access === 'view' ? 1 : 0);
      await expect(assignmentField(page, coordinatorRole)).toHaveCount(
        access === 'view' ? 1 : 0
      );
      await expect(
        page.getByRole('button', { name: 'Edit Case Coordinator', exact: true })
      ).toHaveCount(0);
    });
  }

  test('hides assignment fields when there is no case', async ({ page }) => {
    await prepareAssignments(page, { noCase: true });
    await openFamily(page);
    await expect(assignmentField(page)).toHaveCount(0);
    await expect(assignmentField(page, coordinatorRole)).toHaveCount(0);
    await expect(
      page.getByRole('button', { name: 'Edit Case Manager', exact: true })
    ).toHaveCount(0);
  });

  test('renders and edits another configured role independently', async ({
    page,
  }) => {
    const commands = await prepareAssignments(page, {
      commandRole: coordinatorRole,
    });
    await openFamily(page);
    const coordinator = assignmentField(page, coordinatorRole);
    await expect(coordinator).toBeVisible();
    await expect(
      coordinator.getByText('Han Solo', { exact: true })
    ).toBeVisible();
    await coordinator
      .getByRole('button', { name: 'Edit Case Coordinator', exact: true })
      .click();
    await expect(
      page.getByRole('heading', { name: 'Edit Case Coordinator', exact: true })
    ).toBeVisible();
    await expect(page.getByRole('combobox')).toHaveCount(1);
    await page.getByRole('combobox', { name: 'Assigned person' }).fill('Leia');
    await page
      .getByRole('option', { name: 'Leia Skywalker', exact: true })
      .click();
    await page.getByRole('button', { name: 'Save', exact: true }).click();
    await expect(
      page.getByRole('heading', { name: 'Edit Case Coordinator' })
    ).toHaveCount(0);
    await expect(
      coordinator.getByText('Leia Skywalker', { exact: true })
    ).toBeVisible();
    await expect(
      assignmentField(page).getByText('Han Solo', { exact: true })
    ).toBeVisible();
    expect(commands).toMatchObject([
      {
        discriminator: 'UnassignIndividualVolunteer',
        referralId: openCaseId,
        personId: firstPersonId,
        assignmentRole: coordinatorRole,
      },
      {
        discriminator: 'AssignIndividualVolunteer',
        referralId: openCaseId,
        personId: secondPersonId,
        assignmentRole: coordinatorRole,
      },
    ]);
    expect(commands).toHaveLength(2);
  });

  test('applies a late assignment response to its originating location', async ({
    page,
  }) => {
    const started = Promise.withResolvers<void>();
    const release = Promise.withResolvers<void>();
    await prepareAssignments(page, {
      commandRole: coordinatorRole,
      beforeAssignResponse: () => {
        started.resolve();
        return release.promise;
      },
    });
    const switchTo = (target: string) =>
      page.evaluate((path) => {
        window.history.pushState({}, '', path);
        window.dispatchEvent(new PopStateEvent('popstate'));
      }, target);
    const origin = `${ATLANTIS_ROUTE}families/${familyId}?v1CaseId=${openCaseId}`;
    const destination = locationRoute(
      ATLANTIS_ORGANIZATION_ID,
      EL_DORADO_LOCATION_ID
    );
    await openFamily(page);
    const coordinator = assignmentField(page, coordinatorRole);
    await coordinator
      .getByRole('button', { name: 'Edit Case Coordinator', exact: true })
      .click();
    await page.getByRole('combobox', { name: 'Assigned person' }).fill('Leia');
    await page
      .getByRole('option', { name: 'Leia Skywalker', exact: true })
      .click();
    try {
      await page.getByRole('button', { name: 'Save', exact: true }).click();
      await started.promise;
      await switchTo(destination);
      await expect(
        page.getByRole('heading', { name: 'Dashboard', level: 1, exact: true })
      ).toBeVisible();
      const response = page.waitForResponse(
        (result) =>
          result.url().endsWith(recordsCommandPath) &&
          result.request().postDataJSON().command?.discriminator ===
            'AssignIndividualVolunteer'
      );
      release.resolve();
      expect(await (await response).finished()).toBeNull();
      await expect(page).toHaveURL(destination);
      await switchTo(origin);
      await expect(
        coordinator.getByText('Leia Skywalker', { exact: true })
      ).toBeVisible();
    } finally {
      release.resolve();
    }
  });

  test('preserves an assignment after its policy is removed', async ({
    page,
    request,
  }) => {
    const { apiOrigin, authorization } = await captureApiAccess(page);

    // Make retries recover from setup or cleanup interrupted on an earlier run.
    await unassignRemovedPolicyScenario(request, apiOrigin, authorization);
    await setRemovedPolicyScenarioPolicy(
      request,
      apiOrigin,
      authorization,
      false
    );

    try {
      await setRemovedPolicyScenarioPolicy(
        request,
        apiOrigin,
        authorization,
        true
      );
      await page.reload();
      const assignment = assignmentField(page, removedPolicyRole);
      await expect(
        assignment.getByText('Not assigned', { exact: true })
      ).toBeVisible();

      await assignment
        .getByRole('button', {
          name: `Edit ${removedPolicyRole}`,
          exact: true,
        })
        .click();
      await page
        .getByRole('combobox', { name: 'Assigned person' })
        .fill('Leia');
      await page
        .getByRole('option', { name: 'Leia Skywalker', exact: true })
        .click();
      await page.getByRole('button', { name: 'Save', exact: true }).click();
      await expect(
        assignment.getByText('Leia Skywalker', { exact: true })
      ).toBeVisible();

      await setRemovedPolicyScenarioPolicy(
        request,
        apiOrigin,
        authorization,
        false
      );
      await page.reload();
      await expect(
        assignmentField(page, removedPolicyRole).getByText('Leia Skywalker', {
          exact: true,
        })
      ).toBeVisible();
      await expect(
        assignmentField(page, removedPolicyRole).getByRole('button')
      ).toHaveCount(0);
    } finally {
      try {
        await unassignRemovedPolicyScenario(request, apiOrigin, authorization);
      } finally {
        await setRemovedPolicyScenarioPolicy(
          request,
          apiOrigin,
          authorization,
          false
        );
      }
    }
  });

  test('switching selected cases retains each case assignment draft', async ({
    page,
  }) => {
    await openFamily(page);
    await page.getByRole('tab', { name: /Case History/ }).click();
    await page.getByRole('button', { name: /Closed Case/ }).click();
    await expect(page).toHaveURL(selectedCaseUrl(historicalCaseId));
    await page
      .getByRole('button', { name: 'Edit Case Manager', exact: true })
      .click();
    await clearAssignedPerson(page, 'Leia Skywalker');
    // Exercise a selection change while the modal owns focus; ordinary clicks
    // on the history list are blocked by the drawer backdrop.
    await page
      .getByRole('button', { name: /Open Case/, includeHidden: true })
      .dispatchEvent('click');
    await expect(page).toHaveURL(selectedCaseUrl(openCaseId));
    await expect(
      page.getByRole('heading', { name: 'Edit Case Manager' })
    ).toHaveCount(0);
    await page
      .getByRole('button', { name: 'Edit Case Manager', exact: true })
      .click();
    await expect(
      page.getByRole('combobox', { name: 'Assigned person' })
    ).toHaveValue('Han Solo');
    await page.getByRole('button', { name: 'Cancel', exact: true }).click();
    await expect(
      page.getByRole('dialog', { name: 'Discard assignment changes?' })
    ).toHaveCount(0);
    await page.getByRole('button', { name: /Closed Case/ }).click();
    await page
      .getByRole('button', { name: 'Edit Case Manager', exact: true })
      .click();
    await expect(
      page.getByRole('combobox', { name: 'Assigned person' })
    ).toHaveValue('');
  });

  test('preserves a dirty assignment through workspace remount and resize', async ({
    page,
  }) => {
    const commands = await prepareAssignments(page, {
      commandRole: assignmentRole,
    });
    await page.setViewportSize({ width: 600, height: 900 });
    await openFamily(page);
    await page.setViewportSize({ width: 599, height: 900 });
    const edit = page.getByRole('button', {
      name: 'Edit Case Manager',
      exact: true,
    });
    const field = page.getByRole('combobox', { name: 'Assigned person' });
    const confirmation = page.getByRole('dialog', {
      name: 'Discard assignment changes?',
    });
    await edit.click();
    await clearAssignedPerson(page, 'Han Solo');
    const workspace = page.locator('[data-tour="family-type-tools"]');
    const section = page.locator('#family-screen-section-select');
    const selectSectionBehindDrawer = async (
      value: 'documents' | 'overview'
    ) => {
      await expect(section).toHaveAttribute('aria-expanded', 'false');
      await section.dispatchEvent(
        'keydown',
        { key: 'ArrowDown' },
        { timeout: 5_000 }
      );
      await expect(section).toHaveAttribute('aria-expanded', 'true');
      const listbox = page
        .getByRole('listbox', { includeHidden: true })
        .filter({
          has: page.locator(`[role="option"][data-value="${value}"]`),
        });
      await listbox
        .locator(`[role="option"][data-value="${value}"]`)
        .dispatchEvent('click', undefined, { timeout: 5_000 });
      await expect(section).toHaveAttribute('aria-expanded', 'false');
    };
    await selectSectionBehindDrawer('documents');
    await expect(workspace).toHaveCount(0);
    await expect(field).toHaveValue('');
    await selectSectionBehindDrawer('overview');
    await expect(workspace).toHaveCount(1);
    await expect(field).toHaveValue('');
    await page.setViewportSize({ width: 600, height: 900 });
    await expect(field).toHaveValue('');
    await page.getByRole('button', { name: 'Cancel', exact: true }).click();
    await expect(confirmation).toBeVisible();
    await confirmation.getByRole('button', { name: 'Keep editing' }).click();
    await expect(confirmation).toBeHidden();
    await expect(field).toHaveValue('');

    await page.keyboard.press('Escape');
    await expect(confirmation).toBeVisible();
    await confirmation.getByRole('button', { name: 'Keep editing' }).click();
    await expect(confirmation).toBeHidden();
    const drawer = page.locator('.MuiDrawer-root').filter({
      has: page.getByRole('heading', {
        name: 'Edit Case Manager',
        exact: true,
      }),
    });
    const backdrop = drawer.locator('.MuiBackdrop-root');
    const paperBox = await drawer.locator('.MuiDrawer-paper').boundingBox();
    const backdropBox = await backdrop.boundingBox();
    if (!paperBox || !backdropBox)
      throw new Error('The assignment drawer or backdrop is not visible');
    const exposedWidth = paperBox.x - backdropBox.x;
    expect(exposedWidth).toBeGreaterThan(0);
    await backdrop.click({
      position: {
        x: exposedWidth / 2,
        y: paperBox.y + paperBox.height / 2 - backdropBox.y,
      },
      timeout: 5_000,
    });
    await expect(confirmation).toBeVisible();
    await confirmation.getByRole('button', { name: 'Keep editing' }).click();
    await expect(confirmation).toBeHidden();
    await page.getByRole('button', { name: 'Close assignment editor' }).click();
    await expect(confirmation).toBeVisible();
    await confirmation.getByRole('button', { name: 'Discard changes' }).click();
    await expect(field).toHaveCount(0);
    await edit.click();
    await expect(field).toHaveValue('Han Solo');
    expect(commands).toEqual([]);
  });
});

test.describe('assignment feature flag disabled', () => {
  test.use({
    featureFlags: {
      ...featureFlags,
      [FUNCTION_ASSIGNMENTS_FEATURE_FLAG]: false,
    },
  });
  test('hides assignments even with edit permission', async ({ page }) => {
    await openFamily(page);
    await expect(assignmentField(page, coordinatorRole)).toHaveCount(0);
    await expect(page.getByText('Case Manager', { exact: true })).toHaveCount(
      0
    );
    await expect(
      page.getByRole('button', { name: 'Edit Case Manager', exact: true })
    ).toHaveCount(0);
  });
});
