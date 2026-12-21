import { personNameString } from '../Families/PersonName';
import type {
  CombinedFamilyInfo,
  Family,
  Note,
  Person,
} from '../GeneratedClient';
import type { ApprovalExpirationWorkItem } from './approvalExpirationWorkQueue';
import type { ArrangementWorkQueueItem } from './arrangementWorkQueue';
import { affectedApprovalRoleLabel } from './dashboardApprovalWork';
import { disclosedFamilyName } from './dashboardFamilyName';
import type { NoteReviewSource } from './dashboardNoteReview';
import {
  locationCalendarDate,
  requirementDeadline,
  requirementGroupKey,
  type RequirementGroup,
} from './dashboardRequirements';
import {
  noteWorkSnoozeToken,
  type DashboardApprovalWork,
} from './dashboardWork';
import type { ExpiringRequirementWorkItem } from './expiringRequirementWorkQueue';
import type { ReviewNote } from './useDashboardNoteReview';

export type DashboardRowLookups = {
  family: (familyId?: string) => CombinedFamilyInfo | undefined;
  person: (personId?: string) => { person?: Person; family?: Family };
};

export type ApprovalRowLookups = DashboardRowLookups & {
  community: (
    communityId?: string
  ) => { community?: { name?: string } } | undefined;
};

export type RequirementGridRow = {
  id: string;
  requirementName: string;
  count: number;
  familyId: string;
  familyName: string;
  arrangementType: string;
  assignee: string | undefined;
  occurrenceDate: string;
  snoozeToken: string | undefined;
  wakeAt: number | undefined;
  item: ArrangementWorkQueueItem;
};

export type PastDueGridRow = RequirementGridRow & { daysOverdue: number };

export type DueSoonGridRow = RequirementGridRow & {
  daysUntilDue: number;
  dueLabel: string;
  dueSoon: boolean;
};

type ApprovalTarget = ApprovalExpirationWorkItem['target'];

export type ExpiryStatus = ApprovalExpirationWorkItem['status'];

export type ExpiringGridRow = {
  id: string;
  kind: 'approval' | 'requirement';
  status: ExpiryStatus;
  name: string;
  subject: string;
  affectedRoles: string[];
  relatedRequirementCount: number;
  expirationDate: string;
  daysUntilExpiry: number;
  target: ApprovalTarget;
  snoozeToken: string | undefined;
  wakeAt: number | undefined;
};

type NoteRowLookups =Pick<DashboardRowLookups, 'family'> & {
  noteAuthor: (note: Note) => Person | undefined;
  user: (userId?: string) => Person | undefined;
};

export type NoteRowContext = {
  today: string;
  timeZone: string | undefined;
  familyV2: boolean;
  referralsEnabled: boolean;
  lookups: NoteRowLookups;
};

export type NoteTarget =
  | { kind: 'family'; familyId: string }
  | { kind: 'referral'; referralId: string };

export type NoteGridRow = {
  id: string;
  source: NoteReviewSource;
  subject: string;
  authorName: string | undefined;
  noteDate: string | undefined;
  waitingDays: number | undefined;
  preview: string;
  target: NoteTarget | undefined;
  snoozeToken: string | undefined;
  wakeAt: number | undefined;
  item: ReviewNote;
};

export type OverdueSeverity = 'critical' | 'warning' | 'normal';

const dayMs = 86_400_000;

function dayCount(days: number) {
  return `${days} ${days === 1 ? 'day' : 'days'}`;
}

export function daysUntil(date: string, today: string) {
  return Math.round((Date.parse(date) - Date.parse(today)) / dayMs);
}

export function daysOverdue(occurrenceDate: string, today: string) {
  return Math.max(
    0,
    Math.round((Date.parse(today) - Date.parse(occurrenceDate)) / dayMs)
  );
}

export function overdueSeverity(days: number): OverdueSeverity {
  if (days >= 30) return 'critical';
  if (days >= 8) return 'warning';
  return 'normal';
}

export function overdueLabel(days: number) {
  return dayCount(days);
}

export function expiryLabel(days: number, status: ExpiryStatus) {
  if (status === 'expired')
    return days < 0 ? `Expired ${dayCount(-days)} ago` : 'Expired today';
  return days > 0 ? `In ${dayCount(days)}` : 'Expires today';
}

export function calendarDateValue(date: string) {
  return new Date(`${date}T00:00:00`);
}

