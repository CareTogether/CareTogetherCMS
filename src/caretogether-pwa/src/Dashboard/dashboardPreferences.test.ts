import assert from 'node:assert/strict';
import { test } from 'vitest';
import {
  dashboardPreferencesKey,
  dashboardTabs,
  defaultDashboardPreferences,
  pastDueGroupedByFamily,
  readDashboardPreferences,
  selectedDashboardTab,
  writeDashboardPreferences,
} from './dashboardPreferences.ts';

const scope = { organizationId: 'org-a', locationId: 'location-a' };
const key = dashboardPreferencesKey('user-a', scope);

test('defaults to the next 30 days and all past due when entries are missing or invalid', () => {
  assert.deepEqual(defaultDashboardPreferences, {
    upcomingDays: 30,
    pastDueDays: 'all',
    expirationDays: 30,
    noteReviewSource: 'all',
  });
  for (const stored of [
    null,
    'invalid JSON',
    '[]',
    '{"upcomingDays":90.5,"pastDueDays":"30"}',
  ]) {
    assert.deepEqual(
      readDashboardPreferences(key, { getItem: () => stored }),
      defaultDashboardPreferences
    );
  }
  assert.deepEqual(
    readDashboardPreferences(key, {
      getItem: () =>
        '{"upcomingDays":14,"pastDueDays":99,"noteReviewSource":"invalid"}',
    }),
    {
      upcomingDays: 14,
      pastDueDays: 'all',
      expirationDays: 30,
      noteReviewSource: 'all',
    }
  );
});

test('restores Phase 4 windows without overwriting them when the expiration field is missing or invalid', () => {
  for (const stored of [
    '{"upcomingDays":60,"pastDueDays":7}',
    '{"upcomingDays":60,"pastDueDays":7,"expirationDays":"14"}',
    '{"upcomingDays":60,"pastDueDays":7,"expirationDays":45}',
  ]) {
    assert.deepEqual(readDashboardPreferences(key, { getItem: () => stored }), {
      upcomingDays: 60,
      pastDueDays: 7,
      expirationDays: 30,
      noteReviewSource: 'all',
    });
  }
});

test('serializes independent preferences and restores them by user, organization, and location', () => {
  const entries = new Map<string, string>();
  const storage = {
    getItem: (name: string) => entries.get(name) ?? null,
    setItem: (name: string, value: string) => {
      entries.set(name, value);
    },
  };
  const locationB = dashboardPreferencesKey('user-a', {
    ...scope,
    locationId: 'location-b',
  });
  writeDashboardPreferences(
    key,
    {
      ...defaultDashboardPreferences,
      upcomingDays: 14,
      expirationDays: 60,
      noteReviewSource: 'referral',
    },
    storage
  );
  assert.deepEqual(readDashboardPreferences(key, storage), {
    upcomingDays: 14,
    pastDueDays: 'all',
    expirationDays: 60,
    noteReviewSource: 'referral',
  });
  writeDashboardPreferences(
    locationB,
    { ...defaultDashboardPreferences, pastDueDays: 7 },
    storage
  );
  assert.deepEqual(readDashboardPreferences(locationB, storage), {
    upcomingDays: 30,
    pastDueDays: 7,
    expirationDays: 30,
    noteReviewSource: 'all',
  });
  assert.deepEqual(readDashboardPreferences(key, storage), {
    upcomingDays: 14,
    pastDueDays: 'all',
    expirationDays: 60,
    noteReviewSource: 'referral',
  });
  assert.deepEqual(
    readDashboardPreferences(dashboardPreferencesKey('user-b', scope), storage),
    defaultDashboardPreferences
  );
  assert.deepEqual(
    readDashboardPreferences(
      dashboardPreferencesKey('user-a', { ...scope, organizationId: 'org-b' }),
      storage
    ),
    defaultDashboardPreferences
  );
  assert.equal(entries.size, 2);
  assert.equal(
    entries.get(key!),
    '{"upcomingDays":14,"pastDueDays":"all","expirationDays":60,"noteReviewSource":"referral"}'
  );
});

