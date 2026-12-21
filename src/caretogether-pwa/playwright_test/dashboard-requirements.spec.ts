import type { Locator, Page } from '@playwright/test';
import { expect, test } from './support/fixtures';
import {
  ATLANTIS_LOCATION_ID,
  ATLANTIS_ORGANIZATION_ID,
  ATLANTIS_ROUTE,
  EL_DORADO_LOCATION_ID,
  locationRoute,
} from './support/constants';
import { expectNoHorizontalOverflow } from './support/layout';
import { ORGANIZATION_APPROVALS_FEATURE_FLAG } from '../src/featureFlags';
import {
  noteSnoozeToken,
  snoozeStoragePrefix,
} from '../src/Dashboard/dashboardSnoozes';
import {
  Permission,
  NoteStatus,
  RoleApprovalStatus,
  V1ReferralNoteStatus,
} from '../src/GeneratedClient';

const doeId = '11111111-1111-1111-1111-111111111111';

test.use({
  featureFlags: { [ORGANIZATION_APPROVALS_FEATURE_FLAG]: true },
  timezoneId: 'Pacific/Honolulu',
  viewport: { width: 1440, height: 900 },
});

function dashboardTab(page: Page, label: string) {
  return page.getByRole('tab', { name: new RegExp(`^${label}\\b`) });
}

const tabCountNouns: Record<string, string> = {
  'Past due': 'requirement',
  'Notes to review': 'note',
  'Due soon': 'requirement',
  'Expiring approvals': 'item',
};

async function expectTabCount(page: Page, label: string, count: number) {
  const noun = `${tabCountNouns[label]}${count === 1 ? '' : 's'}`;
  await expect(dashboardTab(page, label)).toHaveAccessibleName(
    `${label}, ${count} ${noun}`
  );
}

const noteTimestamp = '2026-11-26T12:00:00Z';
const noteDateText = new Date(noteTimestamp).toLocaleDateString('en-US', {
  timeZone: 'UTC',
  month: 'short',
  day: 'numeric',
  year: 'numeric',
});

function noteAction(action: string) {
  return new RegExp(`^${action} note for .+, ${noteDateText}$`);
}

function dashboardGrid(page: Page, name: string) {
  return page
    .getByRole('grid', { name, exact: true })
    .or(page.getByRole('treegrid', { name, exact: true }));
}

function dashboardPanel(page: Page, label: string) {
  return page.getByRole('tabpanel', { name: new RegExp(`^${label}\\b`) });
}

async function expectDashboard(page: Page) {
  await expect(page).toHaveURL(ATLANTIS_ROUTE);
  await expect(
    page.getByRole('heading', { level: 1, name: 'Dashboard', exact: true })
  ).toBeVisible();
}

function dataRows(grid: Locator) {
  return grid
    .getByRole('row')
    .filter({ has: grid.page().getByRole('gridcell') });
}

