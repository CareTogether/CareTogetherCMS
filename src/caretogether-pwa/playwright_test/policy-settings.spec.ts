import { type Page } from '@playwright/test';
import {
  settingsSections,
  type SettingsSection,
} from '../src/Settings/settingsSections';
import { expect, test } from './support/fixtures';
import {
  SELF_SERVICE_POLICY_FEATURE_FLAG,
  ORGANIZATION_CATEGORIES_FEATURE_FLAG,
} from '../src/featureFlags';
import {
  EffectiveLocationPolicy,
  DocumentLinkRequirement,
  NoteEntryRequirement,
  Permission,
} from '../src/GeneratedClient';
import {
  ATLANTIS_LOCATION_ID,
  ATLANTIS_ORGANIZATION_ID,
  ATLANTIS_ROUTE,
  EL_DORADO_LOCATION_ID,
} from './support/constants';
import {
  type PolicyJson,
  locationPolicyPath,
  locationSettingsPath,
  stubLocationPolicy,
  stubPolicyValidation,
  stubUserAccess,
} from './support/policyApi';

test.use({ featureFlags: { [SELF_SERVICE_POLICY_FEATURE_FLAG]: true } });

// Several of these walk through a whole create, edit and delete flow.
test.describe.configure({ timeout: 60_000 });

function policy() {
  return {
    actionDefinitions: {},
    customFamilyFields: [],
    volunteerPolicy: {
      volunteerRoles: {
        'Family Friend': {
          volunteerRoleType: 'Family Friend',
          policyVersions: [],
        },
      },
      volunteerFamilyRoles: {},
    },
    referralPolicy: {
      functionPolicies: [],
      functionAssignmentPolicies: [],
      customFields: [],
      arrangementPolicies: [
        {
          arrangementType: 'Hosting',
          arrangementFunctions: [],
          requiredSetupActions: [],
          requiredMonitoringActionsNew: [],
          requiredCloseoutActions: [],
        },
      ],
    },
  };
}

async function mount(page: Page, section: SettingsSection) {
  await page.goto(locationSettingsPath(section));
}

async function backend(page: Page, initialPolicy: PolicyJson = policy()) {
  let puts = 0;
  let validations = 0;
  for (const locationId of [ATLANTIS_LOCATION_ID, EL_DORADO_LOCATION_ID]) {
    await stubLocationPolicy(page, { locationId, policy: () => initialPolicy });
    await stubPolicyValidation(
      page,
      () => {
        validations++;
        return { errors: [], warnings: [] };
      },
      { locationId }
    );
  }
  page.on('request', (request) => {
    if (
      request.method() === 'PUT' &&
      request.url().endsWith('/Configuration/policy')
    )
      puts++;
  });
  return { puts: () => puts, validations: () => validations };
}

async function restrictSettings(page: Page) {
  await stubUserAccess(page, (location) => ({
    ...location,
    globalContextPermissions: location.globalContextPermissions.filter(
      (permission: Permission) => permission !== Permission.AccessSettingsScreen
    ),
  }));
}

async function switchLocation(page: Page, name: string) {
  await page.getByRole('combobox', { name: 'Location', exact: true }).click();
  await page.getByRole('option', { name, exact: true }).click();
}

async function policyDecision(page: Page, leave: boolean) {
  const dialog = page.getByRole('dialog', {
    name: 'Unsaved changes',
    exact: true,
  });
  await expect(dialog).toBeVisible();
  await dialog
    .getByRole('button', {
      name: leave ? 'Discard & Leave' : 'Keep Editing',
      exact: true,
    })
    .click();
  await expect(dialog).toBeHidden();
}

async function cancelPolicyForm(page: Page) {
  await page.getByRole('button', { name: 'Cancel', exact: true }).click();
  const dialog = page.getByRole('dialog', {
    name: 'Unsaved changes',
    exact: true,
  });
  if (await dialog.isVisible()) await policyDecision(page, true);
}

function requirementPolicy() {
  const initial = policy();
  Object.assign(initial.actionDefinitions, {
    Form: { documentLink: 0, noteEntry: 0 },
    'New activity': { documentLink: 0, noteEntry: 0 },
  });
  Object.assign(initial.referralPolicy.arrangementPolicies[0], {
    requiredSetupActions: [{ actionName: 'Form', isRequired: true }],
    requiredCloseoutActions: [{ actionName: 'Form', isRequired: true }],
    requiredMonitoringActionsNew: [
      {
        action: { actionName: 'Form', isRequired: true },
        recurrence: {
          discriminator: 'DurationStagesRecurrencePolicy',
          stages: [{ delay: '2.00:00:00', maxOccurrences: 3 }],
        },
      },
    ],
    policyVersions: [
      {
        version: 'Historical',
        requiredSetupActions: [{ actionName: 'Form', isRequired: true }],
      },
    ],
  });
  return initial;
}

function variantViewerPolicy() {
  const initial = requirementPolicy();
  Object.assign(initial.referralPolicy.arrangementPolicies[0], {
    arrangementFunctions: [
      {
        functionName: 'Provider function',
        requirement: 0,
        variants: [
          {
            variantName: 'First profile',
            requiredSetupActions: [
              { actionName: 'First setup', isRequired: true },
            ],
            requiredMonitoringActionsNew: [
              {
                action: { actionName: 'First monitoring', isRequired: false },
                recurrence: {
                  discriminator:
                    'DurationStagesPerChildLocationRecurrencePolicy',
                  stages: [
                    { delay: '2.00:00:00', maxOccurrences: 1 },
                    { delay: '7.00:00:00', maxOccurrences: null },
                  ],
                },
              },
            ],
            requiredCloseoutActions: [
              { actionName: 'First closeout', isRequired: true },
            ],
          },
          {
            variantName: 'Second profile',
            requiredSetupActions: [
              { actionName: 'Second setup', isRequired: true },
            ],
            requiredMonitoringActionsNew: [
              {
                action: { actionName: 'Second monitoring', isRequired: true },
                recurrence: {
                  discriminator: 'OneTimeRecurrencePolicy',
                  delay: '3.00:00:00',
                },
              },
            ],
            requiredCloseoutActions: [],
          },
          {
            variantName: 'Empty profile',
            requiredSetupActions: [],
            requiredMonitoringActionsNew: [],
            requiredCloseoutActions: [],
          },
        ],
      },
      {
        functionName: 'Coordinator function',
        requirement: 0,
        variants: [
          {
            variantName: 'Coordinator profile',
            requiredSetupActions: [
              { actionName: 'Coordinator setup', isRequired: true },
            ],
          },
        ],
      },
      { functionName: 'No variants function', requirement: 0, variants: [] },
    ],
  });
  return initial;
}