test('writing preferences leaves unrelated storage keys such as the calendar view untouched', () => {
  const calendarPreferences = {
    'caretogether:dashboardCalendarView': 'agenda',
    'caretogether:dashboardCalendarEventTypeFilters': '[]',
  };
  const entries = new Map(Object.entries(calendarPreferences));
  const storage = {
    getItem: (name: string) => entries.get(name) ?? null,
    setItem: (name: string, value: string) => {
      entries.set(name, value);
    },
  };
  writeDashboardPreferences(
    key,
    { ...defaultDashboardPreferences, upcomingDays: 7, tab: 'dueSoon' },
    storage
  );
  writeDashboardPreferences(
    key,
    { ...readDashboardPreferences(key, storage), pastDueDays: 7 },
    storage
  );
  assert.deepEqual(
    [...entries.keys()].sort(),
    [key!, ...Object.keys(calendarPreferences)].sort()
  );
  for (const [name, value] of Object.entries(calendarPreferences)) {
    assert.equal(entries.get(name), value);
  }
});

test('handles denied storage and skips persistence without a complete scope', () => {
  const denied = {
    getItem: () => {
      throw new Error('denied');
    },
    setItem: () => {
      throw new Error('denied');
    },
  };
  assert.deepEqual(
    readDashboardPreferences(key, denied),
    defaultDashboardPreferences
  );
  assert.doesNotThrow(() =>
    writeDashboardPreferences(key, defaultDashboardPreferences, denied)
  );
  assert.equal(dashboardPreferencesKey(undefined, scope), null);
  assert.equal(dashboardPreferencesKey('user-a', null), null);
  let accesses = 0;
  assert.deepEqual(
    readDashboardPreferences(null, {
      getItem: () => {
        accesses += 1;
        return null;
      },
    }),
    defaultDashboardPreferences
  );
  writeDashboardPreferences(null, defaultDashboardPreferences, {
    setItem: () => {
      accesses += 1;
    },
  });
  assert.equal(accesses, 0);
});

test('restores the saved tab and falls back to Past due when it is missing or invalid', () => {
  assert.equal(selectedDashboardTab(defaultDashboardPreferences), 'pastDue');
  for (const tab of dashboardTabs) {
    const preferences = readDashboardPreferences(key, {
      getItem: () => JSON.stringify({ upcomingDays: 14, tab }),
    });
    assert.deepEqual(preferences, {
      upcomingDays: 14,
      pastDueDays: 'all',
      expirationDays: 30,
      noteReviewSource: 'all',
      tab,
    });
    assert.equal(selectedDashboardTab(preferences), tab);
  }
  for (const stored of [
    '{"upcomingDays":14}',
    '{"upcomingDays":14,"tab":"calendar"}',
    '{"upcomingDays":14,"tab":"PastDue"}',
    '{"upcomingDays":14,"tab":null}',
    '{"upcomingDays":14,"tab":["notes"]}',
  ]) {
    const preferences = readDashboardPreferences(key, {
      getItem: () => stored,
    });
    assert.deepEqual(preferences, {
      upcomingDays: 14,
      pastDueDays: 'all',
      expirationDays: 30,
      noteReviewSource: 'all',
    });
    assert.equal(selectedDashboardTab(preferences), 'pastDue');
  }
});

