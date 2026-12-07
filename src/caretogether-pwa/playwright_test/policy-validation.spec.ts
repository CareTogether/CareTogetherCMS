import {
  settingsSections,
  settingsSectionPath,
} from '../src/Settings/settingsSections';
import { type Page } from '@playwright/test';
import { expect, test } from './support/fixtures';
import {
  SELF_SERVICE_POLICY_FEATURE_FLAG,
  ORGANIZATION_CATEGORIES_FEATURE_FLAG,
} from '../src/featureFlags';
import { build } from 'rolldown';
import { ignoreModuleLevelDirectives } from './support/harnessBuild';
import { fileURLToPath } from 'node:url';
import { readFileSync } from 'node:fs';
import {
  EffectiveLocationPolicy,
  DocumentLinkRequirement,
  NoteEntryRequirement,
} from '../src/GeneratedClient';

let bundle: string;
const warning =
  "Function Policy 'Host Family or Friend' references unknown volunteer role 'Parent Ally'.";
const blockingError =
  "Case Policies Intake Requirements references unknown action 'Missing Action'.";

test.use({
  storageState: { cookies: [], origins: [] },
  video: 'off',
  featureFlags: {
    [SELF_SERVICE_POLICY_FEATURE_FLAG]: true,
  },
});

test.beforeAll(async () => {
  const mocks: Record<string, string> = {
    ConfigurationModel: `import { atom } from 'jotai'; export const organizationConfigurationEdited = atom(null); export function useOrganizationConfiguration() { return { locations: [{id:'a',name:'Location A'}, {id:'b',name:'Location B'}], roles: window.__QA_ROLES__ ?? [] }; } export const useOrganizationConfigurationLoadable = useOrganizationConfiguration;`,
    SessionModel: `export function useGlobalPermissions() { return () => window.__QA_ALLOWED__ !== false; } export function useUserIsOrganizationAdministrator() { return window.__QA_ADMIN__ === true; } export const useGlobalPermissionsLoadable = useGlobalPermissions; export const useUserIsOrganizationAdministratorLoadable = useUserIsOrganizationAdministrator;`,
    Data: `import { useParams, useLocation } from 'react-router-dom'; export function useRequiredSelectedLocationContext() { const params = useParams(); const parts = useLocation().pathname.split('/'); return { organizationId: params.organizationId ?? parts[2] ?? 'org', locationId: params.locationId ?? parts[3] ?? 'a' }; }
      export function useSelectedLocationContext() { return useRequiredSelectedLocationContext(); }
      const families = []; export function useVisibleFamilies() { return window.__QA_VISIBLE_FAMILIES__ ?? families; }`,
    AuthenticatedHttp: `export const authenticatingFetch = { fetch: (...args) => window.fetch(...args) };`,
    ShellScreenTitle: `export function useScreenTitle() {}`,
    'posthog-js/react': `export function useFeatureFlagEnabled(flag) { return window.__CARETOGETHER_E2E_FEATURE_FLAGS__?.[flag] ?? true; }
      const posthog = { featureFlags: { hasLoadedFlags: true } }; export function usePostHog() { return posthog; }`,
  };
  const result = await build({
    input: fileURLToPath(
      new URL('./policy-validation-harness.tsx', import.meta.url)
    ),
    platform: 'browser',
    tsconfig: false,
    onLog: ignoreModuleLevelDirectives,
    transform: {
      jsx: { runtime: 'automatic' },
      define: {
        'process.env.NODE_ENV': JSON.stringify('development'),
        'import.meta.hot': 'undefined',
        'import.meta.env': JSON.stringify({ VITE_APP_API_HOST: '' }),
      },
    },
    plugins: [
      {
        name: 'policy-test-boundaries',
        resolveId(source) {
          if (source.includes('.local'))
            throw new Error('Excluded local configuration');
          const name =
            source === 'posthog-js/react' ? source : source.split('/').at(-1);
          return name && name in mocks ? `virtual:${name}` : null;
        },
        load(id) {
          return id.startsWith('virtual:') ? mocks[id.slice(8)] : null;
        },
      },
    ],
    output: { format: 'iife', name: 'PolicySettingsHarness' },
    write: false,
  });
  const output = result.output.find((item) => item.type === 'chunk');
  if (!output || output.type !== 'chunk')
    throw new Error('Missing browser bundle');
  bundle = output.code;
});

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