function editableVariantPolicy() {
  const value = variantViewerPolicy();
  const model = EffectiveLocationPolicy.fromJS(value);
  for (const arrangement of model.referralPolicy.arrangementPolicies)
    for (const fn of arrangement.arrangementFunctions)
      for (const variant of fn.variants) {
        for (const item of [
          ...(variant.requiredSetupActions ?? []),
          ...(variant.requiredCloseoutActions ?? []),
          ...(variant.requiredMonitoringActionsNew ?? []).map(
            (item) => item.action
          ),
        ])
          Object.assign(value.actionDefinitions, {
            [item.actionName]: { documentLink: 0, noteEntry: 0 },
          });
      }
  return value;
}

for (const section of settingsSections)
  test(`dedicated Settings route renders ${section.label} @pr`, async ({
    page,
  }) => {
    const requests = await backend(page);
    await mount(page, section.id);
    await expect(
      page
        .getByRole('navigation', { name: 'breadcrumb' })
        .getByText(section.label, { exact: true })
    ).toBeVisible();
    await expect(page.getByText(/^Location:/)).toHaveCount(0);
    await expect(
      page.getByRole('heading', { name: section.label, exact: true })
    ).toHaveCount(0);
    await expect(
      page.getByRole('region', { name: section.label, exact: true })
    ).toBeVisible();
    const content = {
      actionDefinitions: () =>
        page.getByRole('grid', { name: 'Action Definitions', exact: true }),
      customFamilyFields: () =>
        page.getByRole('button', { name: 'Add', exact: true }),
      casePolicy: () =>
        page.getByRole('grid', {
          name: 'Case Policies requirements matrix',
          exact: true,
        }),
      v1ReferralPolicy: () =>
        page.getByText('Intake Requirements', { exact: true }),
      volunteerPolicy: () => page.getByText('Volunteer Roles', { exact: true }),
      organizationPolicy: () =>
        page.getByRole('heading', {
          name: 'Organization approval roles',
          exact: true,
        }),
      accessLevels: () => page.getByText('Staff Only', { exact: true }),
    };
    await expect(content[section.id]()).toBeVisible();
    expect(requests.puts()).toBe(0);
  });

test('integrated arrangement CRUD refreshes matrix columns and preserves search and history @pr', async ({
  page,
}) => {
  const initial = requirementPolicy();
  const requests = await backend(page, initial);
  let stored: ReturnType<typeof caseMatrixPolicy> = initial;
  page.on('request', (request) => {
    if (request.method() === 'PUT') {
      expect(new URL(request.url()).pathname).toBe(locationPolicyPath());
      stored = request.postDataJSON();
    }
  });
  await mount(page, 'casePolicy');
  const visibilityPanel = await openArrangementVisibility(page);
  await visibilityPanel
    .getByRole('checkbox', { name: 'Hosting', exact: true })
    .uncheck();
  await visibilityPanel.getByRole('checkbox').press('Escape');
  await page.getByRole('button', { name: 'Search', exact: true }).click();
  await page.getByRole('searchbox').fill('Form');
  await page
    .getByRole('button', { name: 'Add Arrangement', exact: true })
    .click();
  await page
    .getByRole('textbox', { name: 'Arrangement Type', exact: true })
    .fill('New arrangement');
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await expect.poll(requests.puts).toBe(1);
  await expect(
    page.getByRole('textbox', { name: 'Arrangement Type', exact: true })
  ).toHaveCount(0);
  await expect(
    page.getByRole('dialog', { name: 'Add Arrangement', exact: true })
  ).toHaveCount(0);
  await expect(page.getByRole('searchbox')).toHaveValue('Form');
  const matrix = page.getByRole('grid', {
    name: 'Case Policies requirements matrix',
    exact: true,
  });
  await expect(
    matrix.getByText('New arrangement', { exact: true })
  ).toBeVisible();
  await expect(
    matrix.getByRole('columnheader', {
      name: 'Hosting (arrangement type)',
      exact: true,
    })
  ).toHaveCount(0);
  await page
    .getByRole('tab', {
      name: 'Manage Arrangements & Functions',
      exact: true,
    })
    .click();
  await page.getByText('Arrangements', { exact: true }).click();
  await page.getByRole('button', { name: 'Edit', exact: true }).first().click();
  await page
    .getByRole('textbox', { name: 'Arrangement Type', exact: true })
    .fill('Renamed Hosting');
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await expect.poll(requests.puts).toBe(2);
  expect(stored.referralPolicy.arrangementPolicies[0].policyVersions).toEqual(
    EffectiveLocationPolicy.fromJS(initial).toJSON().referralPolicy
      .arrangementPolicies[0].policyVersions
  );
  await page
    .getByRole('button', { name: 'Duplicate Renamed Hosting', exact: true })
    .click();
  await page.getByRole('button', { name: 'Yes', exact: true }).click();
  await expect.poll(requests.puts).toBe(3);
  await page
    .getByRole('button', { name: 'Delete Renamed Hosting Copy', exact: true })
    .click();
  const refreshed = page.waitForResponse(
    (response) =>
      response.request().method() === 'GET' &&
      response.url().endsWith('/Configuration/policy')
  );
  const deleted = page.waitForResponse(
    (response) =>
      response.request().method() === 'PUT' &&
      response.url().endsWith('/Configuration/policy')
  );
  await page.getByRole('button', { name: 'Yes', exact: true }).click();
  await deleted;
  await refreshed;
  await expect.poll(requests.puts).toBe(4);
  await expect(
    page.getByRole('button', {
      name: 'Delete Renamed Hosting Copy',
      exact: true,
    })
  ).toHaveCount(0);
  await page
    .getByRole('tab', { name: 'All arrangements', exact: true })
    .click();
  await expect(
    matrix.getByText('Renamed Hosting', { exact: true })
  ).toHaveCount(1);
  await expect(matrix.getByText('Hosting', { exact: true })).toHaveCount(0);
  await expect(
    matrix.getByText('Renamed Hosting Copy', { exact: true })
  ).toHaveCount(0);
  await expect(page.getByRole('searchbox')).toHaveValue('Form');
  expect(stored.referralPolicy.arrangementPolicies).toHaveLength(2);
  const refreshedVisibility = await openArrangementVisibility(page);
  await expect(
    refreshedVisibility.getByRole('checkbox', {
      name: 'Renamed Hosting',
      exact: true,
    })
  ).toBeChecked();
  await expect(
    refreshedVisibility.getByRole('checkbox', {
      name: 'New arrangement',
      exact: true,
    })
  ).toBeChecked();
  await expect(
    refreshedVisibility.getByRole('checkbox', { name: 'Hosting', exact: true })
  ).toHaveCount(0);
  await refreshedVisibility.getByRole('checkbox').first().press('Escape');
});