test('edits, approves, and deletes family and referral notes without leaving the Dashboard @pr', async ({
  page,
}) => {
  const referralId = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaab';
  const familyNote = {
    id: doeId,
    contents: 'Family draft for review',
    status: NoteStatus.Draft,
    lastEditTimestampUtc: noteTimestamp,
    createdTimestampUtc: noteTimestamp,
  };
  const familySnoozeToken = noteSnoozeToken({
    source: 'family',
    recordId: doeId,
    id: familyNote.id,
    note: {
      createdTimestampUtc: new Date(noteTimestamp),
      lastEditTimestampUtc: new Date(noteTimestamp),
    },
  });
  const scopePrefix = snoozeStoragePrefix({
    userId: '',
    organizationId: ATLANTIS_ORGANIZATION_ID,
    locationId: ATLANTIS_LOCATION_ID,
  });
  const scopeStart = scopePrefix.indexOf('[');
  const scopeSuffix = scopePrefix.slice(scopePrefix.indexOf(','));
  async function storedFamilySnoozes() {
    return page.evaluate(
      ({ prefix, suffix }) =>
        Object.keys(localStorage)
          .filter((key) => key.startsWith(prefix) && key.endsWith(suffix))
          .map((key) => ({ key, wakeAt: Number(localStorage.getItem(key)) })),
      {
        prefix: scopePrefix.slice(0, scopeStart) + '["',
        suffix: scopeSuffix + familySnoozeToken,
      }
    );
  }
  const referralNote = {
    id: referralId,
    referralId,
    contents: 'Referral draft for review',
    status: V1ReferralNoteStatus.Draft,
    lastEditTimestampUtc: noteTimestamp,
    createdTimestampUtc: noteTimestamp,
  };
  const familyDiscard = {
    ...familyNote,
    id: referralId,
    contents: 'Family draft to delete',
  };
  const referralDiscard = {
    ...referralNote,
    id: doeId,
    contents: 'Referral draft to delete',
  };
  const familyNotes = [familyNote, familyDiscard];
  const referralNotes = [referralNote, referralDiscard];
  const referralAggregate = {
    discriminator: 'ReferralRecordsAggregate',
    id: referralId,
    referral: {
      userPermissions: [Permission.ViewV1Referral, Permission.EditV1Referral],
      referral: {
        referralId,
        familyId: doeId,
        title: 'Review intake',
        createdAtUtc: noteTimestamp,
        notes: referralNotes,
      },
    },
  };
  let familyAggregate: object;
  await page.route('**/Records', async (route) => {
    const response = await route.fetch();
    const records = (await response.json()) as Array<{
      id: string;
      family?: { notes?: object[]; userPermissions: Permission[] };
    }>;
    for (const record of records) {
      if (!record.family) continue;
      record.family.notes = record.id === doeId ? familyNotes : [];
      if (record.id !== doeId) continue;
      record.family.userPermissions.push(
        Permission.ApproveNotes,
        Permission.AddEditDraftNotes,
        Permission.DiscardDraftNotes
      );
      familyAggregate = record;
    }
    await route.fulfill({ response, json: [...records, referralAggregate] });
  });
  const started = Promise.withResolvers<void>();
  const release = Promise.withResolvers<void>();
  let familyApprovalRequests = 0;
  await page.route('**/Records/atomicRecordsCommand', async (route) => {
    const { command } = route.request().postDataJSON();
    switch (command.discriminator) {
      case 'EditDraftNote':
        familyNote.contents = command.draftNoteContents;
        break;
      case 'EditV1ReferralDraftNote':
        referralNote.contents = command.draftNoteContents;
        break;
      case 'ApproveNote':
        familyApprovalRequests++;
        started.resolve();
        await release.promise;
        familyNote.status = NoteStatus.Approved;
        break;
      case 'ApproveV1ReferralNote':
        referralNote.status = V1ReferralNoteStatus.Approved;
        break;
      case 'DiscardDraftNote':
        expect(command.noteId).toBe(familyDiscard.id);
        familyNotes.pop();
        break;
      case 'DiscardV1ReferralDraftNote':
        expect(command.noteId).toBe(referralDiscard.id);
        referralNotes.pop();
        break;
      default:
        await route.fallback();
        return;
    }
    await route.fulfill({
      json: [command.referralId ? referralAggregate : familyAggregate],
    });
  });
  await page.clock.install();
  await page.goto(ATLANTIS_ROUTE);
  const notesTab = dashboardTab(page, 'Notes to review');
  const panel = page.getByRole('tabpanel');
  const grid = dashboardGrid(page, 'Notes awaiting review');
  const row = (contents: string) =>
    panel.getByRole('row').filter({ hasText: contents });
  const noteCount = (count: number) =>
    expectTabCount(page, 'Notes to review', count);
  const sourceFilter = (name: string) => panel.getByRole('button', { name });
  await noteCount(4);
  await notesTab.click();
  await expect(notesTab).toHaveAttribute('aria-selected', 'true');
  await expect(dataRows(grid)).toHaveCount(4);
  expect(await storedFamilySnoozes()).toHaveLength(0);
  await expect(sourceFilter('All notes (4)')).toHaveAttribute(
    'aria-pressed',
    'true'
  );
  await sourceFilter('Families (2)').click();
  await expect(sourceFilter('Families (2)')).toHaveAttribute(
    'aria-pressed',
    'true'
  );
  await expect(dataRows(grid)).toHaveCount(2);
  await expect(row(familyDiscard.contents)).toBeVisible();
  await expect(row(referralNote.contents)).toHaveCount(0);
  await sourceFilter('Referrals (2)').click();
  await expect(dataRows(grid)).toHaveCount(2);
  await expect(row(referralDiscard.contents)).toBeVisible();
  await expect(row(familyNote.contents)).toHaveCount(0);
  await sourceFilter('All notes (4)').click();
  await expect(dataRows(grid)).toHaveCount(4);
  await row(familyNote.contents)
    .getByRole('gridcell', { name: familyNote.contents })
    .click();
  await expect(page).toHaveURL(
    (url) =>
      url.pathname.endsWith(`/families/${doeId}`) &&
      url.searchParams.get('section') === 'notes'
  );
  await page.goBack();
  await expectDashboard(page);
  const familySnooze = row(familyNote.contents).getByRole('button', {
    name: noteAction('Snooze'),
  });
  await familySnooze.click();
  const snoozeDrawer = page.getByRole('dialog', { name: 'Snooze until' });
  await expect(snoozeDrawer.getByRole('radio')).toHaveCount(4);
  await snoozeDrawer.getByRole('button', { name: 'Cancel' }).click();
  await familySnooze.press('Enter');
  await snoozeDrawer
    .getByRole('button', { name: 'Snooze', exact: true })
    .click();
  await noteCount(3);
  await expect(row(familyNote.contents)).toHaveCount(0);
  await expect(page).toHaveURL(ATLANTIS_ROUTE);
  const persisted = await storedFamilySnoozes();
  expect(persisted).toHaveLength(1);
  await page.reload();
  await noteCount(3);
  await expect(grid).toBeVisible();
  await expect(row(familyNote.contents)).toHaveCount(0);
  const showSnoozed = panel.getByRole('button', { name: 'Show snoozed (1)' });
  await showSnoozed.click();
  await expect(
    dashboardGrid(page, 'Snoozed notes awaiting review')
  ).toBeVisible();
  const familyUnsnooze = row(familyNote.contents).getByRole('button', {
    name: noteAction('Unsnooze'),
  });
  await expect(familyUnsnooze).toBeVisible();
  await familyUnsnooze.click();
  await noteCount(4);
  await expect(grid).toBeVisible();
  expect(await storedFamilySnoozes()).toHaveLength(0);
  await expect(sourceFilter('All notes (4)')).toHaveAttribute(
    'aria-pressed',
    'true'
  );
  const restoredFeedback = page.getByText('Note returned to the dashboard.', {
    exact: true,
  });
  await expect(restoredFeedback).toBeVisible();
  await familySnooze.click();
  await snoozeDrawer
    .getByRole('button', { name: 'Snooze', exact: true })
    .click();
  await noteCount(3);
  await expect(familySnooze).toHaveCount(0);
  await expect(showSnoozed).toBeFocused();
  await showSnoozed.click();
  await expect(familyUnsnooze).toBeVisible();
  await page.evaluate((key) => {
    const newValue = JSON.stringify(Date.now() + 1000);
    localStorage.setItem(key, newValue);
    window.dispatchEvent(new StorageEvent('storage', { key, newValue }));
  }, persisted[0].key);
  await page.clock.fastForward(1000);
  await expect(familySnooze).toBeVisible();
  await noteCount(4);
  await row(familyNote.contents)
    .getByRole('button', { name: noteAction('Edit') })
    .click();
  await page
    .getByRole('textbox', { name: 'Notes', exact: true })
    .fill('Edited family draft');
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(row('Edited family draft')).toBeVisible();
  await row(referralNote.contents)
    .getByRole('button', { name: noteAction('Edit') })
    .click();
  await page
    .getByRole('textbox', { name: 'Note', exact: true })
    .fill('Edited referral draft');
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(row('Edited referral draft')).toBeVisible();
  await expect(page).toHaveURL(ATLANTIS_ROUTE);

  await row('Edited family draft')
    .getByRole('button', { name: noteAction('Approve') })
    .click();
  const familyDialog = page.getByRole('dialog', {
    name: /approve and finalize/,
  });
  const confirm = familyDialog.getByRole('button', {
    name: 'Approve',
    exact: true,
  });
  try {
    await confirm.evaluate((button: HTMLButtonElement) => {
      button.click();
      button.click();
    });
    await started.promise;
    await expect(confirm).toBeDisabled();
    await expect(
      page
        .getByRole('grid', {
          name: 'Notes awaiting review',
          exact: true,
          includeHidden: true,
        })
        .getByText('Edited family draft')
    ).toHaveCount(1);
  } finally {
    release.resolve();
  }
  await noteCount(3);
  await expect(row('Edited family draft')).toHaveCount(0);
  expect(familyApprovalRequests).toBe(1);
  await row('Edited referral draft')
    .getByRole('button', { name: noteAction('Approve') })
    .click();
  await page
    .getByRole('dialog')
    .getByRole('button', { name: 'Approve', exact: true })
    .click();
  await noteCount(2);
  await expect(row('Edited referral draft')).toHaveCount(0);
  const familyDelete = row(familyDiscard.contents).getByRole('button', {
    name: noteAction('Delete'),
  });
  const dialog = page.getByRole('dialog');
  await familyDelete.press('Enter');
  await dialog.getByRole('button', { name: 'Cancel', exact: true }).click();
  await expect(familyDelete).toBeVisible();
  await noteCount(2);
  await familyDelete.click();
  await dialog.getByRole('button', { name: 'Save', exact: true }).click();
  await noteCount(1);
  await expect(row(familyDiscard.contents)).toHaveCount(0);
  await row(referralDiscard.contents)
    .getByRole('button', { name: noteAction('Delete') })
    .click();
  await dialog.getByRole('button', { name: 'Delete', exact: true }).click();
  await noteCount(0);
  await expect(row(referralDiscard.contents)).toHaveCount(0);
  await expect(panel.getByText('No notes awaiting review.')).toBeVisible();
  await expect(page).toHaveURL(ATLANTIS_ROUTE);
});

