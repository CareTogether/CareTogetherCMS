import assert from 'node:assert/strict';
import { test } from 'vitest';
import type { CombinedFamilyInfo, Family, Person } from '../GeneratedClient';
import type { ApprovalExpirationWorkItem } from './approvalExpirationWorkQueue';
import type { ArrangementWorkQueueItem } from './arrangementWorkQueue';
import {
  approvalSubjectName,
  calendarDateValue,
  daysOverdue,
  daysUntil,
  dueSoonGridRow,
  dueSoonGridRows,
  expiringGridRows,
  expiryLabel,
  noteGridRow,
  noteGridRows,
  notePreview,
  overdueLabel,
  overdueSeverity,
  pastDueGridRow,
  pastDueGridRows,
  waitingLabel,
  type ApprovalRowLookups,
  type DashboardRowLookups,
  type ExpiringGridRow,
  type NoteRowContext,
} from './dashboardGridRows.ts';
import { noteSnoozeToken } from './dashboardSnoozes.ts';
import type { ExpiringRequirementWorkItem } from './expiringRequirementWorkQueue';
import type { ReviewNote } from './useDashboardNoteReview';

function family(
  id: string,
  contact?: { firstName?: string; lastName?: string },
  arrangements: object[] = [],
  closed = false
) {
  const v1Case = { id: `${id}-case`, arrangements };
  return {
    family: {
      id,
      primaryFamilyContactPersonId: contact && `${id}-contact`,
      adults: contact ? [{ item1: { id: `${id}-contact`, ...contact } }] : [],
    },
    partneringFamilyInfo: closed
      ? { closedV1Cases: [v1Case] }
      : { openV1Case: v1Case },
  } as unknown as CombinedFamilyInfo;
}

function lookups(
  families: CombinedFamilyInfo[],
  people: Record<string, Partial<Person>> = {}
): DashboardRowLookups {
  return {
    family: (familyId) =>
      families.find((candidate) => candidate.family?.id === familyId),
    person: (personId) => ({
      person: personId ? (people[personId] as Person | undefined) : undefined,
    }),
  };
}

function requirement(
  overrides: Partial<ArrangementWorkQueueItem> = {}
): ArrangementWorkQueueItem {
  return {
    id: 'requirement-1',
    requirementName: 'Safety visit',
    target: {
      familyId: 'client',
      v1CaseId: 'client-case',
      arrangementId: 'arrangement-1',
    },
    occurrenceDate: '2026-11-01',
    status: 'past-due',
    snoozeToken: 'token-1',
    ...overrides,
  };
}

const today = '2026-12-04';
const client = family('client', { firstName: 'Ada', lastName: 'Lovelace' }, [
  { id: 'arrangement-1', arrangementType: 'Hosting' },
]);

test('projects a past-due group into a plain row with names, arrangement, assignee, and days overdue', () => {
  const item = requirement({
    assignment: {
      arrangementFunction: 'Family Coach',
      arrangementFunctionVariant: 'Lead',
      volunteerFamilyId: 'volunteer',
      personId: 'volunteer-person',
    },
  });
  const row = pastDueGridRow(
    { item, count: 2 },
    today,
    lookups([client], {
      'volunteer-person': { firstName: 'Grace', lastName: 'Hopper' },
    })
  );

  assert.deepEqual(row, {
    id: JSON.stringify(['requirement-1', 'token-1']),
    requirementName: 'Safety visit',
    count: 2,
    familyId: 'client',
    familyName: 'Ada Lovelace Family',
    arrangementType: 'Hosting',
    assignee: 'Family Coach · Lead · Grace Hopper',
    occurrenceDate: '2026-11-01',
    daysOverdue: 33,
    snoozeToken: 'token-1',
    wakeAt: undefined,
    item,
  });
  assert.equal(row.item, item);
});