test('integrated function and case assignment CRUD reuse eligibility forms and preserve siblings @pr', async ({
  page,
}) => {
  const initial = policy();
  Object.assign(initial.volunteerPolicy.volunteerFamilyRoles, {
    Household: { volunteerFamilyRoleType: 'Household', policyVersions: [] },
  });
  const requests = await backend(page, initial);
  let stored: ReturnType<typeof caseMatrixPolicy> = initial;
  page.on('request', (request) => {
    if (request.method() === 'PUT') stored = request.postDataJSON();
  });
  await mount(page, 'casePolicy');
  await page
    .getByRole('tab', {
      name: 'Manage Arrangements & Functions',
      exact: true,
    })
    .click();
  const management = page.getByRole('region', {
    name: 'Manage Arrangements & Functions',
    exact: true,
  });
  await management.getByText('Arrangements', { exact: true }).click();
  await management.getByText('Hosting', { exact: true }).click();
  await management.getByText('Arrangement Functions', { exact: true }).click();
  const functions = management
    .locator('.MuiAccordion-root')
    .filter({ has: page.getByText('Arrangement Functions', { exact: true }) })
    .last();
  await functions.getByRole('button', { name: 'Add', exact: true }).click();
  await page
    .getByRole('textbox', { name: 'Function', exact: true })
    .fill('Local function');
  await page
    .getByRole('combobox', {
      name: 'Eligible Individual Volunteer Roles',
      exact: true,
    })
    .click();
  await page
    .getByRole('option', { name: 'Family Friend', exact: true })
    .click();
  await page.getByRole('textbox', { name: 'Function', exact: true }).click();
  await expect(
    page.getByRole('combobox', {
      name: 'Eligible Volunteer Family Roles',
      exact: true,
    })
  ).toBeVisible();
  await page
    .getByRole('combobox', {
      name: 'Eligible Volunteer Family Roles',
      exact: true,
    })
    .click();
  await page.getByRole('option', { name: 'Household', exact: true }).click();
  await page.getByRole('textbox', { name: 'Function', exact: true }).click();
  await expect(
    page.getByRole('combobox', { name: 'Eligible People', exact: true })
  ).toBeVisible();
  await page
    .getByRole('combobox', { name: 'Eligible People', exact: true })
    .click();
  const person = page.getByRole('option').first();
  const personName = (await person.textContent())!.trim();
  await person.click();
  await page.getByRole('textbox', { name: 'Function', exact: true }).click();
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await expect.poll(requests.puts).toBe(1);
  expect(
    stored.referralPolicy.arrangementPolicies[0].arrangementFunctions[0]
      .eligibleIndividualVolunteerRoles
  ).toEqual(['Family Friend']);
  expect(
    stored.referralPolicy.arrangementPolicies[0].arrangementFunctions[0]
      .eligibleVolunteerFamilyRoles
  ).toEqual(['Household']);
  const eligiblePeople = stored.referralPolicy.arrangementPolicies[0]
    .arrangementFunctions[0].eligiblePeople as string[];
  expect(eligiblePeople).toHaveLength(1);
  const editFunction = functions.getByRole('button', {
    name: 'Edit function Local function',
    exact: true,
  });
  await editFunction.focus();
  await editFunction.press('Space');
  for (const field of [
    'Eligible Individual Volunteer Roles',
    'Eligible Volunteer Family Roles',
    'Eligible People',
  ]) {
    const selected = page.getByRole('combobox', { name: field, exact: true });
    if (field === 'Eligible People') {
      expect(
        await selected.evaluate((el) => el.closest('.ph-unmask') !== null)
      ).toBe(false);
      expect(
        await selected.evaluate((el) => el.closest('.ph-no-capture') !== null)
      ).toBe(true);
      expect(
        await page
          .getByText(personName, { exact: true })
          .first()
          .evaluate((el) => el.closest('.ph-unmask') !== null)
      ).toBe(false);
    }
    await selected.focus();
    await selected.press('Backspace');
  }
  await page
    .getByRole('textbox', { name: 'Function', exact: true })
    .fill('Edited function');
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await expect.poll(requests.puts).toBe(2);
  for (const field of [
    'eligibleIndividualVolunteerRoles',
    'eligibleVolunteerFamilyRoles',
    'eligiblePeople',
  ]) {
    expect(
      (
        stored.referralPolicy.arrangementPolicies[0]
          .arrangementFunctions[0] as unknown as Record<string, unknown>
      )[field]
    ).toEqual([]);
  }
  await page
    .getByRole('button', { name: 'Duplicate Edited function', exact: true })
    .click();
  await page.getByRole('button', { name: 'Yes', exact: true }).click();
  await expect.poll(requests.puts).toBe(3);
  await page
    .getByRole('button', { name: 'Delete Edited function Copy', exact: true })
    .click();
  const functionRefresh = page.waitForResponse(
    (response) =>
      response.request().method() === 'GET' &&
      response.url().endsWith('/Configuration/policy')
  );
  await page.getByRole('button', { name: 'Yes', exact: true }).click();
  await expect.poll(requests.puts).toBe(4);
  await functionRefresh;
  await expect(
    page.getByRole('button', {
      name: 'Delete Edited function Copy',
      exact: true,
    })
  ).toHaveCount(0);
  const assignments = management
    .locator('.MuiAccordion-root')
    .filter({ has: page.getByText('Functions', { exact: true }) })
    .first();
  await assignments.getByRole('button', { name: 'Add', exact: true }).click();
  await page
    .getByRole('textbox', { name: 'Function', exact: true })
    .fill('Case coordinator');
  await page
    .getByRole('combobox', { name: 'Eligible Location Roles', exact: true })
    .click();
  await page.getByRole('option', { name: 'Volunteer', exact: true }).click();
  await page.getByRole('textbox', { name: 'Function', exact: true }).click();
  await page
    .getByRole('combobox', { name: 'Eligible People', exact: true })
    .click();
  await page
    .getByRole('option', { name: personName, exact: true })
    .first()
    .click();
  await page.getByRole('textbox', { name: 'Function', exact: true }).click();
  await page
    .getByRole('combobox', {
      name: 'Eligible Individual Volunteer Roles',
      exact: true,
    })
    .click();
  await page
    .getByRole('option', { name: 'Family Friend', exact: true })
    .click();
  await page.getByRole('textbox', { name: 'Function', exact: true }).click();
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await expect.poll(requests.puts).toBe(5);
  expect(
    stored.referralPolicy.functionAssignmentPolicies[0].eligibility
      .eligibleLocationRoles
  ).toEqual(['Volunteer']);
  expect(
    stored.referralPolicy.functionAssignmentPolicies[0].eligibility
      .eligiblePeople
  ).toEqual(eligiblePeople);
  await assignments.getByText('Case coordinator', { exact: true }).click();
  await page
    .getByRole('textbox', { name: 'Function', exact: true })
    .fill('Edited coordinator');
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await expect.poll(requests.puts).toBe(6);
  await page
    .getByRole('button', { name: 'Duplicate Edited coordinator', exact: true })
    .click();
  await page.getByRole('button', { name: 'Yes', exact: true }).click();
  await expect.poll(requests.puts).toBe(7);
  await page
    .getByRole('button', {
      name: 'Delete Edited coordinator Copy',
      exact: true,
    })
    .click();
  await page.getByRole('button', { name: 'Yes', exact: true }).click();
  await expect.poll(requests.puts).toBe(8);
  expect(stored.referralPolicy.functionAssignmentPolicies).toHaveLength(1);
  expect(
    stored.referralPolicy.arrangementPolicies[0].arrangementFunctions
  ).toHaveLength(1);
  await page
    .getByRole('tab', { name: 'All arrangements', exact: true })
    .click();
  await expect(page).toHaveURL(locationSettingsPath('casePolicy'));
});