function arrangementTypeOf(
  family: CombinedFamilyInfo | undefined,
  { v1CaseId, arrangementId }: ArrangementWorkQueueItem['target']
) {
  const cases = family?.partneringFamilyInfo;
  const v1Case =
    cases?.openV1Case?.id === v1CaseId
      ? cases.openV1Case
      : cases?.closedV1Cases?.find(({ id }) => id === v1CaseId);
  const arrangement = v1Case?.arrangements?.find(
    ({ id }) => id === arrangementId
  );
  return arrangement?.arrangementType || 'Arrangement';
}

function assigneeOf(
  assignment: ArrangementWorkQueueItem['assignment'],
  lookups: DashboardRowLookups
) {
  if (!assignment) return undefined;

  const volunteer = lookups.person(assignment.personId).person;
  const assignee =
    volunteer && (volunteer.firstName?.trim() || volunteer.lastName?.trim())
      ? personNameString(volunteer)
      : disclosedFamilyName(lookups.family(assignment.volunteerFamilyId));

  return [
    assignment.arrangementFunction,
    assignment.arrangementFunctionVariant,
    assignee,
  ]
    .filter(Boolean)
    .join(' · ');
}

function requirementGridRow(
  { item, count }: RequirementGroup,
  lookups: DashboardRowLookups,
  wakeAt?: ReadonlyMap<string, number>
): RequirementGridRow {
  const family = lookups.family(item.target.familyId);
  return {
    id: requirementGroupKey(item),
    requirementName: item.requirementName,
    count,
    familyId: item.target.familyId,
    familyName: disclosedFamilyName(family) ?? 'Family',
    arrangementType: arrangementTypeOf(family, item.target),
    assignee: assigneeOf(item.assignment, lookups),
    occurrenceDate: item.occurrenceDate,
    snoozeToken: item.snoozeToken,
    wakeAt: item.snoozeToken ? wakeAt?.get(item.snoozeToken) : undefined,
    item,
  };
}

export function pastDueGridRow(
  group: RequirementGroup,
  today: string,
  lookups: DashboardRowLookups,
  wakeAt?: ReadonlyMap<string, number>
): PastDueGridRow {
  return {
    ...requirementGridRow(group, lookups, wakeAt),
    daysOverdue: daysOverdue(group.item.occurrenceDate, today),
  };
}

export function pastDueGridRows(
  groups: readonly RequirementGroup[],
  today: string,
  lookups: DashboardRowLookups,
  wakeAt?: ReadonlyMap<string, number>
) {
  return groups.map((group) => pastDueGridRow(group, today, lookups, wakeAt));
}

export function dueSoonGridRow(
  group: RequirementGroup,
  today: string,
  lookups: DashboardRowLookups,
  wakeAt?: ReadonlyMap<string, number>
): DueSoonGridRow {
  const { label, urgency } = requirementDeadline(group.item, today);
  return {
    ...requirementGridRow(group, lookups, wakeAt),
    daysUntilDue: daysUntil(group.item.occurrenceDate, today),
    dueLabel: label,
    dueSoon: urgency === 'soon',
  };
}

export function dueSoonGridRows(
  groups: readonly RequirementGroup[],
  today: string,
  lookups: DashboardRowLookups,
  wakeAt?: ReadonlyMap<string, number>
) {
  return groups.map((group) => dueSoonGridRow(group, today, lookups, wakeAt));
}

export function approvalSubjectName(
  target: ApprovalTarget,
  lookups: ApprovalRowLookups
) {
  switch (target.kind) {
    case 'family':
      return disclosedFamilyName(lookups.family(target.familyId)) ?? 'Family';
    case 'individual': {
      const { person, family } = lookups.person(target.familyMemberId);
      return family?.id === target.familyId &&
        person &&
        (person.firstName?.trim() || person.lastName?.trim())
        ? personNameString(person)
        : 'Family member';
    }
    case 'organization':
      return (
        lookups.community(target.communityId)?.community?.name?.trim() ||
        'Organization'
      );
  }
}

type ExpiryItem = {
  target: ApprovalTarget;
  expirationDate: string;
  snoozeToken?: string;
};

type ExpiryContext = {
  today: string;
  lookups: ApprovalRowLookups;
  wakeAt?: ReadonlyMap<string, number>;
};