test('falls back to neutral names and the volunteer family when details are not disclosed', () => {
  const closedClient = family(
    'client',
    { firstName: ' ', lastName: '' },
    [{ id: 'arrangement-1' }],
    true
  );
  const volunteerFamily = family('volunteer', {
    firstName: 'Grace',
    lastName: 'Hopper',
  });
  const [assigned, unassigned, missing] = pastDueGridRows(
    [
      {
        item: requirement({
          assignment: {
            arrangementFunction: 'Family Coach',
            volunteerFamilyId: 'volunteer',
            personId: 'nameless',
          },
        }),
        count: 1,
      },
      { item: requirement({ id: 'requirement-2' }), count: 1 },
      {
        item: requirement({
          id: 'requirement-3',
          target: {
            familyId: 'unknown',
            v1CaseId: 'unknown-case',
            arrangementId: 'unknown-arrangement',
          },
          assignment: {
            arrangementFunction: 'Family Coach',
            volunteerFamilyId: 'unknown-volunteer',
          },
        }),
        count: 1,
      },
    ],
    today,
    lookups([closedClient, volunteerFamily], { nameless: { firstName: '' } })
  );

  assert.equal(assigned.familyName, 'Family');
  assert.equal(assigned.arrangementType, 'Arrangement');
  assert.equal(assigned.assignee, 'Family Coach · Grace Hopper Family');
  assert.equal(unassigned.assignee, undefined);
  assert.equal(missing.familyName, 'Family');
  assert.equal(missing.arrangementType, 'Arrangement');
  assert.equal(missing.assignee, 'Family Coach');
});

test('adds the wake time to snoozed rows', () => {
  const rows = pastDueGridRows(
    [
      { item: requirement(), count: 1 },
      {
        item: requirement({ id: 'unsnoozable', snoozeToken: undefined }),
        count: 1,
      },
    ],
    today,
    lookups([client]),
    new Map([['token-1', 1_800_000_000_000]])
  );

  assert.deepEqual(rows.map((row) => [row.id, row.wakeAt]), [
    [JSON.stringify(['requirement-1', 'token-1']), 1_800_000_000_000],
    ['unsnoozable', undefined],
  ]);
});

test('counts days overdue by calendar date and never below zero', () => {
  assert.equal(daysOverdue('2026-12-04', today), 0);
  assert.equal(daysOverdue('2026-12-03', today), 1);
  assert.equal(daysOverdue('2026-02-28', '2026-03-01'), 1);
  assert.equal(daysOverdue('2026-03-07', '2026-03-09'), 2);
  assert.equal(daysOverdue('2026-12-10', today), 0);
});

test('grades overdue days and labels them in days', () => {
  const severities = [0, 7, 8, 29, 30, 365].map(overdueSeverity);
  assert.deepEqual(severities, [
    'normal',
    'normal',
    'warning',
    'warning',
    'critical',
    'critical',
  ]);
  assert.equal(overdueLabel(0), '0 days');
  assert.equal(overdueLabel(1), '1 day');
  assert.equal(overdueLabel(33), '33 days');
});

test('turns a calendar date into local midnight for grid date filters', () => {
  const value = calendarDateValue('2026-11-01');
  assert.deepEqual(
    [value.getFullYear(), value.getMonth(), value.getDate(), value.getHours()],
    [2026, 10, 1, 0]
  );
});

test('projects an upcoming group into a row with days until due and the deadline label', () => {
  const item = requirement({
    status: 'upcoming',
    occurrenceDate: '2026-12-07',
  });
  const row = dueSoonGridRow({ item, count: 3 }, today, lookups([client]));

  assert.deepEqual(row, {
    id: JSON.stringify(['requirement-1', 'token-1']),
    requirementName: 'Safety visit',
    count: 3,
    familyId: 'client',
    familyName: 'Ada Lovelace Family',
    arrangementType: 'Hosting',
    assignee: undefined,
    occurrenceDate: '2026-12-07',
    daysUntilDue: 3,
    dueLabel: 'Due in 3 days',
    dueSoon: true,
    snoozeToken: 'token-1',
    wakeAt: undefined,
    item,
  });
});

test('marks requirements due from today through three days as due soon', () => {
  const dates = [
    '2026-12-04',
    '2026-12-05',
    '2026-12-07',
    '2026-12-08',
    '2027-01-03',
  ];
  const rows = dueSoonGridRows(
    dates.map((occurrenceDate) => ({
      item: requirement({ status: 'upcoming', occurrenceDate }),
      count: 1,
    })),
    today,
    lookups([client])
  );
  const deadlines = rows.map((row) => [
    row.daysUntilDue,
    row.dueLabel,
    row.dueSoon,
  ]);

  assert.deepEqual(deadlines, [
    [0, 'Due today', true],
    [1, 'Due in 1 day', true],
    [3, 'Due in 3 days', true],
    [4, 'Due in 4 days', false],
    [30, 'Due in 30 days', false],
  ]);
});

