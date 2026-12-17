import assert from 'node:assert/strict';
import { test } from 'vitest';
import type { ApprovalExpirationWorkItem } from './approvalExpirationWorkQueue';
import type { ArrangementWorkQueueItem } from './arrangementWorkQueue';
import type { RequirementGroup } from './dashboardRequirements';
import {
  noteSnoozeToken,
  partitionSnoozed,
  snoozeStoragePrefix,
  type SnoozeScope,
} from './dashboardSnoozes.ts';
import {
  dashboardTabCounts,
  earliestWake,
  nextLocationMidnight,
  noteWorkSnoozeToken,
  selectApprovalWork,
  selectNoteWork,
  selectRequirementWork,
  workSnoozeToken,
} from './dashboardWork.ts';
import type { ExpiringRequirementWorkItem } from './expiringRequirementWorkQueue';
import type { ReviewNote } from './useDashboardNoteReview';

function assertNextMidnight(
  now: string,
  timeZone: string | undefined,
  midnight: string
) {
  const expected = Date.parse(midnight);
  const actual = nextLocationMidnight(new Date(now), timeZone);
  assert.ok(
    actual >= expected && actual < expected + 1000,
    `expected ${midnight}, got ${new Date(actual).toISOString()}`
  );
}

test('finds the next midnight in the location time zone on a normal day', () => {
  assertNextMidnight(
    '2026-12-04T15:00:00Z',
    'America/New_York',
    '2026-12-05T05:00:00Z'
  );
  assertNextMidnight(
    '2026-12-05T04:30:00Z',
    'America/New_York',
    '2026-12-05T05:00:00Z'
  );
  assertNextMidnight(
    '2026-12-04T15:00:00Z',
    'America/Los_Angeles',
    '2026-12-05T08:00:00Z'
  );
});

test('finds the next location midnight on the spring-forward and fall-back days', () => {
  assertNextMidnight(
    '2026-03-08T05:00:00Z',
    'America/New_York',
    '2026-03-09T04:00:00Z'
  );
  assertNextMidnight(
    '2026-11-01T04:00:00Z',
    'America/New_York',
    '2026-11-02T05:00:00Z'
  );
});

test('uses the default time zone when the location time zone is missing or invalid', () => {
  assertNextMidnight('2026-12-04T15:00:00Z', undefined, '2026-12-05T05:00:00Z');
  assertNextMidnight(
    '2026-12-04T15:00:00Z',
    'Not/A_Zone',
    '2026-12-05T05:00:00Z'
  );
});

const now = Date.parse('2026-12-04T15:00:00Z');
const today = '2026-12-04';
const inAnHour = now + 3_600_000;
const tomorrow = now + 86_400_000;
const nextWeek = now + 7 * 86_400_000;

test('picks the earliest pending wake time', () => {
  assert.equal(earliestWake([]), undefined);
  assert.equal(earliestWake([undefined]), undefined);
  assert.equal(earliestWake([inAnHour]), inAnHour);
  assert.equal(
    earliestWake([nextWeek, undefined, inAnHour, tomorrow]),
    inAnHour
  );
});

const scope: SnoozeScope = {
  userId: 'user-1',
  organizationId: 'org',
  locationId: 'location',
};

function snoozeStorage(wakeTimes: Record<string, number>) {
  const entries = new Map(
    Object.entries(wakeTimes).map(([token, wakeAt]) => [
      snoozeStoragePrefix(scope) + token,
      JSON.stringify(wakeAt),
    ])
  );
  return { getItem: (key: string) => entries.get(key) ?? null };
}

function ids(items: readonly { id: string }[]) {
  return items.map(({ id }) => id);
}

function requirement(
  id: string,
  overrides: Partial<ArrangementWorkQueueItem> = {}
): ArrangementWorkQueueItem {
  return {
    id,
    requirementName: 'Safety visit',
    target: {
      familyId: 'client',
      v1CaseId: 'client-case',
      arrangementId: 'arrangement-1',
    },
    occurrenceDate: '2026-11-01',
    status: 'past-due',
    snoozeToken: id,
    ...overrides,
  };
}

