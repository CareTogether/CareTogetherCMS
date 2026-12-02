import {
  RoleApprovalStatus,
  type CombinedFamilyInfo,
  type Person,
} from '../GeneratedClient.ts';

export interface MissingChildDateOfBirth {
  type: 'MissingChildDateOfBirth';
  family: CombinedFamilyInfo;
  child: Person;
}

const statusesWithoutRole = new Set<RoleApprovalStatus | undefined>([
  undefined,
  RoleApprovalStatus.Inactive,
  RoleApprovalStatus.Denied,
]);

// A child's date of birth matters for families holding a family-level role,
// because volunteer policies apply different requirements to adults and
// children (see the "Child over 18" inbox item).
export function familyHasFamilyLevelRole(family: CombinedFamilyInfo) {
  return Object.values(
    family.volunteerFamilyInfo?.familyRoleApprovals ?? {}
  ).some((approval) => !statusesWithoutRole.has(approval?.currentStatus));
}

export function missingChildDateOfBirthInboxItemsForFamilies(
  families: CombinedFamilyInfo[]
): MissingChildDateOfBirth[] {
  return families.filter(familyHasFamilyLevelRole).flatMap((family) =>
    (family.family?.children ?? [])
      .filter((child) => child.active && child.age == null)
      .map((child) => ({
        type: 'MissingChildDateOfBirth' as const,
        family,
        child,
      }))
  );
}