const approvalScope = { organizationId: 'org', locationId: 'location' };
const host = family('host', { firstName: 'Grace', lastName: 'Hopper' });

function familyMember(familyId: string, firstName: string, lastName = '') {
  return {
    person: { firstName, lastName } as unknown as Person,
    family: { id: familyId } as unknown as Family,
  };
}

function approvalLookups(
  members: Record<string, { person?: Person; family?: Family }> = {},
  communities: Record<string, string> = {}
): ApprovalRowLookups {
  return {
    ...lookups([client, host]),
    person: (personId) => (personId && members[personId]) || {},
    community: (communityId) =>
      communityId && communityId in communities
        ? { community: { name: communities[communityId] } }
        : undefined,
  };
}

function expiringRequirement(
  overrides: Partial<ExpiringRequirementWorkItem> = {}
): ExpiringRequirementWorkItem {
  return {
    key: 'check',
    snoozeToken: 'check-token',
    scope: approvalScope,
    target: { kind: 'family', familyId: 'host' },
    actionName: 'Background check',
    expirationDate: '2026-12-10',
    affectedRoles: [{ scope: 'family', roleName: 'Host Family' }],
    ...overrides,
  };
}

function approval(overrides: Partial<ApprovalExpirationWorkItem> = {}) {
  return {
    id: 'approval-1',
    scope: approvalScope,
    target: { kind: 'family', familyId: 'host' },
    roleName: 'Host Family',
    expirationDate: '2026-12-10',
    status: 'expiring',
    previousStatus: 2,
    snoozeToken: 'approval-token',
    ...overrides,
  } as unknown as ApprovalExpirationWorkItem;
}

test('flattens approval work into rows with subject, status, and days until expiry', () => {
  const expiring = expiringRequirement();
  const rows = expiringGridRows(
    {
      expiringRequirements: [expiring],
      expiredRequirements: [
        expiringRequirement({
          key: 'training',
          snoozeToken: 'training-token',
          actionName: 'Training',
          expirationDate: '2026-12-01',
          affectedRoles: [],
        }),
      ],
      expiring: [{ ...approval(), relatedRequirements: [expiring] }],
      expired: [
        approval({
          id: 'approval-2',
          snoozeToken: undefined,
          status: 'expired',
          expirationDate: '2026-12-04',
        }),
      ],
    },
    today,
    approvalLookups(),
    new Map([['check-token', 1_800_000_000_000]])
  );
  const ids = rows.map((row) => row.id);
  const summary = rows.map((row) => [
    row.kind,
    row.status,
    row.daysUntilExpiry,
  ]);

  assert.deepEqual(rows[0], {
    id: 'check-token',
    kind: 'requirement',
    status: 'expiring',
    name: 'Background check',
    subject: 'Grace Hopper Family',
    affectedRoles: ['Family: Host Family'],
    relatedRequirementCount: 0,
    expirationDate: '2026-12-10',
    daysUntilExpiry: 6,
    target: { kind: 'family', familyId: 'host' },
    snoozeToken: 'check-token',
    wakeAt: 1_800_000_000_000,
  });
  assert.deepEqual(ids, [
    'check-token',
    'training-token',
    'approval-token',
    'approval-2',
  ]);
  assert.deepEqual(summary, [
    ['requirement', 'expiring', 6],
    ['requirement', 'expired', -3],
    ['approval', 'expiring', 6],
    ['approval', 'expired', 0],
  ]);
  assert.equal(rows[2].name, 'Host Family');
  assert.equal(rows[2].relatedRequirementCount, 1);
  assert.deepEqual(rows[2].affectedRoles, []);
  assert.equal(rows[3].snoozeToken, undefined);
  assert.equal(rows[3].wakeAt, undefined);
});