function groupSummary(groups: readonly RequirementGroup[]) {
  return groups.map(({ item, count }) => [item.id, count]);
}

const requirementPartition = partitionSnoozed(
  [
    requirement('past-active'),
    requirement('past-active'),
    requirement('past-woke'),
    requirement('past-unsnoozable', { snoozeToken: undefined }),
    requirement('past-snoozed'),
    requirement('upcoming-active', {
      status: 'upcoming',
      occurrenceDate: '2026-12-10',
    }),
    requirement('upcoming-snoozed', {
      status: 'upcoming',
      occurrenceDate: '2026-12-12',
    }),
  ],
  workSnoozeToken,
  scope,
  now,
  snoozeStorage({
    'past-woke': now - 60_000,
    'past-snoozed': inAnHour,
    'upcoming-snoozed': tomorrow,
  })
);
const requirementWork = selectRequirementWork(requirementPartition, today, {
  upcomingDays: 30,
  pastDueDays: 'all',
});

test('splits requirement work into active and snoozed groups with their wake times', () => {
  assert.equal(requirementPartition.nextWake, inAnHour);
  assert.deepEqual(groupSummary(requirementWork.pastDue), [
    ['past-active', 2],
    ['past-woke', 1],
    ['past-unsnoozable', 1],
  ]);
  assert.deepEqual(groupSummary(requirementWork.upcoming), [
    ['upcoming-active', 1],
  ]);
  assert.deepEqual(groupSummary(requirementWork.snoozed.pastDue), [
    ['past-snoozed', 1],
  ]);
  assert.deepEqual(groupSummary(requirementWork.snoozed.upcoming), [
    ['upcoming-snoozed', 1],
  ]);
  assert.deepEqual(
    [...requirementWork.wakeAt],
    [
      ['past-snoozed', inAnHour],
      ['upcoming-snoozed', tomorrow],
    ]
  );
  assert.deepEqual(requirementWork.counts, { upcoming: 1, pastDue: 4 });
  assert.equal(requirementWork.hasUpcomingWork, true);
  assert.equal(requirementWork.olderPastDueCount, 0);
});

const approvalScope = { organizationId: 'org', locationId: 'location' };

function approval(
  id: string,
  overrides: Partial<ApprovalExpirationWorkItem> = {}
) {
  return {
    id,
    scope: approvalScope,
    target: { kind: 'family', familyId: 'host' },
    roleName: 'Host Family',
    expirationDate: '2026-12-10',
    status: 'expiring',
    previousStatus: 2,
    snoozeToken: id,
    ...overrides,
  } as unknown as ApprovalExpirationWorkItem;
}

function expiringRequirement(
  key: string,
  overrides: Partial<ExpiringRequirementWorkItem> = {}
): ExpiringRequirementWorkItem {
  return {
    key,
    snoozeToken: key,
    scope: approvalScope,
    target: { kind: 'family', familyId: 'host' },
    actionName: 'Background check',
    expirationDate: '2026-12-10',
    affectedRoles: [{ scope: 'family', roleName: 'Host Family' }],
    ...overrides,
  };
}

function keys(items: readonly { key: string }[]) {
  return items.map(({ key }) => key);
}

const approvalStorage = snoozeStorage({
  'approval-snoozed': tomorrow,
  training: nextWeek,
});
const approvalWork = selectApprovalWork(
  partitionSnoozed(
    [
      approval('approval-active'),
      approval('approval-snoozed', {
        status: 'expired',
        expirationDate: '2026-12-01',
      }),
    ],
    workSnoozeToken,
    scope,
    now,
    approvalStorage
  ),
  partitionSnoozed(
    [
      expiringRequirement('check'),
      expiringRequirement('training', {
        actionName: 'Training',
        expirationDate: '2026-12-01',
      }),
    ],
    workSnoozeToken,
    scope,
    now,
    approvalStorage
  ),
  new Date(now),
  30
);

