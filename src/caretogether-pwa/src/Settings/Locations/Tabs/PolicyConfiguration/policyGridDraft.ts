import type { GridApiPremium } from '@mui/x-data-grid-premium';

type GridCellModes = Pick<
  GridApiPremium,
  'getAllRowIds' | 'getAllColumns' | 'getCellMode'
>;

/** Whether this grid has a cell in edit mode. Other grids on the page do not count. */
export function policyGridHasCellEdits(api: GridCellModes) {
  return api
    .getAllRowIds()
    .some((id) =>
      api
        .getAllColumns()
        .some(({ field }) => api.getCellMode(id, field) === 'edit')
    );
}

export function discardPolicyGridCellEdits(api: GridApiPremium) {
  for (const id of api.getAllRowIds())
    for (const { field } of api.getAllColumns())
      if (api.getCellMode(id, field) === 'edit')
        api.stopCellEditMode({ id, field, ignoreModifications: true });
}

export function samePolicyGridValue<T>(left: T, right: T) {
  return JSON.stringify(left) === JSON.stringify(right);
}

export type PolicyGridDraft<T> = {
  scope: string;
  loaded: T;
  base: T;
  value: T;
  past: T[];
  future: T[];
};

export function createPolicyGridDraft<T>(
  value: T,
  scope: string
): PolicyGridDraft<T> {
  return { scope, loaded: value, base: value, value, past: [], future: [] };
}

export function stagePolicyGridDraft<T>(
  draft: PolicyGridDraft<T>,
  value: T,
  recordHistory = false
) {
  if (samePolicyGridValue(draft.value, value)) return draft;
  return {
    ...draft,
    value,
    past: recordHistory ? [...draft.past, draft.value] : [],
    future: [],
  };
}

export function movePolicyGridHistory<T>(
  draft: PolicyGridDraft<T>,
  direction: 'undo' | 'redo'
) {
  const source = direction === 'undo' ? draft.past : draft.future;
  if (!source.length) return draft;
  const value = source[source.length - 1];
  return direction === 'undo'
    ? {
        ...draft,
        value,
        past: draft.past.slice(0, -1),
        future: [...draft.future, draft.value],
      }
    : {
        ...draft,
        value,
        past: [...draft.past, draft.value],
        future: draft.future.slice(0, -1),
      };
}

export function cancelPolicyGridDraft<T>(draft: PolicyGridDraft<T>, loaded: T) {
  const target = samePolicyGridValue(draft.loaded, loaded)
    ? draft.base
    : loaded;
  return { ...createPolicyGridDraft(target, draft.scope), loaded };
}

export function policyGridHasChanges<T>(draft: PolicyGridDraft<T>) {
  return !samePolicyGridValue(draft.base, draft.value);
}

export function resolvePolicyGridDraft<T>(
  draft: PolicyGridDraft<T>,
  loaded: T,
  scope: string
) {
  if (
    draft.scope !== scope ||
    (!policyGridHasChanges(draft) && !samePolicyGridValue(draft.loaded, loaded))
  )
    return createPolicyGridDraft(loaded, scope);
  if (
    !samePolicyGridValue(draft.loaded, loaded) &&
    (draft.past.length || draft.future.length)
  )
    return { ...draft, past: [], future: [] };
  return draft;
}

export async function savePolicyGridDraft<T>(
  draft: PolicyGridDraft<T>,
  loaded: T,
  save: (value: T) => Promise<boolean>
) {
  if (!policyGridHasChanges(draft)) return draft;
  if (!samePolicyGridValue(draft.loaded, loaded))
    throw new Error(
      'The loaded policy changed while you were editing. Your draft is retained. Cancel and review the latest values before editing again.'
    );
  if (!(await save(draft.value)))
    throw new Error(
      'Changes could not be saved. Your draft is retained. Review the policy errors and try again.'
    );
  return { ...draft, base: draft.value, past: [], future: [] };
}
