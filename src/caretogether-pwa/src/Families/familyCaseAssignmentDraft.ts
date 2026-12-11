import type { FunctionAssignmentChange } from '../FunctionAssignments/functionAssignmentModel';

export function assignmentPersonIds(assignments: { personId: string }[]) {
  return [...new Set(assignments.map(({ personId }) => personId))].sort();
}

export function sameAssignmentPeople(left: string[], right: string[]) {
  return (
    left.length === right.length &&
    left.every((id, index) => id === right[index])
  );
}

export function assignmentPeopleAfterChange(
  people: string[],
  change: FunctionAssignmentChange
) {
  return change.kind === 'assign'
    ? [...new Set([...people, change.personId])].sort()
    : people.filter((id) => id !== change.personId);
}

export function canReconcileAssignmentPeople(
  current: string[],
  acknowledged: string[],
  attempted?: string[]
) {
  return (
    sameAssignmentPeople(current, acknowledged) ||
    (attempted !== undefined && sameAssignmentPeople(current, attempted))
  );
}

export function trackAssignmentSnapshots(initial: string[], saved: string[]) {
  const expected = [initial];
  let observedIndex = 0;
  let conflict = false;

  function expectSnapshot(people: string[]) {
    if (!sameAssignmentPeople(expected[expected.length - 1], people)) {
      expected.push(people);
    }
  }

  expectSnapshot(saved);

  return {
    expectSnapshot,
    observe(people: string[]) {
      if (conflict) return;
      const index = expected.findIndex(
        (snapshot, index) =>
          index >= observedIndex && sameAssignmentPeople(snapshot, people)
      );
      if (index === -1) conflict = true;
      else observedIndex = index;
    },
    hasConflict: () => conflict,
  };
}

export async function saveCaseAssignmentChanges(
  changes: FunctionAssignmentChange[],
  people: string[],
  shouldContinue: (acknowledged: string[]) => boolean,
  submit: (change: FunctionAssignmentChange) => Promise<void>,
  snapshots: ReturnType<typeof trackAssignmentSnapshots>
) {
  let acknowledged = people;
  for (const change of changes) {
    if (snapshots.hasConflict())
      return { status: 'conflict' as const, acknowledged };
    if (!shouldContinue(acknowledged))
      return { status: 'interrupted' as const, acknowledged };

    const attempted = assignmentPeopleAfterChange(acknowledged, change);
    snapshots.expectSnapshot(attempted);
    try {
      await submit(change);
      acknowledged = attempted;
    } catch {
      return { status: 'failed' as const, acknowledged, attempted };
    }
  }
  if (snapshots.hasConflict())
    return { status: 'conflict' as const, acknowledged };
  return { status: 'saved' as const, acknowledged };
}
