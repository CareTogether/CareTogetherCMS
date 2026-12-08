import {
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogContentText,
  DialogTitle,
} from '@mui/material';
import { useEffect, useRef, useSyncExternalStore } from 'react';
import { useBlocker } from 'react-router-dom';
import {
  confirmPolicyLeave,
  policyConfirmation as confirmation,
  policyEditStore,
} from './useUnsavedPolicyNavigation';

/**
 * Render once per router. While a policy editor is dirty or saving, it blocks route
 * changes (links, the back button, location switches) and page unloads, and asks
 * the user first.
 */
export function PolicyNavigationConfirmation() {
  const keepEditing = useRef<HTMLButtonElement>(null);
  const kind = useSyncExternalStore(
    confirmation.subscribe,
    confirmation.getSnapshot
  );
  const { dirty, saving } = useSyncExternalStore(
    policyEditStore.subscribe,
    policyEditStore.getSnapshot
  );
  const blocker = useBlocker(
    ({ currentLocation, nextLocation }) =>
      (dirty || saving) && currentLocation.pathname !== nextLocation.pathname
  );

  useEffect(() => {
    if (blocker.state !== 'blocked') return;
    void confirmPolicyLeave().then((leave) =>
      leave ? blocker.proceed() : blocker.reset()
    );
  }, [blocker]);

  useEffect(() => {
    if (!dirty) return;
    const warn = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = '';
    };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [dirty]);

  // Close the dialog once there is nothing left to protect, or a save it waited on ends.
  useEffect(() => {
    if ((!dirty && !saving) || (kind === 'saving' && !saving))
      confirmation.resolve(false);
  }, [dirty, saving, kind]);

  useEffect(() => () => confirmation.resolve(false), []);
  return (
    <Dialog
      open={kind !== null}
      onClose={() => confirmation.resolve(false)}
      aria-labelledby="policy-navigation-title"
      aria-describedby="policy-navigation-description"
      fullWidth
      maxWidth="xs"
      slotProps={{
        transition: { onEntered: () => keepEditing.current?.focus() },
      }}
    >
      <DialogTitle id="policy-navigation-title">
        {kind === 'saving' ? 'Save in progress' : 'Unsaved changes'}
      </DialogTitle>
      <DialogContent>
        <DialogContentText id="policy-navigation-description">
          {kind === 'saving'
            ? 'A policy save is in progress. Wait for it to finish before leaving.'
            : 'You have unsaved changes. If you leave this page, your changes will be lost.'}
        </DialogContentText>
      </DialogContent>
      <DialogActions sx={{ flexWrap: 'wrap' }}>
        <Button
          ref={keepEditing}
          autoFocus
          onClick={() => confirmation.resolve(false)}
        >
          Keep Editing
        </Button>
        {kind === 'discard' && (
          <Button
            variant="contained"
            onClick={() => confirmation.resolve(true)}
          >
            Discard &amp; Leave
          </Button>
        )}
      </DialogActions>
    </Dialog>
  );
}