test('splits approval work into active and snoozed items with their wake times', () => {
  const { work, snoozedWork } = approvalWork;

  assert.deepEqual(ids(work.expiring), ['approval-active']);
  assert.deepEqual(work.expired, []);
  assert.deepEqual(keys(work.expiringRequirements), ['check']);
  assert.deepEqual(work.expiredRequirements, []);
  assert.deepEqual(snoozedWork.expiring, []);
  assert.deepEqual(ids(snoozedWork.expired), ['approval-snoozed']);
  assert.deepEqual(snoozedWork.expiringRequirements, []);
  assert.deepEqual(keys(snoozedWork.expiredRequirements), ['training']);
  assert.deepEqual(
    [...approvalWork.wakeAt],
    [
      ['approval-snoozed', tomorrow],
      ['training', nextWeek],
    ]
  );
});

const noteTime = new Date('2026-11-30T18:00:00Z');

function reviewNote(id: string, source: ReviewNote['source']) {
  return {
    id,
    recordId: source === 'family' ? 'client' : 'referral-1',
    familyId: 'client',
    source,
    name: 'Ada Lovelace Family',
    preview: '',
    canEdit: true,
    canDelete: true,
    note: {
      id,
      createdTimestampUtc: noteTime,
      lastEditTimestampUtc: noteTime,
    },
  } as unknown as ReviewNote;
}

const familySnoozed = reviewNote('note-3', 'family');
const referralSnoozed = reviewNote('note-4', 'referral');
const reviewNotes = [
  reviewNote('note-1', 'family'),
  reviewNote('note-2', 'referral'),
  familySnoozed,
  referralSnoozed,
];
const noteStorage = snoozeStorage({
  [noteSnoozeToken(familySnoozed) ?? '']: inAnHour,
  [noteSnoozeToken(referralSnoozed) ?? '']: tomorrow,
});
const notePartition = partitionSnoozed(
  reviewNotes,
  noteWorkSnoozeToken(true),
  scope,
  now,
  noteStorage
);

function snoozedNotes(items: readonly { item: ReviewNote; wakeAt: number }[]) {
  return items.map(({ item, wakeAt }) => [item.id, wakeAt]);
}

test('splits notes into active and snoozed, filters by source, and snoozes referral notes only when referrals are on', () => {
  const familyWork = selectNoteWork(notePartition, 'family');
  const allWork = selectNoteWork(notePartition, 'all');
  const referralsOff = partitionSnoozed(
    reviewNotes,
    noteWorkSnoozeToken(false),
    scope,
    now,
    noteStorage
  );
  const noNotes = selectNoteWork(
    { active: [], snoozed: [], nextWake: undefined },
    'all'
  );

  assert.deepEqual(ids(familyWork.active), ['note-1', 'note-2']);
  assert.deepEqual(ids(familyWork.visible), ['note-1']);
  assert.deepEqual(snoozedNotes(familyWork.snoozed), [['note-3', inAnHour]]);
  assert.equal(familyWork.hasNotes, true);
  assert.deepEqual(ids(allWork.visible), ['note-1', 'note-2']);
  assert.deepEqual(snoozedNotes(allWork.snoozed), [
    ['note-3', inAnHour],
    ['note-4', tomorrow],
  ]);
  assert.deepEqual(ids(referralsOff.active), ['note-1', 'note-2', 'note-4']);
  assert.deepEqual(snoozedNotes(referralsOff.snoozed), [['note-3', inAnHour]]);
  assert.equal(noNotes.hasNotes, false);
});

test('counts each tab from active work and counts notes from every source whatever the source filter', () => {
  const counts = (source: 'all' | ReviewNote['source']) =>
    dashboardTabCounts(
      requirementWork,
      approvalWork,
      selectNoteWork(notePartition, source)
    );

  assert.deepEqual(counts('all'), {
    pastDue: 4,
    notes: 2,
    dueSoon: 1,
    expiring: 2,
  });
  assert.equal(counts('family').notes, 2);
  assert.equal(counts('referral').notes, 2);
});
