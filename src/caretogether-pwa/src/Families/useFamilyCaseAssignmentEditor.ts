import { useLayoutEffect, useRef, useState } from 'react';
import type {
  AssignedIndividualVolunteer,
  FunctionAssignmentPolicy,
  V1Case,
} from '../GeneratedClient';
import { functionAssignmentChanges } from '../FunctionAssignments/functionAssignmentModel';
import {
  assignmentPersonIds,
  canReconcileAssignmentPeople,
  sameAssignmentPeople,
  saveCaseAssignmentChanges,
  trackAssignmentSnapshots,
} from './familyCaseAssignmentDraft';

type AssignmentCommand = (
  caseId: string,
  personId: string,
  role: string
) => Promise<void>;

type Draft = {
  original: string[];
  initialChoice: string | null;
  choice: string | null;
  acknowledged: string[];
  attempted?: string[];
  failed: boolean;
  conflict?: boolean;
};

type ActiveEditor = {
  caseId: string;
  role: string;
  key: string;
};

type EditorState = {
  scope: string;
  drafts: Map<string, Draft>;
  active: ActiveEditor | null;
};

export function useFamilyCaseAssignmentEditor({
  scope,
  selectedCase,
  policies,
  canEdit,
  onAssign,
  onUnassign,
  readAssignments,
  refreshRecords,
}: {
  scope: string;
  selectedCase?: V1Case;
  policies: FunctionAssignmentPolicy[];
  canEdit: boolean;
  onAssign: AssignmentCommand;
  onUnassign: AssignmentCommand;
  refreshRecords: () => Promise<void>;
  readAssignments: (
    caseId: string
  ) => Promise<AssignedIndividualVolunteer[] | undefined>;
}) {
  const [state, setState] = useState<EditorState>({
    scope,
    drafts: new Map(),
    active: null,
  });
  const [saving, setSaving] = useState(false);
  const pending = useRef(false);
  const active = state.scope === scope ? state.active : null;
  const policy = policies.find((item) => item.assignmentRole === active?.role);
  const valid =
    canEdit &&
    active !== null &&
    active.caseId === selectedCase?.id &&
    policy !== undefined;

  if (state.scope !== scope) {
    setState({ scope, drafts: new Map(), active: null });
  } else if (active && !valid) {
    setState({ ...state, active: null });
  }

  const assignmentRole = active?.role;
  const assignments = (selectedCase?.assignedIndividualVolunteers ?? []).filter(
    (item) => item.assignmentRole === assignmentRole
  );
  const people = assignmentPersonIds(assignments);
  const draft = active ? state.drafts.get(active.key) : undefined;
  const policyVersion = JSON.stringify(policy);
  const committedEditor = useRef({
    scope,
    active,
    valid,
    people,
    policyVersion,
  });
  const saveSnapshots = useRef<{
    editor: ActiveEditor;
    observe: (people: string[]) => void;
  } | null>(null);
  useLayoutEffect(() => {
    committedEditor.current = { scope, active, valid, people, policyVersion };
    const tracker = saveSnapshots.current;
    if (valid && tracker && tracker.editor === active) tracker.observe(people);
    return () => {
      committedEditor.current.valid = false;
    };
  });

  function updateDraft(editor: ActiveEditor, nextDraft?: Draft, close = false) {
    setState((current) => {
      if (current.scope !== scope || !current.drafts.has(editor.key))
        return current;
      const drafts = new Map(current.drafts);
      if (nextDraft) drafts.set(editor.key, nextDraft);
      else drafts.delete(editor.key);
      return {
        ...current,
        drafts,
        active:
          close && current.active?.key === editor.key ? null : current.active,
      };
    });
  }

  function openEditor(
    caseId: string,
    role: string,
    initialChoice: string | null
  ) {
    if (
      pending.current ||
      !canEdit ||
      caseId !== selectedCase?.id ||
      !policies.some((item) => item.assignmentRole === role)
    )
      return;

    const key = JSON.stringify([caseId, role]);
    const original = assignmentPersonIds(
      (selectedCase.assignedIndividualVolunteers ?? []).filter(
        (item) => item.assignmentRole === role
      )
    );
    setState((current) => {
      if (current.scope !== scope) return current;
      const drafts = new Map(current.drafts);
      const existing = drafts.get(key);
      if (
        !existing ||
        (existing.choice === existing.initialChoice &&
          !existing.failed &&
          sameAssignmentPeople(existing.original, existing.acknowledged))
      ) {
        drafts.set(key, {
          original,
          acknowledged: original,
          initialChoice,
          choice: initialChoice,
          failed: false,
        });
      }
      return { ...current, drafts, active: { caseId, role, key } };
    });
  }

  const canReconcile =
    draft &&
    !draft.conflict &&
    (draft.failed ||
      canReconcileAssignmentPeople(
        people,
        draft.acknowledged,
        draft.attempted
      ));
  const dirty = Boolean(
    draft &&
      (draft.choice !== draft.initialChoice ||
        !sameAssignmentPeople(draft.original, draft.acknowledged) ||
        draft.failed)
  );

  async function save() {
    if (!valid || !active || !draft || pending.current || !canReconcile) return;

    const current = committedEditor.current;
    if (
      !current.valid ||
      current.scope !== scope ||
      current.active !== active ||
      !sameAssignmentPeople(current.people, people)
    )
      return;

    pending.current = true;
    setSaving(true);
    try {
      const savedAssignments = draft.failed
        ? await readAssignments(active.caseId)
        : assignments;
      const latest = committedEditor.current;
      if (!latest.valid || latest.scope !== scope || latest.active !== active)
        return;
      const roleAssignments = savedAssignments?.filter(
        (item) => item.assignmentRole === active.role
      );
      const savedPeople = roleAssignments
        ? assignmentPersonIds(roleAssignments)
        : undefined;
      if (
        !roleAssignments ||
        !savedPeople ||
        !canReconcileAssignmentPeople(
          savedPeople,
          draft.acknowledged,
          draft.attempted
        )
      ) {
        updateDraft(active, { ...draft, conflict: true });
        return;
      }
      const changes = functionAssignmentChanges(
        roleAssignments,
        [active.role],
        { [active.role]: draft.choice }
      );
      const snapshots = trackAssignmentSnapshots(people, savedPeople);
      saveSnapshots.current = { editor: active, observe: snapshots.observe };
      snapshots.observe(latest.people);
      const result = await saveCaseAssignmentChanges(
        changes,
        savedPeople,
        () => {
          const latest = committedEditor.current;
          return (
            latest.valid &&
            latest.scope === scope &&
            latest.active === active &&
            latest.policyVersion === policyVersion
          );
        },
        (change) => {
          const command = change.kind === 'assign' ? onAssign : onUnassign;
          return command(active.caseId, change.personId, active.role);
        },
        snapshots
      );
      if (result.status === 'saved') {
        if (
          changes.length === 0 &&
          !sameAssignmentPeople(people, savedPeople)
        ) {
          await refreshRecords();
        }
        updateDraft(active, undefined, true);
      } else {
        updateDraft(active, {
          ...draft,
          acknowledged: result.acknowledged,
          attempted: result.status === 'failed' ? result.attempted : undefined,
          failed: result.status === 'failed',
          conflict: result.status === 'conflict' || snapshots.hasConflict(),
        });
      }
    } catch {
      updateDraft(active, { ...draft, failed: true });
    } finally {
      saveSnapshots.current = null;
      pending.current = false;
      setSaving(false);
    }
  }

  return {
    openEditor,
    drawer:
      valid && active && draft && policy
        ? {
            key: active.key,
            caseId: active.caseId,
            role: active.role,
            assignments,
            policy,
            control: {
              draftAssignments: { [active.role]: draft.choice },
              onChange: (role: string, personId: string | null) => {
                if (role === active.role && !pending.current)
                  updateDraft(active, { ...draft, choice: personId });
              },
              dirty,
              saving,
              canSave: dirty && Boolean(canReconcile),
              blocked: !canReconcile,
              error: !canReconcile
                ? 'Saved assignments changed while you were editing. Discard changes and reopen the editor to use the latest assignments.'
                : draft.failed
                  ? 'Unable to save all assignment changes. Your choice was kept. Try saving again.'
                  : undefined,
              onSave: save,
              onClose: () => {
                if (!pending.current) updateDraft(active, undefined, true);
              },
            },
          }
        : null,
  };
}
