import { useFeatureFlagEnabled } from 'posthog-js/react';
import { Calendar } from '../Calendar/Calendar';
import { ACTIONABLE_DASHBOARD_FEATURE_FLAG } from '../featureFlags';
import { Dashboard } from './Dashboard';

/**
 * The location home. With the actionable dashboard flag off it keeps the
 * previous behavior: the calendar, titled Dashboard.
 */
export function DashboardRoute() {
  const enabled =
    useFeatureFlagEnabled(ACTIONABLE_DASHBOARD_FEATURE_FLAG) === true;
  return enabled ? <Dashboard /> : <Calendar title="Dashboard" />;
}