test('administration direct access rejects restricted users without policy requests @pr', async ({
  page,
}) => {
  const requests = await backend(page);
  await restrictSettings(page);
  await page.goto(`${ATLANTIS_ROUTE}settings/case-policies/administration`);
  await expect(page.getByRole('alert')).toContainText(
    'This location is restricted or unavailable.'
  );
  expect(requests.puts()).toBe(0);
  expect(requests.validations()).toBe(0);
});

test('legacy tabs redirect to the explicitly targeted location @pr', async ({
  page,
}) => {
  const requests = await backend(page);
  for (const section of settingsSections) {
    await page.goto(
      `${ATLANTIS_ROUTE}settings/locations/${EL_DORADO_LOCATION_ID}?tab=${section.id}`
    );
    await expect(page).toHaveURL(
      locationSettingsPath(section.id, EL_DORADO_LOCATION_ID)
    );
    await expect(
      page
        .getByRole('navigation', { name: 'breadcrumb' })
        .getByRole('link', { name: 'Settings', exact: true })
    ).toHaveAttribute(
      'href',
      `/org/${ATLANTIS_ORGANIZATION_ID}/${EL_DORADO_LOCATION_ID}/settings`
    );
  }
  expect(requests.puts()).toBe(0);
});

test.describe('Settings categories with unavailable sections @pr', () => {
  test.use({
    featureFlags: {
      [SELF_SERVICE_POLICY_FEATURE_FLAG]: false,
      [ORGANIZATION_CATEGORIES_FEATURE_FLAG]: false,
    },
  });
  test('hidden sections are absent from cards and sidebar and restricted category URLs are blocked', async ({
    page,
  }) => {
    const requests = await backend(page);
    await page.goto(`${ATLANTIS_ROUTE}settings/location-settings`);
    const sidebar = page.getByRole('list', { name: 'secondary navigation' });
    await expect(page.getByRole('heading', { level: 6 })).toHaveText([
      'General',
      'Access Levels',
    ]);
    await expect(
      sidebar.getByRole('link', { name: 'Case Policies', exact: true })
    ).toHaveCount(0);
    await sidebar.getByRole('link', { name: 'Tenant', exact: true }).click();
    await expect(page.getByRole('heading', { level: 6 })).toHaveText(['Roles']);
    await expect(
      sidebar.getByRole('link', {
        name: 'Organization Categories',
        exact: true,
      })
    ).toHaveCount(0);
    await restrictSettings(page);
    await page.goto(`${ATLANTIS_ROUTE}settings/tenant`);
    await expect(page.getByRole('alert')).toHaveText(
      'Settings are restricted or unavailable.'
    );
    await expect(sidebar.getByRole('link')).toHaveCount(0);
    expect(requests.puts()).toBe(0);
    expect(requests.validations()).toBe(0);
  });
});

