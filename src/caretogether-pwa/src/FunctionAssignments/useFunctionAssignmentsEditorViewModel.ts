import { useEffect, useMemo, useState } from 'react';
import {
  AssignedIndividualVolunteer,
  FunctionAssignmentPolicy,
} from '../GeneratedClient';
import {
  buildDraftAssignments,
  FunctionAssignmentCandidate,
  functionAssignmentChanges,
} from './functionAssignmentModel';
import { useFunctionAssignmentsViewModel } from './useFunctionAssignmentsViewModel';

type UseFunctionAssignmentsEditorViewModelParameters = {
  open: boolean;
  assignments: AssignedIndividualVolunteer[];
  policies: FunctionAssignmentPolicy[];
  controlledDraft?: Record<string, string | null>;
};

export function useFunctionAssignmentsEditorViewModel({
  open,
  assignments,
  policies,
  controlledDraft,
}: UseFunctionAssignmentsEditorViewModelParameters) {
  const [localDraft, setDraftAssignments] = useState<
    Record<string, string | null>
  >({});
  const draftAssignments = controlledDraft ?? localDraft;
  const isControlled = controlledDraft !== undefined;
  const { candidatesByRole, getOptionsForRole, peopleById, roles } =
    useFunctionAssignmentsViewModel({
      assignments,
      policies,
    });

  useEffect(() => {
    if (isControlled) return;
    if (!open) {
      setDraftAssignments({});
      return;
    }

    setDraftAssignments(buildDraftAssignments(assignments, roles, peopleById));
  }, [assignments, isControlled, open, peopleById, roles]);

  const editorRows = useMemo(
    () =>
      roles.map((assignmentRole) => {
        const selectedPersonId = draftAssignments[assignmentRole] ?? null;
        const options = getOptionsForRole(assignmentRole, selectedPersonId);
        const selectedCandidate =
          options.find((option) => option.personId === selectedPersonId) ??
          null;

        return {
          assignmentRole,
          options,
          selectedCandidate,
        };
      }),
    [draftAssignments, getOptionsForRole, roles]
  );

  const assignmentChanges = useMemo(
    () => functionAssignmentChanges(assignments, roles, draftAssignments),
    [assignments, draftAssignments, roles]
  );

  function updateAssignment(
    assignmentRole: string,
    candidate: FunctionAssignmentCandidate | null
  ) {
    setDraftAssignments((current) => ({
      ...current,
      [assignmentRole]: candidate?.personId ?? null,
    }));
  }

  return {
    assignmentChanges,
    canSave:
      !isControlled ||
      assignmentChanges.every(
        (change) =>
          change.kind === 'unassign' ||
          candidatesByRole
            .get(change.assignmentRole)
            ?.some(({ personId }) => personId === change.personId)
      ),
    editorRows,
    updateAssignment,
  };
}
