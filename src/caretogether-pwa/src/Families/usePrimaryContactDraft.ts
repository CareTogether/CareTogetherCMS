import { useRef, useState } from 'react';
import type { SetStateAction } from 'react';

type PrimaryContactDraft = {
  scope: string;
  originalValue: string | undefined;
  value: string | undefined;
  pending: boolean;
};

export function usePrimaryContactDraft({
  scope,
  savedValue,
  canEdit,
  saveContact,
}: {
  scope: string;
  savedValue: string | undefined;
  canEdit: boolean;
  saveContact: (value: string) => Promise<unknown>;
}) {
  const [draft, setDraft] = useState<PrimaryContactDraft | null>(null);
  const saveInProgress = useRef(false);
  const activeDraft = draft?.scope === scope ? draft : null;

  if (draft && !activeDraft) {
    setDraft(null);
  }

  const conflict =
    activeDraft !== null && activeDraft.originalValue !== savedValue;
  const editing = canEdit && activeDraft !== null;

  function setEditing(next: SetStateAction<boolean>) {
    if (!canEdit || activeDraft?.pending) return;

    setDraft(
      (typeof next === 'function' ? next(editing) : next)
        ? {
            scope,
            originalValue: savedValue,
            value: savedValue,
            pending: false,
          }
        : null
    );
  }

  function setValue(next: SetStateAction<string | undefined>) {
    if (!canEdit) return;
    setDraft((current) =>
      current?.scope === scope && !current.pending
        ? {
            ...current,
            value: typeof next === 'function' ? next(current.value) : next,
          }
        : current
    );
  }

  async function save(value: string) {
    if (
      !editing ||
      !activeDraft ||
      conflict ||
      value !== activeDraft.value ||
      value === savedValue ||
      saveInProgress.current
    )
      return;

    const pendingDraft = { ...activeDraft, pending: true };
    saveInProgress.current = true;
    setDraft(pendingDraft);
    try {
      await saveContact(value);
      setDraft((current) => (current === pendingDraft ? null : current));
    } finally {
      saveInProgress.current = false;
      setDraft((current) =>
        current === pendingDraft ? { ...current, pending: false } : current
      );
    }
  }

  return {
    control: {
      editing,
      value: editing ? activeDraft?.value : savedValue,
      pending: activeDraft?.pending ?? false,
      setEditing,
      setValue,
    },
    conflict,
    save,
  };
}