test('browser back and location switches guard a dirty draft without leaking it @pr', async ({
  page,
}) => {
  const requests = await backend(page, actionDefinitionPolicy());
  await page.goto(`${ATLANTIS_ROUTE}settings`);
  await page.getByRole('button', { name: /^Location Settings/ }).click();
  await page.getByRole('button', { name: /Action Definitions/ }).click();
  const cell = page.locator(
    '[data-id="Dynamic activity"] [data-field="instructions"]'
  );
  await cell.click();
  await cell.locator('input').fill('Only A');
  await cell.locator('input').press('Enter');
  await expect(
    page.getByText('There are unsaved changes', { exact: true })
  ).toBeVisible();
  const decision7 = policyDecision(page, false);
  await page.goBack();
  await decision7;
  await expect(page).toHaveURL(/settings\/action-definitions/);
  await expect(cell).toHaveText('Only A');
  const decision8 = policyDecision(page, false);
  await switchLocation(page, 'El Dorado');
  await decision8;
  await expect(page).toHaveURL(locationSettingsPath('actionDefinitions'));
  await expect(cell).toHaveText('Only A');
  const decision9 = policyDecision(page, true);
  await switchLocation(page, 'El Dorado');
  await decision9;
  await expect(page).toHaveURL(
    locationSettingsPath('actionDefinitions', EL_DORADO_LOCATION_ID)
  );
  await expect(cell).not.toHaveText('Only A');
  expect(requests.puts()).toBe(0);
});

test('Access Levels is read-only unless the current user is an organization administrator @pr', async ({
  page,
}) => {
  await backend(page);
  await stubUserAccess(page, (location) => ({ ...location, roles: [] }));
  await mount(page, 'accessLevels');
  await expect(page.getByText('Staff Only', { exact: true })).toBeVisible();
  await expect(
    page.getByRole('button', { name: 'Add new Access Level', exact: true })
  ).toHaveCount(0);
  await page.unrouteAll();
  await backend(page);
  await mount(page, 'accessLevels');
  await page
    .getByRole('button', { name: 'Add new Access Level', exact: true })
    .click();
  await expect(
    page.getByRole('heading', { name: 'Add New Access Level', exact: true })
  ).toBeVisible();
  await cancelPolicyForm(page);
});

test('restricted Settings pages never load policy data @pr', async ({
  page,
}) => {
  const requests = await backend(page);
  await restrictSettings(page);
  await mount(page, 'casePolicy');
  await expect(page.getByRole('alert')).toHaveText(
    'This location is restricted or unavailable.'
  );
  await expect(
    page.getByRole('button', { name: 'Add Action', exact: true })
  ).toHaveCount(0);
  expect(requests.validations()).toBe(0);
  expect(requests.puts()).toBe(0);
});

function caseMatrixPolicy() {
  const value = EffectiveLocationPolicy.fromJS(
    editableVariantPolicy()
  ).toJSON();
  value.referralPolicy.arrangementPolicies[0].arrangementFunctions[0].variants[0].requiredSetupActions =
    [{ actionName: 'Form', isRequired: false }];
  return value;
}

function matrixCell(
  page: Page,
  action: string,
  fn: string | null = null,
  variant: string | null = null
) {
  const field = JSON.stringify(['Hosting', fn, variant]);
  return page
    .getByRole('grid', {
      name: 'Case Policies requirements matrix',
      exact: true,
    })
    .locator('[data-id="' + action + '"] [data-field=\'' + field + "']");
}

async function openMatrixCell(
  page: Page,
  fn: string | null = null,
  variant: string | null = null
) {
  const cell = matrixCell(page, 'Form', fn, variant);
  await cell.click();
  return page.getByRole('dialog', { name: /^Edit Form/ });
}

async function openArrangementVisibility(page: Page) {
  await page
    .getByRole('button', { name: 'Manage columns', exact: true })
    .click();
  const panel = page.getByRole('group', {
    name: 'Arrangement visibility',
    exact: true,
  });
  await expect(panel).toBeVisible();
  return panel;
}

