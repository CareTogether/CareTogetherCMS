import { useFeatureFlagEnabled } from 'posthog-js/react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { useAccountInfo } from '../Authentication/Auth';
import { REFERRALS_FEATURE_FLAG } from '../featureFlags';
import { useLocationConfiguration } from '../Model/ConfigurationModel';
import { useSelectedLocationContext } from '../Model/Data';
import {
  readDashboardPreferences,
  writeDashboardPreferences,
  type DashboardPreferences,
} from './dashboardPreferences';
import { locationCalendarDate } from './dashboardRequirements';
import { partitionSnoozed, snoozeStoragePrefix } from './dashboardSnoozes';
import {
  dashboardSnoozeScope,
  dashboardTabCounts,
  earliestWake,
  nextLocationMidnight,
  noteWorkSnoozeToken,
  selectApprovalWork,
  selectNoteWork,
  selectRequirementWork,
  workSnoozeToken,
} from './dashboardWork';
import { useApprovalExpirationWorkQueue } from './useApprovalExpirationWorkQueue';
import { useArrangementWorkQueue } from './useArrangementWorkQueue';
import { useDashboardNoteReview } from './useDashboardNoteReview';
import { useExpiringRequirementWorkQueue } from './useExpiringRequirementWorkQueue';

const maxTimerDelay = 2_147_483_647;

export function useDashboardWork(storageKey: string | null) {
  const userId = useAccountInfo()?.userId;
  const locationScope = useSelectedLocationContext();
  const timeZone = useLocationConfiguration()?.timeZone?.id;
  const referralsEnabled =
    useFeatureFlagEnabled(REFERRALS_FEATURE_FLAG) === true;
  const [preferences, setPreferences] = useState(() =>
    readDashboardPreferences(storageKey)
  );
  const [evaluationTime, setEvaluationTime] = useState(() => new Date());
  const refreshSnoozes = useCallback(() => setEvaluationTime(new Date()), []);

  const snoozeScope = useMemo(
    () => dashboardSnoozeScope(userId, locationScope),
    [userId, locationScope]
  );
  const scopePrefix = snoozeScope && snoozeStoragePrefix(snoozeScope);
  const today = useMemo(
    () => locationCalendarDate(evaluationTime, timeZone),
    [evaluationTime, timeZone]
  );

  const items = useArrangementWorkQueue();
  const approvals = useApprovalExpirationWorkQueue(
    evaluationTime.toISOString().slice(0, 10)
  );
  const requirementsExpiring = useExpiringRequirementWorkQueue();
  const notes = useDashboardNoteReview();

  const requirementPartition = useMemo(
    () =>
      partitionSnoozed(
        items,
        workSnoozeToken,
        snoozeScope,
        evaluationTime.getTime()
      ),
    [items, snoozeScope, evaluationTime]
  );
  const approvalPartition = useMemo(
    () =>
      partitionSnoozed(
        approvals,
        workSnoozeToken,
        snoozeScope,
        evaluationTime.getTime()
      ),
    [approvals, snoozeScope, evaluationTime]
  );
  const expiringPartition = useMemo(
    () =>
      partitionSnoozed(
        requirementsExpiring,
        workSnoozeToken,
        snoozeScope,
        evaluationTime.getTime()
      ),
    [requirementsExpiring, snoozeScope, evaluationTime]
  );
  const notePartition = useMemo(
    () =>
      partitionSnoozed(
        notes,
        noteWorkSnoozeToken(referralsEnabled),
        snoozeScope,
        evaluationTime.getTime()
      ),
    [notes, referralsEnabled, snoozeScope, evaluationTime]
  );

  const { upcomingDays, pastDueDays, expirationDays, noteReviewSource } =
    preferences;
  const requirements = useMemo(
    () =>
      selectRequirementWork(requirementPartition, today, {
        upcomingDays,
        pastDueDays,
      }),
    [requirementPartition, today, upcomingDays, pastDueDays]
  );
  const approvalWork = useMemo(
    () =>
      selectApprovalWork(
        approvalPartition,
        expiringPartition,
        evaluationTime,
        expirationDays
      ),
    [approvalPartition, expiringPartition, evaluationTime, expirationDays]
  );
  const noteWork = useMemo(
    () => selectNoteWork(notePartition, noteReviewSource),
    [notePartition, noteReviewSource]
  );
  const counts = useMemo(
    () => dashboardTabCounts(requirements, approvalWork, noteWork),
    [requirements, approvalWork, noteWork]
  );
  const nextWake = earliestWake([
    notePartition.nextWake,
    requirementPartition.nextWake,
    approvalPartition.nextWake,
    expiringPartition.nextWake,
  ]);

  useEffect(() => {
    if (!scopePrefix) return;
    const storageChanged = (event: StorageEvent) => {
      if (!event.key || event.key.startsWith(scopePrefix)) refreshSnoozes();
    };
    let timer: number | undefined;
    function schedule(wake: number) {
      const remaining = wake - Date.now();
      if (remaining <= 0) {
        refreshSnoozes();
        return;
      }
      timer = window.setTimeout(
        () => schedule(wake),
        Math.min(remaining, maxTimerDelay)
      );
    }
    if (nextWake !== undefined) schedule(nextWake);
    window.addEventListener('focus', refreshSnoozes);
    window.addEventListener('pageshow', refreshSnoozes);
    window.addEventListener('storage', storageChanged);
    document.addEventListener('visibilitychange', refreshSnoozes);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener('focus', refreshSnoozes);
      window.removeEventListener('pageshow', refreshSnoozes);
      window.removeEventListener('storage', storageChanged);
      document.removeEventListener('visibilitychange', refreshSnoozes);
    };
  }, [scopePrefix, nextWake, refreshSnoozes]);

  useEffect(() => {
    const timer = window.setTimeout(
      refreshSnoozes,
      nextLocationMidnight(evaluationTime, timeZone) - Date.now()
    );
    return () => window.clearTimeout(timer);
  }, [evaluationTime, timeZone, refreshSnoozes]);

  const updatePreferences = useCallback(
    (change: Partial<DashboardPreferences>) => {
      const next = { ...preferences, ...change };
      setPreferences(next);
      writeDashboardPreferences(storageKey, next);
    },
    [preferences, storageKey]
  );

  return useMemo(
    () => ({
      preferences,
      updatePreferences,
      snoozeScope,
      refreshSnoozes,
      evaluationTime,
      today,
      requirements,
      approvals: approvalWork,
      notes: noteWork,
      counts,
    }),
    [
      preferences,
      updatePreferences,
      snoozeScope,
      refreshSnoozes,
      evaluationTime,
      today,
      requirements,
      approvalWork,
      noteWork,
      counts,
    ]
  );
}

export type DashboardWork = ReturnType<typeof useDashboardWork>;
