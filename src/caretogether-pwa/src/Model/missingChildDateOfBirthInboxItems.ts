import {
  RoleApprovalStatus,
  type CombinedFamilyInfo,
  type Person,
} from '../GeneratedClient.ts';

export type MissingChildDateOfBirthFamilyType =
  | 'client'
  | 'volunteer'
  | 'client and volunteer';

export interface MissingChildDateOfBirth {
  type: 'MissingChildDateOfBirth';
  family: CombinedFamilyInfo;
  child: Person;
  familyType: MissingChildDateOfBirthFamilyType;
}

const statusesWithoutRole = new Set<RoleApprovalStatus | undefined>([
  undefined,
  RoleApprovalStatus.Inactive,
  RoleApprovalStatus.Denied,
]);

// Volunteer policies apply different requirements to adults and children,
// so a child's date of birth matters once the family holds a family-level
// role (see the "Child over 18" inbox item).
export function familyHasFamilyLevelRole(family: CombinedFamilyInfo) {
  return Object.values(
    family.volunteerFamilyInfo?.familyRoleApprovals ?? {}
  ).some((approval) => !statusesWithoutRole.has(approval?.currentStatus));
}

// Client families may add children without a date of birth, so the inbox
// reminds staff to fill it in later.
function familyTypeNeedingChildDateOfBirth(
  family: CombinedFamilyInfo
): MissingChildDateOfBirthFamilyType | null {
  const isClient = family.partneringFamilyInfo != null;
  const isVolunteer = familyHasFamilyLevelRole(family);

  if (isClient && isVolunteer) return 'client and volunteer';
  if (isClient) return 'client';
  if (isVolunteer) return 'volunteer';
  return null;
}

export function missingChildDateOfBirthInboxItemsForFamilies(
  families: CombinedFamilyInfo[]
): MissingChildDateOfBirth[] {
  return families.flatMap((family) => {
    const familyType = familyTypeNeedingChildDateOfBirth(family);
    if (!familyType) return [];

    return (family.family?.children ?? [])
      .filter((child) => child.active && child.age == null)
      .map((child) => ({
        type: 'MissingChildDateOfBirth' as const,
        family,
        child,
        familyType,
      }));
  });
}