async function mount(
  page: Page,
  tab = 'basic',
  initialUrl?: string,
  matrix = false
) {
  await page.route('**/settings**', (route) =>
    route.fulfill({
      contentType: 'text/html',
      body: '<html><body><div id="root"></div></body></html>',
    })
  );
  await page.goto(
    initialUrl ??
      settingsSectionPath(
        'org',
        'a',
        tab === 'basic'
          ? 'actionDefinitions'
          : (tab as (typeof settingsSections)[number]['id'])
      )
  );
  await page.addScriptTag({ content: bundle });
  if (tab === 'casePolicy' && !matrix) {
    const action = page.getByRole('button', {
      name: 'Manage Arrangements & Functions',
      exact: true,
    });
    await expect(
      action
        .or(
          page
            .getByRole('alert')
            .filter({ hasText: 'This location is restricted or unavailable.' })
        )
        .or(page.getByRole('heading', { name: 'Settings', level: 1 }))
    ).toBeVisible();
    if (await action.isVisible()) await openCaseAdministration(page);
  }
}
async function backend(
  page: Page,
  saveFails = false,
  keepWarnings = false,
  initialPolicy = policy()
) {
  await page.route('**/api/**', (route) => route.abort());
  let stored = initialPolicy;
  let puts = 0;
  let validations = 0;
  await page.route('**/Configuration/policy', async (route) => {
    if (route.request().method() === 'PUT') {
      puts++;
      if (saveFails) {
        await route.fulfill({ status: 400, json: { errors: [blockingError] } });
        return;
      }
      stored = route.request().postDataJSON();
    }
    await route.fulfill({ json: stored });
  });
  await page.route('**/Configuration/policy/validation', async (route) => {
    validations++;
    await route.fulfill({
      json: {
        errors: [],
        warnings: puts && !saveFails && !keepWarnings ? [] : [warning],
      },
    });
  });
  return { puts: () => puts, validations: () => validations };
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
async function openCaseAdministration(page: Page) {
  const action = page.getByRole('button', {
    name: 'Manage Arrangements & Functions',
    exact: true,
  });
  const drawer = page.getByRole('dialog', {
    name: 'Manage Arrangements & Functions',
    exact: true,
  });
  await expect(action.or(drawer)).toBeVisible();
  if (await action.isVisible()) await action.click();
  await expect(drawer).toBeVisible();
}
async function addFunction(
  page: Page,
  arrangement = 'Hosting',
  role = 'Family Friend'
) {
  await openCaseAdministration(page);
  const management = page.getByRole('dialog', {
    name: 'Manage Arrangements & Functions',
    exact: true,
  });
  await management.getByText('Arrangements', { exact: true }).click();
  await management.getByText(arrangement, { exact: true }).click();
  await management.getByText('Arrangement Functions', { exact: true }).click();
  const section = management
    .locator('.MuiAccordion-root')
    .filter({ has: page.getByText('Arrangement Functions', { exact: true }) })
    .last();
  await section.getByRole('button', { name: 'Add', exact: true }).click();
  await page
    .getByRole('textbox', { name: 'Function', exact: true })
    .fill('New Function');
  await page
    .getByRole('combobox', { name: 'Eligible Individual Volunteer Roles' })
    .click();
  await page.getByRole('option', { name: role, exact: true }).click();
  await page.getByRole('textbox', { name: 'Function', exact: true }).click();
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
  test(
    'dedicated Settings route renders ' + section.label,
    async ({ page }) => {
      const requests = await backend(page);
      await mount(page, section.id, undefined, section.id === 'casePolicy');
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
        volunteerPolicy: () =>
          page.getByText('Volunteer Roles', { exact: true }),
        organizationPolicy: () =>
          page.getByRole('heading', {
            name: 'Organization approval roles',
            exact: true,
          }),
        accessLevels: () =>
          page.getByText('No access levels yet for this location.', {
            exact: true,
          }),
      };
      await expect(content[section.id]()).toBeVisible();
      expect(requests.puts()).toBe(0);
    }
  );

test('integrated arrangement CRUD refreshes matrix columns and preserves search and history', async ({
  page,
}) => {
  const initial = requirementPolicy();
  const requests = await backend(page, false, false, initial);
  let stored: ReturnType<typeof caseMatrixPolicy> = initial;
  page.on('request', (request) => {
    if (request.method() === 'PUT') {
      expect(request.url()).toContain('/org/a/');
      stored = request.postDataJSON();
    }
  });
  await mount(page, 'casePolicy', undefined, true);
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
  await expect(page.locator('.MuiDrawer-root')).toHaveCount(0);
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
    .getByRole('button', {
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
    .getByRole('button', { name: 'Close administration', exact: true })
    .click();
  await expect(
    matrix.getByText('Renamed Hosting', { exact: true })
  ).toBeVisible();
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

test('integrated function and case assignment CRUD reuse eligibility forms and preserve siblings', async ({
  page,
}) => {
  await page.addInitScript(() => {
    Reflect.set(window, '__QA_ROLES__', [{ roleName: 'QA Coordinator' }]);
    Reflect.set(window, '__QA_VISIBLE_FAMILIES__', [
      {
        family: {
          adults: [
            {
              item1: {
                id: '22222222-2222-4222-8222-222222222222',
                firstName: 'QA',
                lastName: 'Person',
              },
            },
          ],
          children: [],
        },
      },
    ]);
  });
  const initial = policy();
  Object.assign(initial.volunteerPolicy.volunteerFamilyRoles, {
    Household: { volunteerFamilyRoleType: 'Household', policyVersions: [] },
  });
  const requests = await backend(page, false, false, initial);
  let stored: ReturnType<typeof caseMatrixPolicy> = initial;
  page.on('request', (request) => {
    if (request.method() === 'PUT') stored = request.postDataJSON();
  });
  await mount(page, 'casePolicy', undefined, true);
  await page
    .getByRole('button', {
      name: 'Manage Arrangements & Functions',
      exact: true,
    })
    .click();
  const management = page.getByRole('dialog', {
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
  await page.getByRole('option', { name: 'QA Person', exact: true }).click();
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
  expect(
    stored.referralPolicy.arrangementPolicies[0].arrangementFunctions[0]
      .eligiblePeople
  ).toEqual(['22222222-2222-4222-8222-222222222222']);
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
          .getByText('QA Person', { exact: true })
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
  await page
    .getByRole('option', { name: 'QA Coordinator', exact: true })
    .click();
  await page.getByRole('textbox', { name: 'Function', exact: true }).click();
  await page
    .getByRole('combobox', { name: 'Eligible People', exact: true })
    .click();
  await page.getByRole('option', { name: 'QA Person', exact: true }).click();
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
  ).toEqual(['QA Coordinator']);
  expect(
    stored.referralPolicy.functionAssignmentPolicies[0].eligibility
      .eligiblePeople
  ).toEqual(['22222222-2222-4222-8222-222222222222']);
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
    .getByRole('button', { name: 'Close administration', exact: true })
    .click();
  await expect(page).toHaveURL('/org/org/a/settings/case-policies');
});

test('administration direct access rejects restricted users without policy requests', async ({
  page,
}) => {
  const requests = await backend(page);
  await page.addInitScript('window.__QA_ALLOWED__ = false');
  await mount(
    page,
    'casePolicy',
    '/org/org/a/settings/case-policies/administration'
  );
  await expect(page.getByRole('alert')).toContainText(
    'This location is restricted or unavailable.'
  );
  expect(requests.puts()).toBe(0);
  expect(requests.validations()).toBe(0);
});

test('legacy tabs redirect to the explicitly targeted location', async ({
  page,
}) => {
  const requests = await backend(page);
  const reads: string[] = [];
  page.on('request', (request) => {
    if (
      request.method() === 'GET' &&
      request.url().endsWith('/Configuration/policy')
    )
      reads.push(request.url());
  });
  for (const section of settingsSections) {
    await mount(
      page,
      section.id,
      '/org/org/a/settings/locations/b?tab=' + section.id,
      true
    );
    await expect(page).toHaveURL(settingsSectionPath('org', 'b', section.id));
    await expect(
      page
        .getByRole('navigation', { name: 'breadcrumb' })
        .getByRole('link', { name: 'Settings', exact: true })
    ).toHaveAttribute('href', '/org/org/b/settings');
  }
  expect(
    reads.every((url) => url.includes('/org/b/Configuration/policy'))
  ).toBe(true);
  expect(requests.puts()).toBe(0);
});

test.describe('Settings categories with unavailable sections', () => {
  test.use({
    featureFlags: {
      [SELF_SERVICE_POLICY_FEATURE_FLAG]: false,
      [ORGANIZATION_CATEGORIES_FEATURE_FLAG]: false,
    },
  });
  test('hidden sections are absent from cards and sidebar and restricted category URLs are blocked', async ({
    page,
  }) => {
    await page.addInitScript(() =>
      Object.assign(window, { __QA_SETTINGS_NAVIGATION__: true })
    );
    const requests = await backend(page);
    await mount(page, 'basic', '/org/org/a/settings/location-settings');
    const sidebar = page.getByRole('complementary', {
      name: 'Settings sidebar',
    });
    await expect(page.getByRole('heading', { level: 6 })).toHaveText([
      'Location',
      'Access Levels',
    ]);
    await expect(
      sidebar.getByRole('link', { name: 'Case Policies', exact: true })
    ).toHaveCount(0);
    await sidebar
      .getByRole('link', { name: 'Tenant', exact: true })
      .click();
    await expect(page.getByRole('heading', { level: 6 })).toHaveText(['Roles']);
    await expect(
      sidebar.getByRole('link', {
        name: 'Organization Categories',
        exact: true,
      })
    ).toHaveCount(0);
    await page.addInitScript('window.__QA_ALLOWED__ = false');
    await mount(page, 'basic', '/org/org/a/settings/tenant');
    await expect(page.getByRole('alert')).toHaveText(
      'Settings are restricted or unavailable.'
    );
    await expect(sidebar.getByRole('link')).toHaveCount(0);
    expect(requests.puts()).toBe(0);
    expect(requests.validations()).toBe(0);
  });
});

test('browser back and location switches guard a dirty draft without leaking it', async ({
  page,
}) => {
  const requests = await backend(page, false, false, actionDefinitionPolicy());
  await mount(page, 'basic', '/org/org/a/settings');
  await page.getByRole('button', { name: /^Location Settings/ }).click();
  await page.getByRole('button', { name: /Action Definitions/ }).click();
  const cell = page.locator(
    '[data-id="Dynamic activity"] [data-field="instructions"]'
  );
  await cell.click();
  await cell.locator('input').fill('Only A');
  await cell.locator('input').press('Enter');
  await expect(
    page.getByText('1 unsaved change', { exact: true })
  ).toBeVisible();
  const decision7 = policyDecision(page, false);
  await page.goBack();
  await decision7;
  await expect(page).toHaveURL(/settings\/action-definitions/);
  await expect(cell).toHaveText('Only A');
  const decision8 = policyDecision(page, false);
  await page.getByRole('link', { name: 'Location B', exact: true }).click();
  await decision8;
  await expect(page).toHaveURL('/org/org/a/settings/action-definitions');
  await expect(cell).toHaveText('Only A');
  const decision9 = policyDecision(page, true);
  await page.getByRole('link', { name: 'Location B', exact: true }).click();
  await decision9;
  await expect(page).toHaveURL('/org/org/b/settings/action-definitions');
  await expect(cell).not.toHaveText('Only A');
  expect(requests.puts()).toBe(0);
});

test('Access Levels is read-only unless the current user is an organization administrator', async ({
  page,
}) => {
  await backend(page);
  await mount(page, 'accessLevels');
  await expect(
    page.getByRole('button', { name: 'Add new Access Level', exact: true })
  ).toHaveCount(0);
  await page.addInitScript('window.__QA_ADMIN__ = true');
  await mount(page, 'accessLevels');
  await page
    .getByRole('button', { name: 'Add new Access Level', exact: true })
    .click();
  await expect(
    page.getByRole('heading', { name: 'Add New Access Level', exact: true })
  ).toBeVisible();
  await cancelPolicyForm(page);
});

test('restricted Settings pages never load policy data', async ({ page }) => {
  const requests = await backend(page);
  await page.addInitScript('window.__QA_ALLOWED__ = false');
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

test.describe('Case Policies matrix', () => {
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
      const requests = await backend(page, false, false, initial);
      let saved: EffectiveLocationPolicy | undefined;
      page.on('request', (request) => {
        if (request.method() === 'PUT') saved = request.postDataJSON();
      });
      await mount(page, 'casePolicy', undefined, true);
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
            : 'Hosting / Base',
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
        .getByRole('switch', { name: 'Requirement 1 Required', exact: true })
        .uncheck();
      if (variant)
        await expect(
          dialog.getByRole('combobox', { name: 'Schedule type', exact: true })
        ).toHaveText('One-time');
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
    const initial = policy();
    initial.actionDefinitions = { Only: { documentLink: 0, noteEntry: 0 } };
    Object.assign(initial.referralPolicy.arrangementPolicies[0], {
      requiredSetupActions: [{ actionName: 'Only', isRequired: true }],
      requiredSetupActions_PRE_MIGRATION: [
        { actionName: 'Only', isRequired: true },
      ],
    });
    await backend(page, false, false, initial);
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
    await mount(page, 'casePolicy', undefined, true);
    const grid = page.getByRole('grid', {
      name: 'Case Policies requirements matrix',
      exact: true,
    });
    const row = grid.locator('[data-id="Only"]');
    const cell = row.locator('[data-field=\'["Hosting",null,null]\']');
    await cell.click();
    const editor = page.getByRole('dialog', { name: /^Edit Only/ });
    await editor
      .getByRole('button', {
        name: 'Not used — remove requirement 1',
        exact: true,
      })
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
      cell.getByText('Base · Setup · Required', { exact: true })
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
    const requests = await backend(page, false, false, initial);
    let saved: EffectiveLocationPolicy | undefined;
    page.on('request', (request) => {
      if (request.method() === 'PUT') saved = request.postDataJSON();
    });
    await mount(page, 'casePolicy', undefined, true);
    const grid = page.getByRole('grid', {
      name: 'Case Policies requirements matrix',
      exact: true,
    });
    await expect(
      grid.getByRole('columnheader', { name: 'Actions', exact: true })
    ).toHaveAttribute('data-field', 'actionName');
    await expect(
      grid.getByRole('columnheader', { name: 'Base', exact: true })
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
    await expect(editor).toHaveAccessibleName('Edit Form — Hosting / Base');
    await expect(
      editor.getByText(
        'Base requirements apply to every variant. Additional variant requirements never override Base. Use the Base column to change base requirements.',
        { exact: true }
      )
    ).toBeVisible();
    await editor
      .getByRole('switch', { name: 'Requirement 1 Required', exact: true })
      .setChecked(false);
    await editor
      .getByRole('button', { name: 'Apply to draft', exact: true })
      .click();
    await expect(
      matrixCell(page, 'Form', 'Provider function', 'First profile').getByText(
        'Base \u00b7 Setup \u00b7 Optional',
        { exact: true }
      )
    ).toHaveCount(0);
    await expect(
      matrixCell(page, 'Form', 'Provider function', 'Second profile').getByText(
        'Base \u00b7 Setup \u00b7 Optional',
        { exact: true }
      )
    ).toHaveCount(0);
    await expect(
      matrixCell(page, 'Form').getByText('Base \u00b7 Setup \u00b7 Optional', {
        exact: true,
      })
    ).toBeVisible();
    editor = await openMatrixCell(page, 'Provider function', 'First profile');
    await expect(
      editor.getByText('Base · Setup · Optional (edit in the Base column)', {
        exact: true,
      })
    ).toBeVisible();
    await editor
      .getByRole('switch', { name: 'Requirement 1 Required', exact: true })
      .setChecked(true);
    await expect(
      editor.getByRole('button', { name: 'Add Closeout', exact: true })
    ).toHaveCount(0);
    await editor
      .getByRole('switch', { name: 'Requirement 2 Required', exact: true })
      .setChecked(false);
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
      first.getByText('Base \u00b7 Setup \u00b7 Optional', { exact: true })
    ).toHaveCount(0);
    await expect(
      first.getByText('Additional \u00b7 Setup \u00b7 Required', {
        exact: true,
      })
    ).toBeVisible();
    await expect(
      first.getByText('Additional \u00b7 Closeout \u00b7 Optional', {
        exact: true,
      })
    ).toBeVisible();
    expect(requests.puts()).toBe(0);
    await page
      .getByRole('button', { name: 'Save changes', exact: true })
      .click();
    await expect.poll(requests.puts).toBe(1);
    const arrangement = saved!.referralPolicy.arrangementPolicies[0];
    expect(arrangement.requiredSetupActions[0].isRequired).toBe(false);
    expect(
      arrangement.arrangementFunctions[0].variants[0].requiredSetupActions[0]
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
    const requests = await backend(page, false, false, initial);
    let saved: EffectiveLocationPolicy | undefined;
    page.on('request', (request) => {
      if (request.method() === 'PUT') saved = request.postDataJSON();
    });
    await mount(page, 'casePolicy', undefined, true);
    const editor = await openMatrixCell(page);
    await editor
      .getByRole('spinbutton', {
        name: 'Stage 1 occurrence limit',
        exact: true,
      })
      .fill('1');
    await editor
      .getByRole('button', { name: 'Add stage', exact: true })
      .click();
    await editor
      .getByRole('spinbutton', { name: 'Stage 2 interval (days)', exact: true })
      .fill('7');
    await editor
      .getByLabel('Unlimited occurrences', { exact: true })
      .nth(1)
      .check();
    await editor
      .getByRole('spinbutton', { name: 'Stage 2 interval (days)', exact: true })
      .press('Enter');
    await expect(editor).toBeVisible();
    await expect(
      page.getByRole('button', { name: 'Save changes', exact: true })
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
      matrixCell(page, 'Form').getByText('Stage 1: 2 days; 3 occurrence(s)', {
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
        .requiredMonitoringActionsNew[0].recurrence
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

test('initial Settings policy page shows warnings once and never saves', async ({
  page,
}) => {
  const requests = await backend(page);
  await mount(page);
  await expect(
    page.getByRole('region', { name: 'Action Definitions', exact: true })
  ).toBeVisible();
  await expect(page.getByRole('alert')).toContainText(warning);
  await expect(page.getByText(warning, { exact: true })).toHaveCount(1);
  expect(
    await page
      .getByText(warning, { exact: true })
      .evaluate((element) => element.closest('.ph-unmask') !== null)
  ).toBe(false);
  expect(requests.puts()).toBe(0);
  expect(requests.validations()).toBe(1);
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

test('action cells stage multiple values, cancel and save once while preserving advanced fields', async ({
  page,
}) => {
  const requests = await backend(page, false, false, actionDefinitionPolicy());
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
  await expect(page.getByRole('status')).toContainText(/unsaved change/i);
  await expect(
    page.getByText('2 unsaved changes', { exact: true })
  ).toBeVisible();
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

test('initial semantic errors and warnings are separate alerts', async ({
  page,
}) => {
  await backend(page);
  await page.route('**/Configuration/policy/validation', (route) =>
    route.fulfill({ json: { errors: [blockingError], warnings: [warning] } })
  );
  await mount(page);
  await expect(
    page.getByRole('alert').filter({ hasText: blockingError })
  ).toHaveCount(1);
  await expect(
    page.getByRole('alert').filter({ hasText: warning })
  ).toHaveCount(1);
  await expect(page.getByRole('alert')).toHaveCount(2);
});

test('failed save keeps the drawer values and existing warnings', async ({
  page,
}) => {
  const requests = await backend(page, true);
  await mount(page, 'casePolicy');
  await expect(page.getByText(warning, { exact: true })).toBeVisible();
  await addFunction(page);
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(page.getByTestId('policy-save-errors')).toContainText(
    blockingError
  );
  await expect(
    page.getByRole('textbox', { name: 'Function', exact: true })
  ).toHaveValue('New Function');
  await expect(page.getByText(warning, { exact: true })).toHaveCount(1);
  expect(requests.puts()).toBe(1);
  expect(requests.validations()).toBe(1);
});

async function addCaseFunctionAssignment(page: Page) {
  const section = page
    .locator('.MuiAccordion-root')
    .filter({ has: page.getByText('Functions', { exact: true }) })
    .first();
  await section.getByRole('button', { name: 'Add', exact: true }).click();
  await page
    .getByRole('textbox', { name: 'Function', exact: true })
    .fill('Case Coordinator');
  await page
    .getByRole('combobox', { name: 'Eligible Individual Volunteer Roles' })
    .click();
  await page
    .getByRole('option', { name: 'Family Friend', exact: true })
    .click();
  await page.getByRole('textbox', { name: 'Function', exact: true }).click();
}

test('failed function assignment save keeps the drawer open with its values', async ({
  page,
}) => {
  const requests = await backend(page, true);
  await mount(page, 'casePolicy');
  await expect(page.getByText(warning, { exact: true })).toBeVisible();
  await addCaseFunctionAssignment(page);
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(page.getByTestId('policy-save-errors')).toContainText(
    blockingError
  );
  await expect(
    page.getByText(
      'The changes could not be saved. Review the policy errors and try again.'
    )
  ).toBeVisible();
  await expect(
    page.getByRole('textbox', { name: 'Function', exact: true })
  ).toHaveValue('Case Coordinator');
  await expect(
    page.getByRole('button', { name: 'Save', exact: true })
  ).toBeEnabled();
  // Side panels render in a portal, so they need their own ph-unmask scope.
  expect(
    await page
      .getByText(
        'The changes could not be saved. Review the policy errors and try again.'
      )
      .evaluate((element) => element.closest('.ph-unmask') !== null)
  ).toBe(true);
  expect(requests.puts()).toBe(1);
});

test('successful function assignment save closes the drawer', async ({
  page,
}) => {
  const requests = await backend(page);
  await mount(page, 'casePolicy');
  await expect(page.getByText(warning, { exact: true })).toBeVisible();
  await addCaseFunctionAssignment(page);
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(
    page.getByRole('textbox', { name: 'Function', exact: true })
  ).not.toBeVisible();
  await expect(page.getByText('Case Coordinator')).toBeVisible();
  expect(requests.puts()).toBe(1);
});

test('warning-only save closes the drawer and refreshes warnings', async ({
  page,
}) => {
  const requests = await backend(page);
  await mount(page, 'casePolicy');
  await expect(page.getByText(warning, { exact: true })).toBeVisible();
  await addFunction(page);
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(
    page.getByRole('textbox', { name: 'Function', exact: true })
  ).not.toBeVisible();
  await expect(page.getByText(/^New Function -/)).toBeVisible();
  await expect(page.getByText(warning, { exact: true })).toHaveCount(0);
  expect(requests.puts()).toBe(1);
  expect(requests.validations()).toBe(2);
});

test('location switch ignores an older validation response', async ({
  page,
}) => {
  await backend(page);
  let release!: () => void;
  const delayed = new Promise<void>((resolve) => {
    release = resolve;
  });
  let started = false;
  await page.route('**/Configuration/policy/validation', async (route) => {
    const isA = route.request().url().includes('/a/Configuration');
    if (isA) {
      started = true;
      await delayed;
    }
    await route.fulfill({
      json: { errors: [], warnings: [isA ? warning : 'Location B warning'] },
    });
  });
  await mount(page);
  await expect.poll(() => started).toBe(true);
  await page.getByRole('link', { name: 'Location B', exact: true }).click();
  await expect(
    page.getByText('Location B warning', { exact: true })
  ).toBeVisible();
  const oldResponse = page.waitForResponse((response) =>
    response.url().includes('/a/Configuration/policy/validation')
  );
  release();
  await oldResponse;
  await expect(page.getByText(warning, { exact: true })).toHaveCount(0);
  await expect(
    page.getByText('Location B warning', { exact: true })
  ).toHaveCount(1);
});

test('validation network failure is distinct from semantic diagnostics', async ({
  page,
}) => {
  await backend(page);
  await page.route('**/Configuration/policy/validation', (route) =>
    route.fulfill({ status: 503, body: 'Unavailable' })
  );
  await mount(page);
  await expect(page.getByRole('alert')).toContainText(
    'Policy validation could not be loaded'
  );
  await expect(page.getByText(warning, { exact: true })).toHaveCount(0);
});

test('validation failure can be retried', async ({ page }) => {
  await backend(page);
  let validations = 0;
  await page.route('**/Configuration/policy/validation', (route) =>
    ++validations === 1
      ? route.fulfill({ status: 503, body: 'Unavailable' })
      : route.fulfill({ json: { errors: [], warnings: [warning] } })
  );
  await mount(page);
  await expect(page.getByRole('alert')).toContainText(
    'Policy validation could not be loaded'
  );
  await page.getByRole('button', { name: 'Try again', exact: true }).click();
  await expect(page.getByText(warning, { exact: true })).toBeVisible();
  await expect(
    page.getByText('Policy validation could not be loaded')
  ).toHaveCount(0);
  expect(validations).toBe(2);
});

test('saving disables duplicate submissions until persistence completes', async ({
  page,
}) => {
  await backend(page);
  let release!: () => void;
  const pending = new Promise<void>((resolve) => {
    release = resolve;
  });
  let puts = 0;
  await page.route('**/Configuration/policy', async (route) => {
    if (route.request().method() !== 'PUT') {
      await route.fallback();
      return;
    }
    puts++;
    await pending;
    await route.fulfill({ status: 400, json: { errors: [blockingError] } });
  });
  await mount(page, 'casePolicy');
  await expect(page.getByText(warning, { exact: true })).toBeVisible();
  await addFunction(page);
  const save = page.getByRole('button', { name: 'Save', exact: true });
  await save.click();
  await expect(save).toBeDisabled();
  await expect(
    page.getByRole('textbox', { name: 'Function', exact: true })
  ).toHaveValue('New Function');
  await save.evaluate((button) =>
    button
      .closest('form')!
      .dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }))
  );
  expect(puts).toBe(1);
  release();
  await expect(save).toBeEnabled();
  await expect(
    page.getByRole('textbox', { name: 'Function', exact: true })
  ).toHaveValue('New Function');
});

test('save that finishes after a location switch refreshes the saved location', async ({
  page,
}) => {
  await backend(page);
  let release!: () => void;
  const pending = new Promise<void>((resolve) => {
    release = resolve;
  });
  const stored: Record<string, unknown> = { a: policy(), b: policy() };
  await page.route('**/Configuration/policy', async (route) => {
    const location = route.request().url().includes('/a/Configuration')
      ? 'a'
      : 'b';
    if (route.request().method() === 'PUT') {
      await pending;
      stored[location] = route.request().postDataJSON();
    }
    await route.fulfill({ json: stored[location] });
  });
  const switchTo = (location: string) =>
    // The open drawer is modal, so switch locations through history like the back button.
    page.evaluate((target) => {
      window.history.pushState({}, '', target);
      window.dispatchEvent(new PopStateEvent('popstate'));
    }, `/org/org/${location}/settings/case-policies`);

  await mount(page, 'casePolicy');
  await expect(page.getByText(warning, { exact: true })).toBeVisible();
  await addFunction(page);
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(
    page.getByRole('button', { name: 'Save', exact: true })
  ).toBeDisabled();
  await switchTo('b');
  await expect(
    page
      .getByRole('navigation', { name: 'breadcrumb' })
      .getByRole('link', { name: 'Settings', exact: true })
  ).toHaveAttribute('href', '/org/org/b/settings');
  const saved = page.waitForResponse(
    (response) =>
      response.url().includes('/a/Configuration/policy') &&
      response.request().method() === 'PUT'
  );
  release();
  await saved;

  await switchTo('a');
  await expect(
    page
      .getByRole('navigation', { name: 'breadcrumb' })
      .getByRole('link', { name: 'Settings', exact: true })
  ).toHaveAttribute('href', '/org/org/a/settings');
  for (const section of ['Arrangements', 'Hosting', 'Arrangement Functions']) {
    if (section === 'Arrangements')
      await page
        .getByRole('button', {
          name: 'Manage Arrangements & Functions',
          exact: true,
        })
        .click();
    const header = page
      .locator('.MuiAccordionSummary-root')
      .filter({ has: page.getByText(section, { exact: true }) })
      .first();
    if ((await header.getAttribute('aria-expanded')) !== 'true')
      await header.click();
  }
  await expect(page.getByText(/^New Function -/)).toBeVisible();
  await expect(page.getByTestId('policy-save-errors')).toHaveCount(0);
});

test('revalidation replaces warnings rather than duplicating them', async ({
  page,
}) => {
  const requests = await backend(page, false, true);
  await mount(page, 'casePolicy');
  await expect(page.getByText(warning, { exact: true })).toBeVisible();
  await addFunction(page);
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(
    page.getByRole('textbox', { name: 'Function', exact: true })
  ).not.toBeVisible();
  await expect.poll(requests.validations).toBe(2);
  await expect(page.getByText(warning, { exact: true })).toHaveCount(1);
});

test('successful update supersedes an unfinished initial validation', async ({
  page,
}) => {
  await backend(page);
  let release!: () => void;
  const pending = new Promise<void>((resolve) => {
    release = resolve;
  });
  let validations = 0;
  await page.route('**/Configuration/policy/validation', async (route) => {
    const initial = ++validations === 1;
    if (initial) await pending;
    await route.fulfill({
      json: { errors: [], warnings: initial ? [warning] : [] },
    });
  });
  await mount(page, 'casePolicy', undefined, true);
  await expect(
    page
      .getByRole('status')
      .filter({ hasText: 'Checking policy configuration...' })
  ).toHaveCount(1);
  await addFunction(page);
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await expect.poll(() => validations).toBe(2);
  await expect(
    page
      .getByRole('status', { includeHidden: true })
      .filter({ hasText: 'Checking policy configuration...' })
  ).toHaveCount(0);
  const response = page.waitForResponse((result) =>
    result.url().endsWith('/policy/validation')
  );
  release();
  await response;
  await expect(page.getByText(warning, { exact: true })).toHaveCount(0);
});

test.describe('policy self-service disabled', () => {
  test.use({ featureFlags: { [SELF_SERVICE_POLICY_FEATURE_FLAG]: false } });
  test('administration direct URL redirects to Settings without policy requests', async ({
    page,
  }) => {
    const requests = await backend(page);
    await mount(
      page,
      'casePolicy',
      '/org/org/a/settings/case-policies/administration'
    );
    await expect(page).toHaveURL(/\/org\/org\/a\/settings\/?$/);
    expect(requests.validations()).toBe(0);
    expect(requests.puts()).toBe(0);
  });
  test('does not validate or save while the feature is disabled', async ({
    page,
  }) => {
    const requests = await backend(page);
    await mount(page);
    await expect(
      page.getByRole('heading', { name: 'Settings', level: 1 })
    ).toBeVisible();
    await expect(page.getByRole('status')).toHaveCount(0);
    await expect(page.getByRole('alert')).toHaveCount(0);
    expect(requests.validations()).toBe(0);
    expect(requests.puts()).toBe(0);
  });
});

test('supplied-policy regression persists a new function through reload with all warnings intact', async ({
  page,
}) => {
  const fixture = JSON.parse(
    readFileSync(
      fileURLToPath(
        new URL(
          '../../../test/CareTogether.Core.Test/Fixtures/asf-role-reference-policy.json',
          import.meta.url
        )
      ),
      'utf8'
    )
  );
  let stored = EffectiveLocationPolicy.fromJS(fixture);
  const originalReferences = stored.referralPolicy.functionPolicies.map(
    (functionPolicy) => ({
      name: functionPolicy.functionName,
      roles: functionPolicy.eligibility.eligibleIndividualVolunteerRoles,
    })
  );
  const diagnostics = (policy: EffectiveLocationPolicy) => {
    const roles = Object.keys(policy.volunteerPolicy.volunteerRoles);
    return policy.referralPolicy.functionPolicies.flatMap((functionPolicy) =>
      functionPolicy.eligibility.eligibleIndividualVolunteerRoles
        .filter(
          (role) =>
            !roles.some((known) => known.toLowerCase() === role.toLowerCase())
        )
        .map(
          (role) =>
            `Function Policy '${functionPolicy.functionName}' references unknown volunteer role '${role}'.`
        )
    );
  };
  const expected = diagnostics(stored);
  expect(expected).toHaveLength(15);
  let puts = 0;
  let validations = 0;

  // Reject any unmocked API traffic; this workflow never reaches real storage.
  await page.route('**/api/**', (route) => route.abort());
  await page.route('**/Configuration/policy', async (route) => {
    if (route.request().method() === 'PUT') {
      stored = EffectiveLocationPolicy.fromJS(route.request().postDataJSON());
      puts++;
    }
    await route.fulfill({ json: stored.toJSON() });
  });
  await page.route('**/Configuration/policy/validation', async (route) => {
    validations++;
    const candidate = EffectiveLocationPolicy.fromJS(
      route.request().postDataJSON()
    );
    await route.fulfill({
      json: { errors: [], warnings: diagnostics(candidate) },
    });
  });

  await mount(page, 'casePolicy');
  for (const message of expected)
    await expect(page.getByText(message, { exact: true })).toHaveCount(1);
  expect(puts).toBe(0);
  await addFunction(page, 'Overnight Hosting', 'Community Friend');
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(
    page.getByRole('textbox', { name: 'Function', exact: true })
  ).not.toBeVisible();
  await expect(page.getByText(/^New Function -/)).toBeVisible();
  await expect.poll(() => validations).toBe(2);
  for (const message of expected)
    await expect(page.getByText(message, { exact: true })).toHaveCount(1);
  expect(puts).toBe(1);
  expect(
    stored.referralPolicy.functionPolicies.map((functionPolicy) => ({
      name: functionPolicy.functionName,
      roles: functionPolicy.eligibility.eligibleIndividualVolunteerRoles,
    }))
  ).toEqual(originalReferences);

  await page.reload();
  await page.addScriptTag({ content: bundle });
  await openCaseAdministration(page);
  await expect.poll(() => validations).toBe(3);
  for (const message of expected)
    await expect(page.getByText(message, { exact: true })).toHaveCount(1);
  await page.getByText('Arrangements', { exact: true }).click();
  await page
    .getByRole('dialog', {
      name: 'Manage Arrangements & Functions',
      exact: true,
    })
    .getByText('Overnight Hosting', { exact: true })
    .click();
  await page.getByText('Arrangement Functions', { exact: true }).click();
  await expect(page.getByText(/^New Function -/)).toBeVisible();
  expect(puts).toBe(1);
});
