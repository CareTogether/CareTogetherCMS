import assert from 'node:assert/strict';
import { register } from 'node:module';
import test from 'node:test';
import type { CombinedFamilyInfo, ExactAge } from '../GeneratedClient.ts';

register(
  new URL(
    `data:text/javascript,${encodeURIComponent(`
    import { readFile } from 'node:fs/promises';
    import { stripTypeScriptTypes } from 'node:module';
    export async function load(url, context, nextLoad) {
      if (!url.endsWith('/GeneratedClient.ts')) return nextLoad(url, context);
      const source = stripTypeScriptTypes(await readFile(new URL(url), 'utf8'), { mode: 'transform' });
      return { format: 'module', shortCircuit: true, source };
    }
  `)}`
  )
);

const { RoleApprovalStatus } = await import('../GeneratedClient.ts');
const { missingChildDateOfBirthInboxItemsForFamilies } = await import(
  './missingChildDateOfBirthInboxItems.ts'
);

const hostFamily = {
  volunteerFamilyInfo: {
    familyRoleApprovals: {
      Host: { currentStatus: RoleApprovalStatus.Approved },
    },
  },
};

function family(children: object[], markers: object = hostFamily) {
  return {
    ...markers,
    family: {
      id: 'family-1',
      adults: [{ item1: { id: 'adult-1', active: true } }],
      children,
    },
  } as unknown as CombinedFamilyInfo;
}

test('warns for each active child with a missing age', () => {
  const candidate = family([
    { id: 'child-1', active: true },
    { id: 'child-2', active: true, age: null },
  ]);
  const items = missingChildDateOfBirthInboxItemsForFamilies([candidate]);
  assert.deepEqual(
    items.map((item) => item.child.id),
    ['child-1', 'child-2']
  );
  assert.equal(items[0].type, 'MissingChildDateOfBirth');
  assert.equal(items[0].family, candidate);
});

test('ignores inactive children and known or redacted ages', () => {
  const candidate = family([
    { id: 'inactive', active: false },
    { id: 'unknown-active-status' },
    {
      id: 'exact',
      active: true,
      age: { _discriminator: 'ExactAge', dateOfBirth: new Date(2020, 0, 1) },
    },
    {
      id: 'redacted',
      active: true,
      age: { _discriminator: 'AgeInYears', years: 6, asOf: new Date() },
    },
  ]);
  assert.deepEqual(
    missingChildDateOfBirthInboxItemsForFamilies([candidate]),
    []
  );
});

test('warns only for families with a family-level role', () => {
  const withFamilyRoles = (roles: object) => ({
    volunteerFamilyInfo: { familyRoleApprovals: roles },
  });
  const cases: [object, number][] = [
    [{ partneringFamilyInfo: {} }, 0],
    [{}, 0],
    [withFamilyRoles({}), 0],
    [withFamilyRoles({ Host: {} }), 0],
    [
      withFamilyRoles({ Host: { currentStatus: RoleApprovalStatus.Inactive } }),
      0,
    ],
    [
      withFamilyRoles({ Host: { currentStatus: RoleApprovalStatus.Denied } }),
      0,
    ],
    [
      {
        volunteerFamilyInfo: {
          familyRoleApprovals: {},
          individualVolunteers: {
            'adult-1': {
              approvalStatusByRole: {
                Mentor: { currentStatus: RoleApprovalStatus.Approved },
              },
            },
          },
        },
      },
      0,
    ],
    [
      withFamilyRoles({
        Host: { currentStatus: RoleApprovalStatus.Prospective },
      }),
      1,
    ],
    [
      withFamilyRoles({ Host: { currentStatus: RoleApprovalStatus.Expired } }),
      1,
    ],
    [
      withFamilyRoles({
        Host: { currentStatus: RoleApprovalStatus.Onboarded },
      }),
      1,
    ],
    [
      {
        partneringFamilyInfo: {},
        ...withFamilyRoles({
          Host: { currentStatus: RoleApprovalStatus.Denied },
          Respite: { currentStatus: RoleApprovalStatus.Approved },
        }),
      },
      1,
    ],
  ];
  for (const [markers, expected] of cases) {
    assert.equal(
      missingChildDateOfBirthInboxItemsForFamilies([
        family([{ id: 'child', active: true }], markers),
      ]).length,
      expected,
      JSON.stringify(markers)
    );
  }
});

test('resolves after age is supplied and remains visible to read-only users', () => {
  const candidate = family([{ id: 'child', active: true }]);
  candidate.userPermissions = [];
  assert.equal(
    missingChildDateOfBirthInboxItemsForFamilies([candidate]).length,
    1
  );
  candidate.family!.children![0].age = {
    dateOfBirth: new Date(2020, 0, 1),
  } as ExactAge;
  assert.deepEqual(
    missingChildDateOfBirthInboxItemsForFamilies([candidate]),
    []
  );
});