test('names the approval subject and falls back when it is not disclosed', () => {
  const people = approvalLookups(
    {
      member: familyMember('client', 'Ada', 'Lovelace'),
      moved: familyMember('host', 'Grace', 'Hopper'),
      nameless: familyMember('client', ' '),
    },
    { community: 'Community Partners', unnamed: ' ' }
  );
  const individual = (familyMemberId: string) => ({
    kind: 'individual' as const,
    familyId: 'client',
    familyMemberId,
  });
  const cases: [ExpiringGridRow['target'], string][] = [
    [{ kind: 'family', familyId: 'client' }, 'Ada Lovelace Family'],
    [{ kind: 'family', familyId: 'unknown' }, 'Family'],
    [individual('member'), 'Ada Lovelace'],
    [individual('moved'), 'Family member'],
    [individual('nameless'), 'Family member'],
    [individual('unknown'), 'Family member'],
    [{ kind: 'organization', communityId: 'community' }, 'Community Partners'],
    [{ kind: 'organization', communityId: 'unnamed' }, 'Organization'],
    [{ kind: 'organization', communityId: 'unknown' }, 'Organization'],
  ];

  for (const [target, name] of cases) {
    assert.equal(approvalSubjectName(target, people), name);
  }
});

test('counts days until a date and labels expirations by status', () => {
  assert.equal(daysUntil('2026-12-04', today), 0);
  assert.equal(daysUntil('2026-12-01', today), -3);
  assert.equal(daysUntil('2027-01-03', today), 30);
  assert.equal(daysUntil('2026-03-09', '2026-03-07'), 2);
  assert.equal(expiryLabel(-3, 'expired'), 'Expired 3 days ago');
  assert.equal(expiryLabel(-1, 'expired'), 'Expired 1 day ago');
  assert.equal(expiryLabel(0, 'expired'), 'Expired today');
  assert.equal(expiryLabel(0, 'expiring'), 'Expires today');
  assert.equal(expiryLabel(1, 'expiring'), 'In 1 day');
  assert.equal(expiryLabel(30, 'expiring'), 'In 30 days');
});

const noteCreated = new Date('2026-11-30T18:00:00Z');
const noteEdited = new Date('2026-12-01T18:00:00Z');
const notePeople: Record<string, Partial<Person>> = {
  author: { firstName: 'Grace', lastName: 'Hopper' },
  'staff-user': { firstName: 'Katherine', lastName: 'Johnson' },
};

function familyNote(note: object = {}, overrides: object = {}) {
  return {
    id: 'note-1',
    recordId: 'client',
    familyId: 'client',
    source: 'family',
    name: 'Ada Lovelace Family',
    preview: '',
    canEdit: true,
    canDelete: true,
    note: {
      id: 'note-1',
      authorPersonId: 'author',
      createdTimestampUtc: noteCreated,
      lastEditTimestampUtc: noteEdited,
      contents: '  Called the family.\n\n  Follow up   next week. ',
      ...note,
    },
    ...overrides,
  } as unknown as ReviewNote;
}

function referralNote(note: object = {}, overrides: object = {}) {
  return {
    id: 'note-2',
    recordId: 'referral-1',
    familyId: 'client',
    source: 'referral',
    name: 'Intake · Ada Lovelace Family',
    preview: '',
    canEdit: true,
    canDelete: true,
    note: {
      id: 'note-2',
      referralId: 'referral-1',
      authorId: 'staff-user',
      createdTimestampUtc: noteCreated,
      lastEditTimestampUtc: noteEdited,
      contents: 'Referral draft',
      ...note,
    },
    ...overrides,
  } as unknown as ReviewNote;
}

function noteContext(
  overrides: Partial<NoteRowContext> = {},
  families: CombinedFamilyInfo[] = [client]
): NoteRowContext {
  return {
    today,
    timeZone: 'America/New_York',
    familyV2: true,
    referralsEnabled: true,
    lookups: {
      family: lookups(families).family,
      noteAuthor: (note) =>
        notePeople[note.authorPersonId ?? ''] as Person | undefined,
      user: (userId) => notePeople[userId ?? ''] as Person | undefined,
    },
    ...overrides,
  };
}

test('projects a family note into a row with subject, author, note date, days waiting, and a one-line preview', () => {
  const item = familyNote();
  const row = noteGridRow(item, noteContext());

  assert.deepEqual(row, {
    id: JSON.stringify(['family', 'client', 'note-1']),
    source: 'family',
    subject: 'Ada Lovelace Family',
    authorName: 'Grace Hopper',
    noteDate: '2026-11-30',
    waitingDays: 4,
    preview: 'Called the family. Follow up next week.',
    target: { kind: 'family', familyId: 'client' },
    snoozeToken: noteSnoozeToken(item),
    wakeAt: undefined,
    item,
  });
  assert.equal(row.item, item);
});