test('Dashboard shows scoped requirement counts and opens the arrangement @pr', async ({
  page,
}) => {
  const loading = Promise.withResolvers<void>();
  let target: { v1CaseId: string; arrangementId: string } | undefined;
  const dueBy = new Date();
  dueBy.setUTCDate(dueBy.getUTCDate() + 10);
  type WireCase = {
    id: string;
    arrangements?: { id: string; missingRequirements?: unknown[] }[];
  };
  await page.route('**/Records', async (route) => {
    await loading.promise;
    const response = await route.fetch();
    const records = (await response.json()) as Array<{
      id: string;
      family?: {
        partneringFamilyInfo?: {
          openV1Case?: WireCase;
          closedV1Cases?: WireCase[];
        };
      };
    }>;
    const isAtlantis = new URL(route.request().url()).pathname.includes(
      `/${ATLANTIS_LOCATION_ID}/`
    );
    let injected = false;
    for (const record of records) {
      const partnering = record.family?.partneringFamilyInfo;
      const cases = [...(partnering?.closedV1Cases ?? [])];
      if (partnering?.openV1Case) cases.push(partnering.openV1Case);
      for (const v1Case of cases) {
        for (const arrangement of v1Case.arrangements ?? []) {
          arrangement.missingRequirements = [];
          if (
            !isAtlantis ||
            record.id !== doeId ||
            v1Case.id !== doeId ||
            arrangement.id !== doeId
          ) {
            continue;
          }
          target = { v1CaseId: v1Case.id, arrangementId: arrangement.id };
          injected = true;
          const imminent = {
            action: { actionName: 'Upcoming safety visit', isRequired: true },
            dueBy: dueBy.toISOString().slice(0, 10),
          };
          arrangement.missingRequirements = [
            imminent,
            imminent,
            {
              ...imminent,
              action: { actionName: 'Upcoming home visit', isRequired: true },
            },
            {
              action: {
                actionName: 'Outstanding safety visit',
                isRequired: true,
              },
              pastDueSince: '2020-02-29',
            },
          ];
        }
      }
    }
    if (isAtlantis)
      expect(injected, 'Seeded Doe case and arrangement').toBe(true);
    await route.fulfill({ response, json: records });
  });

  const recordsRequested = page.waitForRequest('**/Records');
  try {
    await page.goto(ATLANTIS_ROUTE, { waitUntil: 'domcontentloaded' });
    await recordsRequested;
    await expect(
      page
        .getByText(/^(Initializing\.\.\.|Loading\.\.\.|Loading dashboard…)$/)
        .first()
    ).toBeVisible();
    await expect(page.getByText('No past-due requirements.')).toHaveCount(0);
    await expect(
      page.getByText(
        'No approvals or requirements need attention in this view.'
      )
    ).toHaveCount(0);
  } finally {
    loading.resolve();
  }

  const pastDueTab = dashboardTab(page, 'Past due');
  const upcomingTab = dashboardTab(page, 'Due soon');
  const approvalTab = dashboardTab(page, 'Expiring approvals');
  const pastDue = dashboardGrid(page, 'Past-due requirements');
  const upcoming = dashboardGrid(page, 'Upcoming requirements');
  const pastDuePanel = dashboardPanel(page, 'Past due');
  const upcomingPanel = dashboardPanel(page, 'Due soon');
  const pastDueRow = dataRows(pastDue).filter({
    hasText: 'Outstanding safety visit',
  });
  const familyGroup = dataRows(pastDue).filter({ hasText: 'Doe Family (1)' });
  const groupByFamily = pastDuePanel.getByRole('button', {
    name: 'Group by family',
  });
  const upcomingRow = dataRows(upcoming).filter({
    hasText: 'Upcoming safety visit',
  });
  await expect(
    page.getByRole('tablist', { name: 'Dashboard sections' })
  ).toBeVisible();
  await expectTabCount(page, 'Past due', 1);
  await expectTabCount(page, 'Due soon', 3);
  await expect(pastDueTab).toHaveAttribute('aria-selected', 'true');
  await expect(dataRows(pastDue)).toHaveCount(1);
  await expect(groupByFamily).toHaveAttribute('aria-pressed', 'false');
  await expect(
    pastDueRow.getByRole('gridcell', { name: '02/29/20', exact: true })
  ).toBeVisible();
  await groupByFamily.click();
  await expect(groupByFamily).toHaveAttribute('aria-pressed', 'true');
  await expect(familyGroup).toBeVisible();
  await expect(
    familyGroup.getByRole('gridcell', { name: /^\d+ days$/ })
  ).toBeVisible();
  await expect(pastDueRow).toHaveCount(0);
  await page.reload();
  await expect(pastDueTab).toHaveAttribute('aria-selected', 'true');
  await expect(groupByFamily).toHaveAttribute('aria-pressed', 'true');
  await expect(familyGroup).toBeVisible();
  await expect(pastDueRow).toHaveCount(0);
  await groupByFamily.click();
  await expect(groupByFamily).toHaveAttribute('aria-pressed', 'false');
  await expect(familyGroup).toHaveCount(0);
  await expect(pastDueRow).toHaveCount(1);

  await upcomingTab.click();
  await expect(upcoming).toBeVisible();
  await expect(pastDue).toHaveCount(0);
  await expect(upcomingRow).toHaveCount(1);
  await expect(upcomingRow).toContainText('×2');
  await expect(
    upcoming.getByRole('button', { name: 'Snooze Upcoming safety visit' })
  ).toHaveCount(1);
  await upcomingPanel
    .getByRole('button', { name: 'Search', exact: true })
    .click();
  await upcomingPanel.getByRole('searchbox', { name: 'Search' }).fill('safety');
  await expect(dataRows(upcoming)).toHaveCount(1);
  await expect(upcomingRow).toHaveCount(1);
  await upcomingPanel
    .getByRole('button', { name: 'Clear', exact: true })
    .click();
  await expect(dataRows(upcoming)).toHaveCount(2);
  await page.reload();
  await expect(upcomingTab).toHaveAttribute('aria-selected', 'true');
  await expect(upcomingRow).toHaveCount(1);

  const action = upcomingRow.getByRole('gridcell', {
    name: /^Upcoming safety visit/,
  });
  await action.focus();
  await action.press('Enter');
  expect(target).toBeDefined();
  await expect(page).toHaveURL(
    (url) =>
      url.pathname.endsWith(`/families/${doeId}`) &&
      url.searchParams.get('v1CaseId') === target?.v1CaseId &&
      url.searchParams.get('arrangementId') === target?.arrangementId &&
      url.searchParams
        .get('arrangementRequirement')
        ?.includes('Upcoming safety visit') === true
  );
  await expect(
    page.getByRole('button', { name: 'close arrangement details' })
  ).toBeVisible();
  await expect(
    page.getByText('Dashboard selection', { exact: true })
  ).toHaveCount(0);

  await page.goBack();
  await expectDashboard(page);
  await expectTabCount(page, 'Due soon', 3);
  await expect(upcomingRow).toHaveCount(1);
  await pastDueTab.click();
  await pastDueRow
    .getByRole('gridcell', { name: /^Outstanding safety visit/ })
    .click();
  await expect(
    page.getByText('Dashboard selection', { exact: true })
  ).toBeVisible();
  await page.goBack();
  await expectDashboard(page);
  await expectTabCount(page, 'Due soon', 3);
  await expect(pastDueTab).toHaveAttribute('aria-selected', 'true');
  await expect(pastDueRow).toHaveCount(1);

  await upcomingTab.click();
  await upcoming
    .getByRole('button', { name: 'Snooze Upcoming safety visit' })
    .click();
  await page
    .getByRole('dialog', { name: 'Snooze until' })
    .getByRole('button', { name: 'Snooze', exact: true })
    .click();
  await expectTabCount(page, 'Due soon', 1);
  await expect(upcomingRow).toHaveCount(0);
  await upcomingPanel.getByRole('button', { name: 'Show snoozed (1)' }).click();
  const snoozedUpcoming = dashboardGrid(page, 'Snoozed upcoming requirements');
  await snoozedUpcoming
    .getByRole('button', { name: 'Unsnooze Upcoming safety visit' })
    .click();
  await expectTabCount(page, 'Due soon', 3);
  await expect(upcomingRow).toHaveCount(1);

  const upcomingTimeFrame = upcomingPanel.getByRole('combobox', {
    name: 'Upcoming requirements time frame',
  });
  const pastDueTimeFrame = pastDuePanel.getByRole('combobox', {
    name: 'Past-due requirements time frame',
  });
  const approvalTimeFrame = page.getByRole('combobox', {
    name: 'Expiring approvals and requirements time frame',
  });
  const showAll = page
    .getByRole('tabpanel')
    .getByRole('button', { name: 'Show all' });
  await approvalTab.click();
  await approvalTimeFrame.click();
  await page.getByRole('option', { name: 'Next 60 days', exact: true }).click();
  await expect(approvalTimeFrame).toHaveText('Next 60 days');
  await upcomingTab.click();
  await upcomingTimeFrame.click();
  await page.getByRole('option', { name: 'Next 7 days', exact: true }).click();
  await expectTabCount(page, 'Due soon', 0);
  await expect(
    upcoming.getByText('No upcoming requirements in the next 7 days.')
  ).toBeVisible();
  await expect(upcomingTimeFrame).toHaveText('Next 7 days');
  await pastDueTab.click();
  await expect(pastDueTimeFrame).toHaveText('All past due');
  await pastDueTimeFrame.click();
  await page.getByRole('option', { name: 'Last 7 days', exact: true }).click();
  await expect(
    page.getByText("1 older requirement isn't shown.", { exact: true })
  ).toBeVisible();
  await expectTabCount(page, 'Past due', 0);
  await expect(
    pastDue.getByText('No past-due requirements in the last 7 days.')
  ).toBeVisible();
  await upcomingTab.click();
  await expect(upcomingTimeFrame).toHaveText('Next 7 days');

  await page.reload();
  await expect(upcomingTimeFrame).toHaveText('Next 7 days');
  await pastDueTab.click();
  await expect(pastDueTimeFrame).toHaveText('Last 7 days');
  await showAll.click();
  await expectTabCount(page, 'Past due', 1);
  await expect(pastDueRow).toHaveCount(1);
  await expect(pastDueTimeFrame).toHaveText('All past due');
  await expect(showAll).toHaveCount(0);
  await pastDueTimeFrame.click();
  await page.getByRole('option', { name: 'Last 7 days', exact: true }).click();
  await expectTabCount(page, 'Past due', 0);

  await page.getByRole('combobox', { name: 'Location', exact: true }).click();
  await page.getByRole('option', { name: 'El Dorado', exact: true }).click();
  await expect(page).toHaveURL(
    locationRoute(ATLANTIS_ORGANIZATION_ID, EL_DORADO_LOCATION_ID)
  );
  await expect(pastDueTab).toHaveAttribute('aria-selected', 'true');
  await expect(pastDue.getByText('No past-due requirements.')).toBeVisible();
  await expect(pastDueTimeFrame).toHaveText('All past due');
  await upcomingTab.click();
  await expect(
    upcoming.getByText('No upcoming requirements in the next 30 days.')
  ).toBeVisible();
  await expect(upcomingTimeFrame).toHaveText('Next 30 days');
  await approvalTab.click();
  await expect(approvalTimeFrame).toHaveText('Next 30 days');
  await page.goBack();
  await expectDashboard(page);
  await expect(pastDueTab).toHaveAttribute('aria-selected', 'true');
  await expect(pastDueTimeFrame).toHaveText('Last 7 days');
  await upcomingTab.click();
  await expect(upcomingTimeFrame).toHaveText('Next 7 days');
  await approvalTab.click();
  await expect(approvalTimeFrame).toHaveText('Next 60 days');
});