test('keeps the saved tab when other preferences change and keeps them when the tab changes', () => {
  const entries = new Map<string, string>();
  const storage = {
    getItem: (name: string) => entries.get(name) ?? null,
    setItem: (name: string, value: string) => {
      entries.set(name, value);
    },
  };
  writeDashboardPreferences(
    key,
    { ...defaultDashboardPreferences, pastDueDays: 7, tab: 'expiring' },
    storage
  );
  const restored = readDashboardPreferences(key, storage);
  writeDashboardPreferences(key, { ...restored, upcomingDays: 60 }, storage);
  assert.deepEqual(readDashboardPreferences(key, storage), {
    upcomingDays: 60,
    pastDueDays: 7,
    expirationDays: 30,
    noteReviewSource: 'all',
    tab: 'expiring',
  });
  writeDashboardPreferences(
    key,
    { ...readDashboardPreferences(key, storage), tab: 'notes' },
    storage
  );
  assert.deepEqual(readDashboardPreferences(key, storage), {
    upcomingDays: 60,
    pastDueDays: 7,
    expirationDays: 30,
    noteReviewSource: 'all',
    tab: 'notes',
  });
});

test('restores grouping Past due by family and treats a missing or invalid value as not grouped', () => {
  assert.equal(pastDueGroupedByFamily(defaultDashboardPreferences), false);
  for (const groupPastDueByFamily of [true, false]) {
    const preferences = readDashboardPreferences(key, {
      getItem: () => JSON.stringify({ pastDueDays: 7, groupPastDueByFamily }),
    });
    assert.deepEqual(preferences, {
      upcomingDays: 30,
      pastDueDays: 7,
      expirationDays: 30,
      noteReviewSource: 'all',
      groupPastDueByFamily,
    });
    assert.equal(pastDueGroupedByFamily(preferences), groupPastDueByFamily);
  }
  for (const stored of [
    '{"pastDueDays":7}',
    '{"pastDueDays":7,"groupPastDueByFamily":"true"}',
    '{"pastDueDays":7,"groupPastDueByFamily":1}',
    '{"pastDueDays":7,"groupPastDueByFamily":null}',
    '{"pastDueDays":7,"groupPastDueByFamily":[true]}',
  ]) {
    const preferences = readDashboardPreferences(key, {
      getItem: () => stored,
    });
    assert.deepEqual(preferences, {
      upcomingDays: 30,
      pastDueDays: 7,
      expirationDays: 30,
      noteReviewSource: 'all',
    });
    assert.equal(pastDueGroupedByFamily(preferences), false);
  }
});

test('keeps grouping by family when other preferences change and keeps them when grouping changes', () => {
  const entries = new Map<string, string>();
  const storage = {
    getItem: (name: string) => entries.get(name) ?? null,
    setItem: (name: string, value: string) => {
      entries.set(name, value);
    },
  };
  writeDashboardPreferences(
    key,
    {
      ...defaultDashboardPreferences,
      tab: 'pastDue',
      groupPastDueByFamily: true,
    },
    storage
  );
  writeDashboardPreferences(
    key,
    { ...readDashboardPreferences(key, storage), pastDueDays: 30 },
    storage
  );
  const grouped = readDashboardPreferences(key, storage);
  assert.deepEqual(grouped, {
    upcomingDays: 30,
    pastDueDays: 30,
    expirationDays: 30,
    noteReviewSource: 'all',
    tab: 'pastDue',
    groupPastDueByFamily: true,
  });
  assert.equal(pastDueGroupedByFamily(grouped), true);
  writeDashboardPreferences(
    key,
    { ...readDashboardPreferences(key, storage), groupPastDueByFamily: false },
    storage
  );
  assert.deepEqual(readDashboardPreferences(key, storage), {
    upcomingDays: 30,
    pastDueDays: 30,
    expirationDays: 30,
    noteReviewSource: 'all',
    tab: 'pastDue',
    groupPastDueByFamily: false,
  });
  writeDashboardPreferences(
    key,
    { ...readDashboardPreferences(key, storage), upcomingDays: 60 },
    storage
  );
  const restored = readDashboardPreferences(key, storage);
  assert.deepEqual(restored, {
    upcomingDays: 60,
    pastDueDays: 30,
    expirationDays: 30,
    noteReviewSource: 'all',
    tab: 'pastDue',
    groupPastDueByFamily: false,
  });
  assert.equal(pastDueGroupedByFamily(restored), false);
});
