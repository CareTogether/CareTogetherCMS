import { Snackbar, ToggleButton } from '@mui/material';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { DashboardRowSnoozeActions } from './DashboardGridParts';
import { DashboardSnoozeDrawer } from './DashboardSnoozeDrawer';
import {
  removeSnooze,
  writeSnooze,
  type SnoozeScope,
} from './dashboardSnoozes';

type DashboardSnoozeMessages ={ snoozed: string; returned: string };

export function useDashboardGridSnooze({
  activeRows,
  snoozedCount,
  snoozeScope,
  refreshSnoozes,
  messages: { snoozed: snoozedMessage, returned: returnedMessage },
}: {
  activeRows: readonly { snoozeToken?: string }[];
  snoozedCount: number;
  snoozeScope: SnoozeScope | null;
  refreshSnoozes: () => void;
  messages: DashboardSnoozeMessages;
}) {
  const [showSnoozed, setShowSnoozed] = useState(false);
  const [snoozeToken, setSnoozeToken] = useState<string>();
  const [feedback, setFeedback] = useState('');
  const [focusToggle, setFocusToggle] = useState(false);
  const toggleRef = useRef<HTMLButtonElement>(null);

  if (showSnoozed && snoozedCount === 0) setShowSnoozed(false);
  const showingSnoozed = showSnoozed && snoozedCount > 0;

  const unsnooze = useCallback(
    (token: string) => {
      const saved = removeSnooze(snoozeScope, token);
      refreshSnoozes();
      setFeedback(saved ? returnedMessage : 'Could not remove the snooze.');
    },
    [snoozeScope, refreshSnoozes, returnedMessage]
  );
  const actions = useMemo<DashboardRowSnoozeActions>(
    () => ({
      onSnooze: snoozeScope ? setSnoozeToken : undefined,
      onUnsnooze: unsnooze,
    }),
    [snoozeScope, unsnooze]
  );

  const selectedToken =
    snoozeScope &&
    snoozeToken &&
    activeRows.some((row) => row.snoozeToken === snoozeToken)
      ? snoozeToken
      : undefined;

  useEffect(() => {
    if (!focusToggle) return;
    toggleRef.current?.focus();
    setFocusToggle(false);
  }, [focusToggle]);

  function saveSnooze(wakeAt: number, now: number) {
    if (!selectedToken) return;
    const saved = writeSnooze(snoozeScope, selectedToken, wakeAt, now);
    refreshSnoozes();
    setFeedback(
      saved ? snoozedMessage : 'Could not save the snooze on this device.'
    );
    setFocusToggle(saved);
    setSnoozeToken(undefined);
  }

  const snoozedToggle = snoozedCount > 0 && (
    <ToggleButton
      ref={toggleRef}
      value="snoozed"
      size="small"
      selected={showingSnoozed}
      onChange={() => setShowSnoozed((show) => !show)}
      sx={{ textTransform: 'none', minHeight: { xs: 44, sm: 'auto' } }}
    >
      <span className="ph-unmask">Show snoozed ({snoozedCount})</span>
    </ToggleButton>
  );

  const overlays = selectedToken ? (
    <DashboardSnoozeDrawer
      onClose={() => setSnoozeToken(undefined)}
      onSnooze={saveSnooze}
    />
  ) : (
    <Snackbar
      open={Boolean(feedback)}
      autoHideDuration={5000}
      onClose={() => setFeedback('')}
      message={<span className="ph-unmask">{feedback}</span>}
    />
  );

  return { showingSnoozed, actions, snoozedToggle, overlays };
}