function expiryFields(
  { target, expirationDate, snoozeToken }: ExpiryItem,
  { today, lookups, wakeAt }: ExpiryContext
) {
  return {
    subject: approvalSubjectName(target, lookups),
    expirationDate,
    daysUntilExpiry: daysUntil(expirationDate, today),
    target,
    snoozeToken,
    wakeAt: snoozeToken ? wakeAt?.get(snoozeToken) : undefined,
  };
}

function requirementExpiryRow(
  item: ExpiringRequirementWorkItem,
  status: ExpiryStatus,
  context: ExpiryContext
): ExpiringGridRow {
  return {
    id: item.snoozeToken,
    kind: 'requirement',
    status,
    name: item.actionName,
    affectedRoles: item.affectedRoles.map(affectedApprovalRoleLabel),
    relatedRequirementCount: 0,
    ...expiryFields(item, context),
  };
}

function approvalExpiryRow(
  item: ApprovalExpirationWorkItem & {
    relatedRequirements?: readonly unknown[];
  },
  context: ExpiryContext
): ExpiringGridRow {
  return {
    id: item.snoozeToken ?? item.id,
    kind: 'approval',
    status: item.status,
    name: item.roleName,
    affectedRoles: [],
    relatedRequirementCount: item.relatedRequirements?.length ?? 0,
    ...expiryFields(item, context),
  };
}

export function expiringGridRows(
  work: DashboardApprovalWork,
  today: string,
  lookups: ApprovalRowLookups,
  wakeAt?: ReadonlyMap<string, number>
): ExpiringGridRow[] {
  const context = { today, lookups, wakeAt };
  return [
    ...work.expiringRequirements.map((item) =>
      requirementExpiryRow(item, 'expiring', context)
    ),
    ...work.expiredRequirements.map((item) =>
      requirementExpiryRow(item, 'expired', context)
    ),
    ...[...work.expiring, ...work.expired].map((item) =>
      approvalExpiryRow(item, context)
    ),
  ];
}

export function waitingLabel(days: number) {
  return days > 0 ? dayCount(days) : 'Today';
}

export function notePreview(contents?: string) {
  return contents?.trim().replace(/\s+/g, ' ') ?? '';
}

function validDate(date: Date | undefined) {
  return date && Number.isFinite(date.getTime()) ? date : undefined;
}

function noteAuthorName(item: ReviewNote, lookups: NoteRowLookups) {
  const author =
    item.source === 'family'
      ? lookups.noteAuthor(item.note)
      : lookups.user(item.note.authorId);
  return author && personNameString(author);
}

function noteTarget(
  item: ReviewNote,
  hasFamily: boolean,
  { familyV2, referralsEnabled }: NoteRowContext
): NoteTarget | undefined {
  const family: NoteTarget | undefined =
    item.familyId && hasFamily
      ? { kind: 'family', familyId: item.familyId }
      : undefined;
  if (item.source !== 'referral' || !referralsEnabled) return family;
  if (family && !familyV2) return family;
  return { kind: 'referral', referralId: item.recordId };
}

export function noteGridRow(
  item: ReviewNote,
  context: NoteRowContext,
  wakeAt?: ReadonlyMap<string, number>
): NoteGridRow {
  const { today, timeZone, referralsEnabled, lookups } = context;
  const family = lookups.family(item.familyId);
  const date =
    validDate(item.note.backdatedTimestampUtc) ??
    validDate(item.note.createdTimestampUtc);
  const noteDate = date && locationCalendarDate(date, timeZone);
  const snoozeToken = noteWorkSnoozeToken(referralsEnabled)(item) ?? undefined;
  return {
    id: JSON.stringify([item.source, item.recordId, item.id]),
    source: item.source,
    subject:
      disclosedFamilyName(family) ??
      (item.source === 'family' ? 'Family' : item.name),
    authorName: noteAuthorName(item, lookups),
    noteDate,
    waitingDays:
      noteDate === undefined ? undefined : daysOverdue(noteDate, today),
    preview: notePreview(item.note.contents),
    target: noteTarget(item, family !== undefined, context),
    snoozeToken,
    wakeAt: snoozeToken ? wakeAt?.get(snoozeToken) : undefined,
    item,
  };
}

export function noteGridRows(
  items: readonly ReviewNote[],
  context: NoteRowContext,
  wakeAt?: ReadonlyMap<string, number>
) {
  return items.map((item) => noteGridRow(item, context, wakeAt));
}
