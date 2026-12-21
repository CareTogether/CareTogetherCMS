import {
  Box,
  CircularProgress,
  Container,
  Stack,
  Tab,
  Tabs,
  Typography,
  useMediaQuery,
  useTheme,
} from '@mui/material';
import { alpha } from '@mui/material/styles';
import { visuallyHidden } from '@mui/utils';
import { Suspense, useState, type ReactNode } from 'react';
import { useAccountInfo } from '../Authentication/Auth';
import { v2Typography } from '../Families/v2Typography';
import { ResponsiveScreenTabs } from '../Generic/ResponsiveScreenTabs';
import { useSelectedLocationContext } from '../Model/Data';
import { useScreenTitle } from '../Shell/ShellScreenTitle';
import { DashboardDueSoonGrid } from './DashboardDueSoonGrid';
import { DashboardExpiringGrid } from './DashboardExpiringGrid';
import { DashboardNotesGrid } from './DashboardNotesGrid';
import { DashboardPastDueGrid } from './DashboardPastDueGrid';
import {
  dashboardPreferencesKey,
  dashboardTabs,
  readDashboardPreferences,
  selectedDashboardTab,
  writeDashboardPreferences,
  type DashboardTab,
} from './dashboardPreferences';
import type { DashboardTabCounts } from './dashboardWork';
import { useDashboardWork, type DashboardWork } from './useDashboardWork';

const tabLabels: Record<DashboardTab, string> = {
  pastDue: 'Past due',
  notes: 'Notes to review',
  dueSoon: 'Due soon',
  expiring: 'Expiring approvals',
};

const tabCountNouns: Record<DashboardTab, string> = {
  pastDue: 'requirement',
  notes: 'note',
  dueSoon: 'requirement',
  expiring: 'item',
};

function tabCountText(tab: DashboardTab, count: number) {
  return `${count} ${tabCountNouns[tab]}${count === 1 ? '' : 's'}`;
}

function sectionOptionLabel(tab: DashboardTab, count?: number) {
  if (count === undefined) return tabLabels[tab];

  return `${tabLabels[tab]} (${count})`;
}

const tabId = (tab: DashboardTab) => `dashboard-tab-${tab}`;
const panelId = (tab: DashboardTab) => `dashboard-tabpanel-${tab}`;
const sectionIdPrefix = 'dashboard';
const sectionSelectId = `${sectionIdPrefix}-section-select`;

function TabCount({ tab, count }: { tab: DashboardTab; count: number }) {
  const urgent = tab === 'pastDue' && count > 0;
  return (
    <Box
      component="span"
      sx={{
        display: 'inline-grid',
        placeItems: 'center',
        minWidth: 24,
        height: 22,
        px: 0.75,
        borderRadius: '999px',
        fontSize: '0.75rem',
        fontWeight: 600,
        lineHeight: 1,
        fontVariantNumeric: 'tabular-nums',
        color: urgent ? 'error.dark' : 'text.secondary',
        bgcolor: (theme) =>
          urgent
            ? alpha(theme.palette.error.main, 0.12)
            : theme.palette.action.hover,
      }}
    >
      {count}
    </Box>
  );
}

function DashboardTabLabel({
  tab,
  count,
}: {
  tab: DashboardTab;
  count?: number;
}) {
  const label = <span className="ph-unmask">{tabLabels[tab]}</span>;
  const hasCount = count !== undefined;

  return (
    <>
      <Stack
        component="span"
        direction="row"
        spacing={1}
        aria-hidden={hasCount || undefined}
        sx={{ alignItems: 'center' }}
      >
        {label}
        {hasCount && <TabCount tab={tab} count={count} />}
      </Stack>
      {hasCount && (
        <Box component="span" sx={visuallyHidden}>
          {label}, {tabCountText(tab, count)}
        </Box>
      )}
    </>
  );
}