test('shows expiring approvals and requirements and restores the independent UTC window @pr', async ({
  page,
}) => {
  const communityId = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
  let statusOnly = false;
  const now = new Date();
  now.setUTCDate(now.getUTCDate() + 12);
  const expirationDate = now.toISOString().slice(0, 10);
  now.setUTCDate(now.getUTCDate() - 1);
  const lastValidDay = now.toISOString().slice(0, 10);
  const daysAgo = (days: number) => {
    const date = new Date();
    date.setUTCDate(date.getUTCDate() - days);
    return date.toISOString().slice(0, 10);
  };
  const completed = (
    requirementName: string,
    expiresAtUtc: string,
    roleNames: string[]
  ) => ({
    requirementName,
    completedAtUtc: '2020-01-01',
    expiresAtUtc,
    roleNames,
  });
  const timeline = {
    ranges: [
      {
        start: '2020-01-01',
        end: now.toISOString().slice(0, 10),
        tag: RoleApprovalStatus.Approved,
      },
      {
        start: expirationDate,
        end: '9999-12-31',
        tag: RoleApprovalStatus.Expired,
      },
    ],
  };
  const role = {
    currentStatus: RoleApprovalStatus.Approved,
    effectiveRoleApprovalStatus: timeline,
    roleVersionApprovals: [],
  };
  await page.route('**/Records', async (route) => {
    const response = await route.fetch();
    const records = (await response.json()) as Array<{
      id: string;
      family?: {
        family: { primaryFamilyContactPersonId: string };
        userPermissions: Permission[];
        volunteerFamilyInfo?: object;
      };
      community?: { approvalInfo?: object };
    }>;
    for (const record of records) {
      if (record.family) record.family.volunteerFamilyInfo = undefined;
      if (record.community) record.community.approvalInfo = undefined;
    }
    const subject = records.find(({ id }) => id === doeId)?.family;
    expect(subject).toBeTruthy();
    const family = subject!;
    family.userPermissions.push(
      Permission.ViewApprovalStatus,
      Permission.ViewApprovalProgress
    );
    if (statusOnly) {
      family.userPermissions = family.userPermissions.filter(
        (permission) => permission !== Permission.ViewApprovalProgress
      );
    }
    family.volunteerFamilyInfo = {
      completedRequirements: [
        completed('Household check', daysAgo(3), ['Family Coach']),
      ],
      exemptedRequirements: [],
      familyRoleApprovals: {
        'Family Coach': role,
        'Legacy Coach': {
          ...role,
          currentStatus: RoleApprovalStatus.Expired,
          effectiveRoleApprovalStatus: {
            ranges: [
              {
                start: '2020-01-01',
                end: '2020-01-31',
                tag: RoleApprovalStatus.Approved,
              },
              {
                start: '2020-02-01',
                end: '9999-12-31',
                tag: RoleApprovalStatus.Expired,
              },
            ],
          },
        },
      },
      individualVolunteers: {
        [family.family.primaryFamilyContactPersonId]: {
          approvalStatusByRole: { 'Individual Coach': role },
          completedRequirements: [
            completed('Safety check', lastValidDay, ['Family Coach']),
          ],
          exemptedRequirements: [],
        },
      },
    };
    await route.fulfill({
      response,
      json: [
        ...records,
        {
          id: communityId,
          discriminator: 'CommunityRecordsAggregate',
          community: {
            community: { id: communityId, name: 'Community partners' },
            userPermissions: [
              Permission.ViewApprovalStatus,
              Permission.ViewApprovalProgress,
            ],
            approvalInfo: {
              approvalStatusByRole: {
                'Partner role': role,
                'Other role': {
                  ...role,
                  currentStatus: RoleApprovalStatus.Expired,
                  effectiveRoleApprovalStatus: {
                    ranges: [
                      {
                        start: '2022-04-08',
                        end: '9999-12-31',
                        tag: RoleApprovalStatus.Expired,
                      },
                    ],
                  },
                },
              },
              completedRequirements: [
                completed('Partner screening', daysAgo(2), ['Other role']),
              ],
              exemptedRequirements: [],
              missingRequirements: [],
              availableApplications: [],
            },
          },
        },
      ],
    });
  });

  await page.goto(ATLANTIS_ROUTE);
  const approvalTab = dashboardTab(page, 'Expiring approvals');
  const approvals = dashboardGrid(page, 'Expiring approvals and requirements');
  const approvalPanel = dashboardPanel(page, 'Expiring approvals');
  const rows = dataRows(approvals);
  const itemRow = (name: RegExp, subject: RegExp) =>
    rows
      .filter({ has: page.getByRole('gridcell', { name }) })
      .filter({ has: page.getByRole('gridcell', { name: subject }) });
  const itemCell = (name: RegExp, subject: RegExp) =>
    itemRow(name, subject).getByRole('gridcell', { name });
  const window = approvalPanel.getByRole('combobox', {
    name: 'Expiring approvals and requirements time frame',
  });
  await expectTabCount(page, 'Expiring approvals', 7);
  await approvalTab.click();
  await expect(window).toHaveText('Next 30 days');
  await expect(rows).toHaveCount(7);
  await expect(rows).toHaveText([
    /Expired/,
    /Expired/,
    /Expired/,
    /Expiring/,
    /Expiring/,
    /Expiring/,
    /Expiring/,
  ]);
  await expect(rows.first()).toContainText('Legacy Coach');
  const family = itemRow(/^Family Coach/, /^John Doe Family$/);
  const individual = itemRow(/^Individual Coach/, /Doe/);
  const organization = itemRow(/^Partner role/, /^Community partners$/);
  await expect(family).toBeVisible();
  await expect(individual).toBeVisible();
  await expect(organization).toBeVisible();

  await window.click();
  await page.getByRole('option', { name: 'Next 7 days' }).click();
  await expectTabCount(page, 'Expiring approvals', 3);
  await expect(rows).toHaveCount(3);
  await page.reload();
  await expect(approvalTab).toHaveAttribute('aria-selected', 'true');
  await expect(window).toHaveText('Next 7 days');
  await window.click();
  await page.getByRole('option', { name: 'Next 14 days' }).click();
  await expectTabCount(page, 'Expiring approvals', 7);

  const familyRequirement = itemCell(/^Household check/, /^John Doe Family$/);
  await familyRequirement.focus();
  await familyRequirement.press('Enter');
  await expect(page).toHaveURL(
    (url) =>
      url.pathname.endsWith(`/families/${doeId}`) &&
      url.searchParams.get('approvalAction') === 'Household check'
  );
  await page.goBack();
  await expectDashboard(page);
  await itemCell(/^Partner screening/, /^Community partners$/).click();
  await expect(page).toHaveURL(
    (url) =>
      url.pathname.endsWith(`/organizations/organization/${communityId}`) &&
      url.searchParams.get('approvalAction') === 'Partner screening'
  );
  await page.goBack();
  await expectDashboard(page);
  await itemCell(/^Legacy Coach/, /^John Doe Family$/).click();
  await expect(page).toHaveURL(
    (url) =>
      url.pathname.endsWith(`/families/${doeId}`) &&
      url.searchParams.get('approvalRole') === 'Legacy Coach'
  );
  await expect(
    page.getByRole('button', { name: 'close role details' })
  ).toBeVisible();
  await expect(page.locator('#role-details-title')).toHaveText('Legacy Coach');
  statusOnly = true;
  await page.reload();
  await expect(
    page.getByText('Dashboard selection', { exact: true })
  ).toBeVisible();
  await expect(
    page.getByRole('button', { name: /Legacy Coach.*Expired/ })
  ).toBeVisible();
  await expect(
    page.getByRole('button', { name: 'close role details' })
  ).toHaveCount(0);
});

