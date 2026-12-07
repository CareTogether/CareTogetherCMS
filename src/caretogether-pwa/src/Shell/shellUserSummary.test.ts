import assert from 'node:assert/strict';
import test from 'node:test';
import {
  shellUserInitials,
  shellUserRoleLabel,
  shellUserRoleTooltip,
} from './shellUserSummary.ts';

test('uses the first and last name for initials', () => {
  assert.equal(shellUserInitials('jane mary doe'), 'JD');
});

test('uses one initial for a single name', () => {
  assert.equal(shellUserInitials('  Jane  '), 'J');
});

test('returns no initials without a name', () => {
  assert.equal(shellUserInitials(undefined), '');
  assert.equal(shellUserInitials('   '), '');
});

test('shows one role in sentence case', () => {
  assert.equal(
    shellUserRoleLabel(['OrganizationAdministrator']),
    'Organization administrator'
  );
  assert.equal(shellUserRoleLabel(['Staff']), 'Staff');
  assert.equal(shellUserRoleLabel(['ITSupport']), 'IT support');
});

test('uses the first non-empty role', () => {
  assert.equal(shellUserRoleLabel(['', 'Staff']), 'Staff');
  assert.equal(shellUserRoleLabel(['  ']), '');
  assert.equal(shellUserRoleLabel(undefined), '');
});

test('counts the other roles', () => {
  assert.equal(
    shellUserRoleLabel(['OrganizationAdministrator', 'Staff']),
    'Organization administrator +1'
  );
  assert.equal(
    shellUserRoleLabel(['Staff', 'Volunteer', 'FamilyCoach']),
    'Staff +2'
  );
});

test('lists every readable role in the tooltip only when roles are hidden', () => {
  assert.equal(
    shellUserRoleTooltip(['OrganizationAdministrator', '', 'Staff']),
    'Organization administrator, Staff'
  );
  assert.equal(shellUserRoleTooltip(['Staff']), '');
  assert.equal(shellUserRoleTooltip(undefined), '');
});