function DashboardTabsView({
  selectedTab,
  counts,
  onChange,
  children,
}: {
  selectedTab: DashboardTab;
  counts?: DashboardTabCounts;
  onChange: (tab: DashboardTab) => void;
  children: ReactNode;
}) {
  const theme = useTheme();
  const isPhone = useMediaQuery(theme.breakpoints.down('sm'));

  return (
    <>
      {isPhone ? (
        <ResponsiveScreenTabs
          ariaLabel="Dashboard sections"
          idPrefix={sectionIdPrefix}
          selectLabel="Dashboard section"
          tabs={dashboardTabs.map((tab) => ({
            value: tab,
            desktopLabel: tabLabels[tab],
            mobileLabel: sectionOptionLabel(tab, counts?.[tab]),
          }))}
          selectedTab={selectedTab}
          isDesktop={false}
          onChange={onChange}
        />
      ) : (
        <Tabs
          value={selectedTab}
          onChange={(_, tab: DashboardTab) => onChange(tab)}
          aria-label="Dashboard sections"
          variant="scrollable"
          scrollButtons="auto"
          allowScrollButtonsMobile
          sx={{ borderBottom: 1, borderColor: 'divider' }}
        >
          {dashboardTabs.map((tab) => (
            <Tab
              key={tab}
              value={tab}
              id={tabId(tab)}
              aria-controls={panelId(tab)}
              label={<DashboardTabLabel tab={tab} count={counts?.[tab]} />}
            />
          ))}
        </Tabs>
      )}
      {dashboardTabs.map((tab) => (
        <Box
          key={tab}
          role={isPhone ? 'region' : 'tabpanel'}
          id={panelId(tab)}
          aria-labelledby={isPhone ? sectionSelectId : tabId(tab)}
          hidden={tab !== selectedTab}
          tabIndex={0}
          sx={{ pt: { xs: 0.5, sm: 2 } }}
        >
          {tab === selectedTab && children}
        </Box>
      ))}
    </>
  );
}

function DashboardTabsFallback({ storageKey }: { storageKey: string | null }) {
  const [selectedTab, setSelectedTab] = useState(() =>
    selectedDashboardTab(readDashboardPreferences(storageKey))
  );

  function selectTab(tab: DashboardTab) {
    setSelectedTab(tab);
    writeDashboardPreferences(storageKey, {
      ...readDashboardPreferences(storageKey),
      tab,
    });
  }

  return (
    <DashboardTabsView selectedTab={selectedTab} onChange={selectTab}>
      <Stack
        direction="row"
        spacing={1}
        role="status"
        sx={{ alignItems: 'center' }}
      >
        <CircularProgress size={16} aria-hidden />
        <Typography className="ph-unmask" variant="body2">
          Loading dashboard…
        </Typography>
      </Stack>
    </DashboardTabsView>
  );
}

function DashboardTabGrid({
  tab,
  work,
}: {
  tab: DashboardTab;
  work: DashboardWork;
}) {
  switch (tab) {
    case 'pastDue':
      return <DashboardPastDueGrid work={work} />;
    case 'dueSoon':
      return <DashboardDueSoonGrid work={work} />;
    case 'expiring':
      return <DashboardExpiringGrid work={work} />;
    case 'notes':
      return <DashboardNotesGrid work={work} />;
  }
}

function DashboardTabsContent({ storageKey }: { storageKey: string | null }) {
  const work = useDashboardWork(storageKey);
  const { preferences, updatePreferences, counts } = work;
  const selectedTab = selectedDashboardTab(preferences);

  return (
    <DashboardTabsView
      selectedTab={selectedTab}
      counts={counts}
      onChange={(tab) => updatePreferences({ tab })}
    >
      <DashboardTabGrid tab={selectedTab} work={work} />
    </DashboardTabsView>
  );
}

export function DashboardTabsScreen() {
  useScreenTitle('Dashboard');
  const storageKey = dashboardPreferencesKey(
    useAccountInfo()?.userId,
    useSelectedLocationContext()
  );

  return (
    <Container
      disableGutters
      maxWidth={false}
      sx={{ minWidth: 0, pt: 3, pb: 3 }}
    >
      <Stack component="header" spacing={0.5} sx={{ mb: 2.5 }}>
        <Typography
          className="ph-unmask"
          {...v2Typography.pageTitle}
          component="h1"
          sx={{
            fontWeight: 700,
            fontSize: { xs: 28, sm: 32 },
            lineHeight: 1.2,
          }}
        >
          Dashboard
        </Typography>
        <Typography
          className="ph-unmask"
          variant="body2"
          color="text.secondary"
        >
          Manage your priorities and stay on top of your responsibilities.
        </Typography>
      </Stack>
      <Suspense
        fallback={
          <DashboardTabsFallback key={storageKey} storageKey={storageKey} />
        }
      >
        <DashboardTabsContent key={storageKey} storageKey={storageKey} />
      </Suspense>
    </Container>
  );
}