test('dates a note by its backdated time, else its creation time, in the location time zone', () => {
  const dates = (note: object, timeZone = 'America/New_York') => {
    const row = noteGridRow(familyNote(note), noteContext({ timeZone }));
    return [row.noteDate, row.waitingDays];
  };

  assert.deepEqual(
    dates({ backdatedTimestampUtc: new Date('2026-11-20T03:00:00Z') }),
    ['2026-11-19', 15]
  );
  assert.deepEqual(
    dates(
      { createdTimestampUtc: new Date('2026-12-04T03:00:00Z') },
      'America/Los_Angeles'
    ),
    ['2026-12-03', 1]
  );
  assert.deepEqual(
    dates({ createdTimestampUtc: new Date('2026-12-05T12:00:00Z') }),
    ['2026-12-05', 0]
  );
  assert.deepEqual(
    dates({
      backdatedTimestampUtc: new Date(Number.NaN),
      createdTimestampUtc: undefined,
    }),
    [undefined, undefined]
  );
});

test('opens referral notes on the referral when referrals are on, and otherwise on the family', () => {
  const item = referralNote();
  const unlinked = referralNote({}, { familyId: undefined, name: 'Intake' });
  const target = (note: ReviewNote, context: Partial<NoteRowContext> = {}) =>
    noteGridRow(note, noteContext(context)).target;
  const referral = { kind: 'referral', referralId: 'referral-1' };
  const clientFamily = { kind: 'family', familyId: 'client' };

  assert.deepEqual(target(item), referral);
  assert.deepEqual(target(item, { familyV2: false }), clientFamily);
  assert.deepEqual(target(unlinked, { familyV2: false }), referral);
  assert.deepEqual(target(item, { referralsEnabled: false }), clientFamily);
  assert.equal(target(unlinked, { referralsEnabled: false }), undefined);
  assert.equal(
    target(familyNote({}, { recordId: 'gone', familyId: 'gone' })),
    undefined
  );
});

test('names referral note authors from users and snoozes referral notes only when referrals are on', () => {
  const item = referralNote();
  const row = noteGridRow(item, noteContext());

  assert.equal(row.source, 'referral');
  assert.equal(row.subject, 'Ada Lovelace Family');
  assert.equal(row.authorName, 'Katherine Johnson');
  assert.equal(row.preview, 'Referral draft');
  assert.equal(row.snoozeToken, noteSnoozeToken(item));
  assert.equal(
    noteGridRow(item, noteContext({ referralsEnabled: false })).snoozeToken,
    undefined
  );
});

test('falls back to neutral subjects and no author when details are not disclosed', () => {
  const context = noteContext({}, [family('hidden', { firstName: ' ' })]);
  const familyRow = noteGridRow(
    familyNote(
      { authorPersonId: 'unknown' },
      { recordId: 'hidden', familyId: 'hidden' }
    ),
    context
  );
  const referralRow = noteGridRow(
    referralNote(
      { authorId: 'unknown' },
      { familyId: 'hidden', name: 'Intake' }
    ),
    context
  );

  assert.equal(familyRow.subject, 'Family');
  assert.equal(familyRow.authorName, undefined);
  assert.equal(referralRow.subject, 'Intake');
  assert.equal(referralRow.authorName, undefined);
});

test('adds the wake time to snoozed note rows', () => {
  const item = familyNote();
  const wakeAt = new Map([[noteSnoozeToken(item) ?? '', 1_800_000_000_000]]);
  const rows = noteGridRows([item, referralNote()], noteContext(), wakeAt);
  const wakeTimes = rows.map((row) => row.wakeAt);

  assert.deepEqual(wakeTimes, [1_800_000_000_000, undefined]);
});

test('flattens note contents into one trimmed line and labels days waiting', () => {
  const labels = [0, 1, 2, 30].map((days) => waitingLabel(days));

  assert.equal(
    notePreview(' First line\n\n\tsecond   line \n'),
    'First line second line'
  );
  assert.equal(notePreview(undefined), '');
  assert.deepEqual(labels, ['Today', '1 day', '2 days', '30 days']);
});
