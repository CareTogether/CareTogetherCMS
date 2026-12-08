import { useLayoutEffect, useRef, useState } from 'react';
import { policyConfirmationFor } from './policyConfirmationStore';

export type PolicyEditState = { dirty: boolean; saving: boolean };

const states = new Map<symbol, PolicyEditState>();
const listeners = new Set<() => void>();
let snapshot: PolicyEditState = { dirty: false, saving: false };

function publish() {
  const all = [...states.values()];
  const next = {
    dirty: all.some((state) => state.dirty),
    saving: all.some((state) => state.saving),
  };
  if (next.dirty === snapshot.dirty && next.saving === snapshot.saving) return;
  snapshot = next;
  listeners.forEach((listener) => listener());
}

/** Whether any mounted policy editor has unsaved changes or a save in flight. */
export const policyEditStore = {
  getSnapshot: () => snapshot,
  subscribe(listener: () => void) {
    listeners.add(listener);
    return () => {
      listeners.delete(listener);
    };
  },
};

export const policyConfirmation = policyConfirmationFor(policyEditStore);

/**
 * Asks before leaving unsaved policy edits. `scoped` limits the dirty check to one
 * editor (closing a drawer), while a save in flight anywhere always blocks.
 */
export async function confirmPolicyLeave(scoped?: () => PolicyEditState) {
  const global = snapshot;
  const state = scoped?.() ?? global;
  if (!state.dirty && !state.saving && !global.saving) return true;
  const leave = await policyConfirmation.request(
    state.saving || global.saving ? 'saving' : 'discard'
  );
  return leave && !snapshot.saving && !scoped?.().saving;
}

/**
 * Registers an editor's state. PolicyNavigationConfirmation blocks route changes and
 * page unloads while any registered editor is dirty or saving.
 */
export function useUnsavedPolicyNavigation(dirty: boolean, saving = false) {
  const [key] = useState(() => Symbol('policy editor'));
  useLayoutEffect(() => {
    if (!dirty && !saving) return;
    states.set(key, { dirty, saving });
    publish();
    return () => {
      states.delete(key);
      publish();
    };
  }, [key, dirty, saving]);
}

/** Returns a check to run before closing an editor that is not a route, like a drawer. */
export function usePolicyTransitionGuard(state?: PolicyEditState) {
  const ref = useRef(state);
  ref.current = state;
  return () => confirmPolicyLeave(ref.current ? () => ref.current! : undefined);
}
