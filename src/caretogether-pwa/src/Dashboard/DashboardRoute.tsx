import { useFeatureFlagEnabled } from 'posthog-js/react';
import { Calendar } from '../Calendar/Calendar';
import { ACTIONABLE_DASHBOARD_FEATURE_FLAG } from '../featureFlags';
import { DashboardTabsScreen } from './DashboardTabsScreen';

/**
 * The location home. With the actionable dashboard flag off it keeps the
 * previous behavior: the calendar, titled Dashboard.
 */
export function DashboardRoute() {
  const enabled =
    useFeatureFlagEnabled(ACTIONABLE_DASHBOARD_FEATURE_FLAG) === true;
  if (!enabled) return <Calendar title="Dashboard" />;
  return <DashboardTabsScreen />;
}
