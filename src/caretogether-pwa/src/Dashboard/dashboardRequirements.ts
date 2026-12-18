import type { ArrangementWorkQueueItem } from './arrangementWorkQueue';
import {
  defaultDashboardPreferences,
  type DashboardPreferences,
} from './dashboardPreferences.ts';

// Without a location, or when this browser does not know the location's time zone,
// the browser's own time zone is used.
export function locationCalendarDate(now: Date, timeZone?: string) {
  const format = (zone?: string) =>
    new Intl.DateTimeFormat('sv-SE', {
      timeZone: zone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(now);

  try {
    return format(timeZone);
  } catch (error) {
    if (!(error instanceof RangeError)) throw error;
    return format(undefined);
  }
}

export type RequirementGroup = {
  item: ArrangementWorkQueueItem;
  count: number;
};

export function requirementGroupKey({
  id,
  snoozeToken,
}: ArrangementWorkQueueItem) {
  return snoozeToken ? JSON.stringify([id, snoozeToken]) : id;
}

function addRequirement(
  groups: Map<string, RequirementGroup>,
  item: ArrangementWorkQueueItem
) {
  const key = requirementGroupKey(item);
  const existing = groups.get(key);
  if (existing) {
    existing.count += 1;
    return;
  }
  groups.set(key, { item, count: 1 });
}

function offsetCalendarDate(today: string, days: number) {
  const date = new Date(today);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

export function selectDashboardRequirements(
  items: readonly ArrangementWorkQueueItem[],
  today: string,
  preferences: Pick<
    DashboardPreferences,
    'upcomingDays' | 'pastDueDays'
  > = defaultDashboardPreferences
) {
  const cutoff = offsetCalendarDate(today, preferences.upcomingDays);
  const oldest =
    preferences.pastDueDays === 'all'
      ? null
      : offsetCalendarDate(today, -preferences.pastDueDays);
  const upcoming = new Map<string, RequirementGroup>();
  const pastDue = new Map<string, RequirementGroup>();
  let olderPastDueCount = 0;

  for (const item of items) {
    if (item.status === 'past-due') {
      if (
        oldest === null ||
        (item.occurrenceDate >= oldest && item.occurrenceDate <= today)
      ) {
        addRequirement(pastDue, item);
      } else if (item.occurrenceDate < oldest) {
        olderPastDueCount += 1;
      }
    } else if (item.occurrenceDate <= cutoff) {
      addRequirement(upcoming, item);
    }
  }

  return {
    upcoming: [...upcoming.values()],
    pastDue: [...pastDue.values()],
    olderPastDueCount,
  };
}

export type RequirementDeadlineUrgency = 'overdue' | 'soon' | 'normal';

const soonWindowDays = 3;

function pluralDays(days: number) {
  return `${days} ${days === 1 ? 'day' : 'days'}`;
}

export function requirementDeadline(
  {
    status,
    occurrenceDate,
  }: Pick<ArrangementWorkQueueItem, 'status' | 'occurrenceDate'>,
  today: string
): { label: string; urgency: RequirementDeadlineUrgency } {
  const days = (Date.parse(occurrenceDate) - Date.parse(today)) / 86_400_000;

  if (status === 'past-due') {
    return {
      label: days < 0 ? `${pluralDays(-days)} overdue` : 'Past due since',
      urgency: 'overdue',
    };
  }
  const urgency = days >= 0 && days <= soonWindowDays ? 'soon' : 'normal';
  if (days > 0) return { label: `Due in ${pluralDays(days)}`, urgency };
  return { label: days === 0 ? 'Due today' : 'Due', urgency };
}