test.describe('on a phone', () => {
  test.use({ viewport: { width: 375, height: 800 } });

  test('Dashboard section dropdown switches sections and shows list cards on a phone @pr', async ({
    page,
  }) => {
    const note = {
      id: doeId,
      contents: 'Phone draft for review',
      status: NoteStatus.Draft,
      lastEditTimestampUtc: noteTimestamp,
      createdTimestampUtc: noteTimestamp,
    };
    await page.route('**/Records', async (route) => {
      const response = await route.fetch();
      const records = (await response.json()) as Array<{
        id: string;
        family?: { notes?: object[]; userPermissions: Permission[] };
      }>;
      for (const record of records) {
        if (!record.family) continue;
        record.family.notes = record.id === doeId ? [note] : [];
        if (record.id !== doeId) continue;
        record.family.userPermissions.push(Permission.ApproveNotes);
      }
      await route.fulfill({ response, json: records });
    });

    await page.goto(ATLANTIS_ROUTE);
    const section = page.getByRole('combobox', { name: 'Dashboard section' });
    await expect(section).toBeVisible();
    await expect(section).toHaveText(/^Past due \(\d+\)$/);
    await section.click();
    await expect(page.getByRole('option')).toHaveText([
      /^Past due \(\d+\)$/,
      'Notes to review (1)',
      /^Due soon \(\d+\)$/,
      /^Expiring approvals \(\d+\)$/,
    ]);
    await page.getByRole('option', { name: 'Notes to review (1)' }).click();
    await expect(section).toHaveText('Notes to review (1)');

    const notes = dashboardGrid(page, 'Notes awaiting review');
    const notesPanel = page.getByRole('region').filter({ has: notes });
    const card = dataRows(notes).filter({ hasText: 'Phone draft for review' });
    await expect(card).toBeVisible();
    await expect(card.getByText('Family', { exact: true })).toBeVisible();
    await expect(
      card.getByText(/^\d{2}\/\d{2}\/\d{2} · (Today|\d+ days?)$/)
    ).toBeVisible();
    await expect(
      card.getByRole('button', { name: noteAction('Approve') })
    ).toBeVisible();
    const snooze = card.getByRole('button', { name: noteAction('Snooze') });
    await expect(snooze).toBeVisible();
    const box = await snooze.boundingBox();
    expect(box?.width).toBeGreaterThanOrEqual(44);
    expect(box?.height).toBeGreaterThanOrEqual(44);
    const searchBox = await notesPanel
      .getByRole('searchbox', { name: 'Search' })
      .boundingBox();
    expect(searchBox!.y + searchBox!.height).toBeLessThanOrEqual(box!.y);
    await expectNoHorizontalOverflow(page);
  });
});
