import type { LocationScope } from '../Model/LocationScope';
import type { ApprovalExpirationWorkItem } from './approvalExpirationWorkQueue';
import type { ArrangementWorkQueueItem } from './arrangementWorkQueue';
import { selectDashboardApprovalWork } from './dashboardApprovalWork';
import { filterDashboardNoteReview } from './dashboardNoteReview';
import type {
  DashboardPreferences,
  DashboardTab,
} from './dashboardPreferences';
import {
  locationCalendarDate,
  selectDashboardRequirements,
  type RequirementGroup,
} from './dashboardRequirements';
import { noteSnoozeToken, type SnoozeScope } from './dashboardSnoozes';
import type { ExpiringRequirementWorkItem } from './expiringRequirementWorkQueue';
import type { ReviewNote } from './useDashboardNoteReview';

type SnoozedWork<T> = { item: T; token: string; wakeAt: number };

type SnoozePartition<T> = {
  active: T[];
  snoozed: SnoozedWork<T>[];
  nextWake: number | undefined;
};

export type DashboardApprovalWork = ReturnType<
  typeof selectDashboardApprovalWork
>;

export function dashboardSnoozeScope(
  userId: string | undefined,
  scope: LocationScope | null
): SnoozeScope | null {
  if (!userId || !scope) return null;
  return { ...scope, userId };
}

export function workSnoozeToken({ snoozeToken }: { snoozeToken?: string }) {
  return snoozeToken;
}

export function noteWorkSnoozeToken(referralsEnabled: boolean) {
  return (item: ReviewNote) =>
    item.source === 'family' || referralsEnabled
      ? noteSnoozeToken(item)
      : null;
}

export function snoozeWakeTimes(
  snoozed: readonly { token: string; wakeAt: number }[]
) {
  return new Map(snoozed.map(({ token, wakeAt }) => [token, wakeAt]));
}

const midnightSearchWindowMs = 26 * 60 * 60 * 1000;

function firstInstantOfNextDay(
  today: string,
  timeZone: string | undefined,
  before: number,
  after: number
): number {
  if (after - before <= 1000) return after;
  const middle = Math.floor((before + after) / 2);
  return locationCalendarDate(new Date(middle), timeZone) === today
    ? firstInstantOfNextDay(today, timeZone, middle, after)
    : firstInstantOfNextDay(today, timeZone, before, middle);
}

export function nextLocationMidnight(now: Date, timeZone?: string) {
  const start = now.getTime();
  return firstInstantOfNextDay(
    locationCalendarDate(now, timeZone),
    timeZone,
    start,
    start + midnightSearchWindowMs
  );
}

export function earliestWake(wakes: readonly (number | undefined)[]) {
  const pending = wakes.filter((wake) => wake !== undefined);
  return pending.length ? Math.min(...pending) : undefined;
}

function requirementGroupCount(groups: readonly RequirementGroup[]) {
  return groups.reduce((sum, group) => sum + group.count, 0);
}

export function selectRequirementWork(
  partition: SnoozePartition<ArrangementWorkQueueItem>,
  today: string,
  windows: Pick<DashboardPreferences, 'upcomingDays' | 'pastDueDays'>
) {
  const snoozedItems = partition.snoozed.map(({ item }) => item);
  const active = selectDashboardRequirements(partition.active, today, windows);
  const snoozed = selectDashboardRequirements(snoozedItems, today, windows);
  return {
    upcoming: active.upcoming,
    pastDue: active.pastDue,
    olderPastDueCount: active.olderPastDueCount,
    snoozed: { upcoming: snoozed.upcoming, pastDue: snoozed.pastDue },
    wakeAt: snoozeWakeTimes(partition.snoozed),
    hasUpcomingWork: [...partition.active, ...snoozedItems].some(
      ({ status }) => status === 'upcoming'
    ),
    counts: {
      upcoming: requirementGroupCount(active.upcoming),
      pastDue: requirementGroupCount(active.pastDue),
    },
  };
}

type DashboardRequirementWork = ReturnType<typeof selectRequirementWork>;

export function selectApprovalWork(
  approvals: SnoozePartition<ApprovalExpirationWorkItem>,
  requirements: SnoozePartition<ExpiringRequirementWorkItem>,
  evaluationTime: Date,
  days: DashboardPreferences['expirationDays']
) {
  return {
    work: selectDashboardApprovalWork(
      approvals.active,
      requirements.active,
      evaluationTime,
      days
    ),
    snoozedWork: selectDashboardApprovalWork(
      approvals.snoozed.map(({ item }) => item),
      requirements.snoozed.map(({ item }) => item),
      evaluationTime,
      days
    ),
    wakeAt: snoozeWakeTimes([...approvals.snoozed, ...requirements.snoozed]),
  };
}

type DashboardApprovalWorkSelection = ReturnType<typeof selectApprovalWork>;

function approvalWorkCount({
  expiringRequirements,
  expiredRequirements,
  expiring,
  expired,
}: DashboardApprovalWork) {
  return (
    expiringRequirements.length +
    expiredRequirements.length +
    expiring.length +
    expired.length
  );
}

export function selectNoteWork(
  partition: SnoozePartition<ReviewNote>,
  source: DashboardPreferences['noteReviewSource']
) {
  return {
    active: partition.active,
    visible: filterDashboardNoteReview(partition.active, source),
    snoozed: partition.snoozed.filter(
      ({ item }) => source === 'all' || item.source === source
    ),
    hasNotes: partition.active.length + partition.snoozed.length > 0,
  };
}

export type DashboardNoteWork = ReturnType<typeof selectNoteWork>;

export type DashboardTabCounts = Record<DashboardTab, number>;

export function dashboardTabCounts(
  requirements: Pick<DashboardRequirementWork, 'counts'>,
  approvals: Pick<DashboardApprovalWorkSelection, 'work'>,
  notes: Pick<DashboardNoteWork, 'active'>
): DashboardTabCounts {
  return {
    pastDue: requirements.counts.pastDue,
    notes: notes.active.length,
    dueSoon: requirements.counts.upcoming,
    expiring: approvalWorkCount(approvals.work),
  };
}