test.describe('Case Policies matrix @pr', () => {
  for (const variant of [false, true]) {
    test(`Add Action stages an existing volunteer definition in ${variant ? 'variant Monitoring' : 'Base Setup'} without losing hidden policy data`, async ({
      page,
    }) => {
      await page.setViewportSize({ width: variant ? 390 : 1440, height: 900 });
      const initial = caseMatrixPolicy();
      initial.actionDefinitions['Volunteer only'] = {
        documentLink: 0,
        noteEntry: 0,
      };
      initial.actionDefinitions.Unused = { documentLink: 0, noteEntry: 0 };
      initial.volunteerPolicy.volunteerRoles['Volunteer fixture'] = {
        policyVersions: [
          {
            version: 'Current',
            requirements: [{ actionName: 'Volunteer only', isRequired: true }],
          },
        ],
      };
      const requests = await backend(page, initial);
      let saved: EffectiveLocationPolicy | undefined;
      page.on('request', (request) => {
        if (request.method() === 'PUT') saved = request.postDataJSON();
      });
      await mount(page, 'casePolicy');
      const grid = page.getByRole('grid', {
        name: 'Case Policies requirements matrix',
        exact: true,
      });
      const row = grid.locator('[data-id="Volunteer only"]');
      await expect(row).toHaveCount(0);
      await expect(grid.locator('[data-id="Unused"]')).toHaveCount(0);
      await page
        .getByRole('button', { name: 'Add Action', exact: true })
        .click();
      let dialog = page.getByRole('dialog', {
        name: 'Add Action',
        exact: true,
      });
      await expect(
        dialog.getByRole('button', { name: 'Apply to draft', exact: true })
      ).toBeDisabled();
      await dialog
        .getByRole('combobox', {
          name: 'Existing Action Definition',
          exact: true,
        })
        .fill('Volunteer');
      await page
        .getByRole('option', { name: 'Volunteer only', exact: true })
        .click();
      await dialog.getByRole('button', { name: 'Cancel', exact: true }).click();
      await expect(row).toHaveCount(0);
      await expect(
        page.getByRole('button', { name: 'Undo', exact: true })
      ).toBeDisabled();
      await page.getByRole('searchbox').fill('Form');
      await page
        .getByRole('button', { name: 'Add Action', exact: true })
        .click();
      dialog = page.getByRole('dialog', { name: 'Add Action', exact: true });
      await dialog
        .getByRole('combobox', {
          name: 'Existing Action Definition',
          exact: true,
        })
        .fill('Volunteer');
      await page
        .getByRole('option', { name: 'Volunteer only', exact: true })
        .click();
      await dialog
        .getByRole('combobox', { name: 'Target scope', exact: true })
        .click();
      await page
        .getByRole('option', {
          name: variant
            ? 'Hosting / Provider function / First profile (additional)'
            : 'Hosting / All Function Variants',
          exact: true,
        })
        .click();
      await dialog
        .getByRole('radiogroup', { name: 'Requirement 1 phase', exact: true })
        .getByRole('radio', {
          name: variant ? 'Monitoring' : 'Setup',
          exact: true,
        })
        .check();
      await dialog
        .getByRole('group', { name: 'Requirement 1 completion', exact: true })
        .getByRole('button', { name: 'Optional', exact: true })
        .click();
      if (variant)
        await expect(
          dialog
            .getByRole('radiogroup', { name: 'Schedule type', exact: true })
            .getByRole('radio', { name: 'Once', exact: true })
        ).toBeChecked();
      await dialog
        .getByRole('button', { name: 'Apply to draft', exact: true })
        .click();
      await expect(dialog).toHaveCount(0);
      await expect(page.getByRole('searchbox')).toHaveValue('Form');
      await expect(
        page.getByRole('button', {
          name: 'Reveal action (clear filters)',
          exact: true,
        })
      ).toBeVisible();
      await page
        .getByRole('button', {
          name: 'Reveal action (clear filters)',
          exact: true,
        })
        .click();
      await expect(page.getByRole('searchbox')).toHaveValue('');
      await expect(row).toBeVisible();
      expect(requests.puts()).toBe(0);
      await page.getByRole('button', { name: 'Undo', exact: true }).click();
      await expect(row).toHaveCount(0);
      await expect(
        page.getByRole('button', { name: 'Undo', exact: true })
      ).toBeDisabled();
      await page.getByRole('button', { name: 'Redo', exact: true }).click();
      await expect(row).toBeVisible();
      await page
        .getByRole('button', { name: 'Save changes', exact: true })
        .click();
      await expect.poll(requests.puts).toBe(1);
      await expect(
        page.getByRole('button', { name: 'Undo', exact: true })
      ).toBeDisabled();
      expect(saved!.actionDefinitions).toEqual(initial.actionDefinitions);
      expect(saved!.volunteerPolicy).toEqual(initial.volunteerPolicy);
      expect(
        saved!.referralPolicy.arrangementPolicies[0].policyVersions
      ).toEqual(initial.referralPolicy.arrangementPolicies[0].policyVersions);
      if (variant) {
        expect(
          saved!.referralPolicy.arrangementPolicies[0].requiredSetupActions
        ).toEqual(
          initial.referralPolicy.arrangementPolicies[0].requiredSetupActions
        );
        expect(
          saved!.referralPolicy.arrangementPolicies[0].arrangementFunctions[0]
            .variants[0].requiredMonitoringActionsNew
        ).toContainEqual({
          action: { actionName: 'Volunteer only', isRequired: false },
          recurrence: {
            discriminator: 'OneTimeRecurrencePolicy',
            delay: '1.00:00:00',
          },
        });
      } else
        expect(
          saved!.referralPolicy.arrangementPolicies[0].requiredSetupActions
        ).toContainEqual({ actionName: 'Volunteer only', isRequired: false });
      // The grid's horizontal scrollbar can cover the lower half of the button.
      await page
        .getByRole('button', { name: 'Add Action', exact: true })
        .click({ position: { x: 20, y: 5 } });
      dialog = page.getByRole('dialog', { name: 'Add Action', exact: true });
      await dialog
        .getByRole('combobox', {
          name: 'Existing Action Definition',
          exact: true,
        })
        .fill('Volunteer');
      await page
        .getByRole('option', { name: 'Volunteer only', exact: true })
        .click();
      await expect(
        dialog.getByRole('button', { name: 'Apply to draft', exact: true })
      ).toBeDisabled();
      await dialog
        .getByRole('button', { name: 'Find in matrix', exact: true })
        .click();
      await expect(row).toHaveCount(1);
      expect(requests.puts()).toBe(1);
    });
  }

  test('last requirement removal stays visible until Save and cannot be resurrected by compatibility mirrors', async ({
    page,
  }) => {
    const initial: PolicyJson = policy();
    initial.actionDefinitions = { Only: { documentLink: 0, noteEntry: 0 } };
    Object.assign(initial.referralPolicy.arrangementPolicies[0], {
      requiredSetupActions: [{ actionName: 'Only', isRequired: true }],
      requiredSetupActions_PRE_MIGRATION: [
        { actionName: 'Only', isRequired: true },
      ],
    });
    await backend(page, initial);
    let stored = initial;
    let writes = 0;
    await page.route('**/Configuration/policy', async (route) => {
      if (route.request().method() === 'PUT') {
        writes++;
        stored = route.request().postDataJSON();
        const arrangement = stored.referralPolicy.arrangementPolicies[0];
        arrangement.requiredSetupActions_PRE_MIGRATION =
          arrangement.requiredSetupActions;
      }
      await route.fulfill({ json: stored });
    });
    await mount(page, 'casePolicy');
    const grid = page.getByRole('grid', {
      name: 'Case Policies requirements matrix',
      exact: true,
    });
    const row = grid.locator('[data-id="Only"]');
    const cell = row.locator('[data-field=\'["Hosting",null,null]\']');
    await cell.click();
    const editor = page.getByRole('dialog', { name: /^Edit Only/ });
    await editor
      .getByRole('button', { name: 'Clear cell', exact: true })
      .click();
    await editor
      .getByRole('button', { name: 'Apply to draft', exact: true })
      .click();
    await expect(row).toBeVisible();
    await expect(cell).toHaveClass(/policy-cell-unsaved/);
    await expect(
      cell.getByRole('img', { name: 'Not used', exact: true })
    ).toHaveText('—');
    await expect(cell.getByText('—', { exact: true })).toBeVisible();
    await page.getByRole('button', { name: 'Undo', exact: true }).click();
    await expect(
      cell.getByText('Setup · Required', { exact: true })
    ).toBeVisible();
    await page.getByRole('button', { name: 'Redo', exact: true }).click();
    await page
      .getByRole('button', { name: 'Save changes', exact: true })
      .click();
    await expect.poll(() => writes).toBe(1);
    await expect(row).toHaveCount(0);
  });

  test('shared synchronization, additive variant edits and multiple phases save one policy', async ({
    page,
  }) => {
    const initial = caseMatrixPolicy();
    initial.referralPolicy.arrangementPolicies[0].arrangementFunctions[0].variants[0].requiredCloseoutActions.push(
      { actionName: 'Form', isRequired: true }
    );
    const requests = await backend(page, initial);
    let saved: EffectiveLocationPolicy | undefined;
    page.on('request', (request) => {
      if (request.method() === 'PUT') saved = request.postDataJSON();
    });
    await mount(page, 'casePolicy');
    const grid = page.getByRole('grid', {
      name: 'Case Policies requirements matrix',
      exact: true,
    });
    await expect(
      grid.getByRole('columnheader', { name: 'Actions', exact: true })
    ).toHaveAttribute('data-field', 'actionName');
    await expect(
      grid.getByRole('columnheader', {
        name: 'All Function Variants Policy',
        exact: true,
      })
    ).toHaveAttribute('data-field', JSON.stringify(['Hosting', null, null]));
    await expect(
      grid.getByRole('columnheader', { name: 'Shared', exact: true })
    ).toHaveCount(0);
    await expect(
      grid.getByRole('columnheader', {
        name: 'Hosting (arrangement type)',
        exact: true,
      })
    ).toBeVisible();
    await expect(
      grid.getByRole('columnheader', {
        name: 'Provider function (function)',
        exact: true,
      })
    ).toBeVisible();
    let editor = await openMatrixCell(page);
    await expect(editor).toHaveAccessibleName(
      'Edit Form — Hosting / All Function Variants'
    );
    await editor
      .getByRole('group', { name: 'Requirement 1 completion', exact: true })
      .getByRole('button', { name: 'Optional', exact: true })
      .click();
    await editor
      .getByRole('button', { name: 'Apply to draft', exact: true })
      .click();
    // A Base requirement shows in its own column only, not in the variants'.
    await expect(
      matrixCell(page, 'Form').getByText('Setup · Optional', { exact: true })
    ).toBeVisible();
    await expect(
      matrixCell(page, 'Form', 'Provider function', 'Second profile').getByText(
        'Setup · Optional',
        { exact: true }
      )
    ).toHaveCount(0);
    editor = await openMatrixCell(page, 'Provider function', 'First profile');
    await expect(
      editor.getByText(
        'Base · Setup · Optional (edit in the All Function Variants Policy column)',
        {
          exact: true,
        }
      )
    ).toBeVisible();
    await editor
      .getByRole('group', { name: 'Requirement 1 completion', exact: true })
      .getByRole('button', { name: 'Required', exact: true })
      .click();
    await expect(
      editor.getByRole('button', { name: 'Add Closeout', exact: true })
    ).toHaveCount(0);
    await editor
      .getByRole('group', { name: 'Requirement 2 completion', exact: true })
      .getByRole('button', { name: 'Optional', exact: true })
      .click();
    await editor
      .getByRole('button', { name: 'Apply to draft', exact: true })
      .click();
    const first = matrixCell(
      page,
      'Form',
      'Provider function',
      'First profile'
    );
    await expect(
      first.getByText('Setup · Required', { exact: true })
    ).toBeVisible();
    await expect(
      first.getByText('Closeout · Optional', { exact: true })
    ).toBeVisible();
    expect(requests.puts()).toBe(0);
    await page
      .getByRole('button', { name: 'Save changes', exact: true })
      .click();
    await expect.poll(requests.puts).toBe(1);
    const arrangement = saved!.referralPolicy.arrangementPolicies[0];
    expect(arrangement.requiredSetupActions![0].isRequired).toBe(false);
    expect(
      arrangement.arrangementFunctions[0].variants[0].requiredSetupActions![0]
        .isRequired
    ).toBe(true);
    expect(
      arrangement.arrangementFunctions[0].variants[0].requiredCloseoutActions
    ).toEqual(
      initial.referralPolicy.arrangementPolicies[0].arrangementFunctions[0].variants[0].requiredCloseoutActions.map(
        (item: { actionName: string }) =>
          item.actionName === 'Form'
            ? { actionName: 'Form', isRequired: false }
            : item
      )
    );
    expect(arrangement.arrangementFunctions[0].variants[1]).toEqual(
      initial.referralPolicy.arrangementPolicies[0].arrangementFunctions[0]
        .variants[1]
    );
    expect(arrangement.policyVersions).toEqual(
      initial.referralPolicy.arrangementPolicies[0].policyVersions
    );
  });

  test('structured multi-stage editing stays inside the cell and round-trips as recurrence objects', async ({
    page,
  }) => {
    const initial = caseMatrixPolicy();
    const requests = await backend(page, initial);
    let saved: EffectiveLocationPolicy | undefined;
    page.on('request', (request) => {
      if (request.method() === 'PUT') saved = request.postDataJSON();
    });
    await mount(page, 'casePolicy');
    const editor = await openMatrixCell(page);
    await editor
      .getByRole('spinbutton', {
        name: 'Stage 1 number of times',
        exact: true,
      })
      .fill('1');
    await editor
      .getByRole('button', { name: 'Add stage', exact: true })
      .click();
    await editor
      .getByRole('spinbutton', { name: 'Stage 2 every (days)', exact: true })
      .fill('7');
    await editor
      .getByLabel('Stage 2 repeats until the arrangement ends', { exact: true })
      .check();
    await editor
      .getByRole('spinbutton', { name: 'Stage 2 every (days)', exact: true })
      .press('Enter');
    await expect(editor).toBeVisible();
    // The open editor hides the rest of the page from assistive technology.
    await expect(
      page.getByRole('button', {
        name: 'Save changes',
        exact: true,
        includeHidden: true,
      })
    ).toBeDisabled();
    await editor
      .getByRole('button', { name: 'Apply to draft', exact: true })
      .click();
    await expect(matrixCell(page, 'Form')).toHaveClass(/policy-cell-unsaved/);
    expect(requests.puts()).toBe(0);
    const staged = await matrixCell(page, 'Form').innerText();
    await page.getByRole('button', { name: 'Undo', exact: true }).click();
    await expect(matrixCell(page, 'Form')).not.toHaveClass(
      /policy-cell-unsaved/
    );
    await expect(
      matrixCell(page, 'Form').getByText('3 times, every 2 days', {
        exact: true,
      })
    ).toBeVisible();
    await page.getByRole('button', { name: 'Redo', exact: true }).click();
    await expect(matrixCell(page, 'Form')).toHaveText(staged, {
      useInnerText: true,
    });
    expect(requests.puts()).toBe(0);
    await page
      .getByRole('button', { name: 'Save changes', exact: true })
      .click();
    await expect.poll(requests.puts).toBe(1);
    await expect(matrixCell(page, 'Form')).not.toHaveClass(
      /policy-cell-unsaved/
    );
    expect(
      saved!.referralPolicy.arrangementPolicies[0]
        .requiredMonitoringActionsNew![0].recurrence
    ).toEqual({
      discriminator: 'DurationStagesRecurrencePolicy',
      stages: [
        { delay: '2.00:00:00', maxOccurrences: 1 },
        { delay: '7.00:00:00', maxOccurrences: null },
      ],
    });
    expect(
      saved!.referralPolicy.arrangementPolicies[0].arrangementFunctions
    ).toEqual(
      initial.referralPolicy.arrangementPolicies[0].arrangementFunctions
    );
  });
});

