import posthog from 'posthog-js';

const postHogEnabled = Boolean(
  import.meta.env.VITE_APP_PUBLIC_POSTHOG_KEY?.trim()
);

export function trackPastDueGroupingChanged(grouped: boolean) {
  if (!postHogEnabled) {
    return;
  }

  posthog.capture('dashboard_past_due_grouping_changed', { grouped });
}

export function setPastDueGroupingPersonProperty(grouped: boolean) {
  if (!postHogEnabled) {
    return;
  }

  posthog.setPersonProperties({ dashboard_past_due_grouped: grouped });
}