function actionDefinitionPolicy() {
  return {
    ...policy(),
    actionDefinitions: {
      'Dynamic activity': {
        documentLink: DocumentLinkRequirement.None,
        noteEntry: NoteEntryRequirement.None,
        instructions: 'Original instructions',
        infoLink: 'https://example.test/original',
        validity: '30.00:00:00',
        alternateNames: ['Original alias'],
        canView: 'ViewPermission',
        canEdit: 'EditPermission',
      },
    },
  };
}

test('action cells stage multiple values, cancel and save once while preserving advanced fields @pr', async ({
  page,
}) => {
  const requests = await backend(page, actionDefinitionPolicy());
  let saved: unknown;
  page.on('request', (request) => {
    if (request.method() === 'PUT') saved = request.postDataJSON();
  });
  await mount(page, 'actionDefinitions');
  const row = page.locator('[data-id="Dynamic activity"]');
  for (const [field, value] of [
    ['instructions', 'Staged instructions'],
    ['url', 'https://example.test/staged'],
  ]) {
    await row.locator('[data-field="' + field + '"]').click();
    await row.locator('[data-field="' + field + '"] input').fill(value);
    await row.locator('[data-field="' + field + '"] input').press('Tab');
  }
  expect(requests.puts()).toBe(0);
  await expect(page.getByRole('status')).toContainText(
    'There are unsaved changes'
  );
  await cancelPolicyForm(page);
  await expect(row.locator('[data-field="instructions"]')).toHaveText(
    'Original instructions'
  );
  await row.locator('[data-field="instructions"]').click();
  await row.locator('[data-field="instructions"] input').fill('Saved draft');
  await row.locator('[data-field="instructions"] input').press('Enter');
  await page.getByRole('button', { name: 'Save changes', exact: true }).click();
  await expect.poll(requests.puts).toBe(1);
  expect(saved).toMatchObject({
    actionDefinitions: {
      'Dynamic activity': {
        instructions: 'Saved draft',
        alternateNames: ['Original alias'],
        canView: 'ViewPermission',
        canEdit: 'EditPermission',
        validity: '30.00:00:00',
      },
    },
  });
  await row.locator('[data-field="instructions"]').click();
  await row.locator('[data-field="instructions"] input').press('Enter');
  await expect(
    page.getByRole('button', { name: 'Save changes', exact: true })
  ).toBeDisabled();
  expect(requests.puts()).toBe(1);
  await page
    .getByRole('button', { name: 'Edit details Dynamic activity', exact: true })
    .click();
  await expect(
    page.getByRole('textbox', { name: 'Action Name', exact: true })
  ).toHaveValue('Dynamic activity');
  await page
    .getByRole('textbox', { name: 'Instructions', exact: true })
    .fill('Detailed draft');
  await page
    .getByRole('button', { name: 'Apply to draft', exact: true })
    .click();
  await expect(
    page.getByRole('heading', { name: 'Edit Action Definition' })
  ).toHaveCount(0);
  expect(requests.puts()).toBe(1);
  await cancelPolicyForm(page);
});

test.describe('policy self-service disabled @pr', () => {
  test.use({ featureFlags: { [SELF_SERVICE_POLICY_FEATURE_FLAG]: false } });
  test('administration direct URL redirects to Settings without policy requests', async ({
    page,
  }) => {
    const requests = await backend(page);
    await page.goto(`${ATLANTIS_ROUTE}settings/case-policies/administration`);
    await expect(page).toHaveURL(/\/settings\/?$/);
    expect(requests.validations()).toBe(0);
    expect(requests.puts()).toBe(0);
  });
});
