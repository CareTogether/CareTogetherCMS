import {
  Button,
  MenuItem,
  Select,
  Stack,
  ToggleButton,
  Typography,
  useMediaQuery,
  useTheme,
} from '@mui/material';
import type {
  GridColDef,
  GridListViewColDef,
  GridLocaleText,
  GridSortModel,
} from '@mui/x-data-grid-premium';
import { useFeatureFlagEnabled } from 'posthog-js/react';
import { useEffect, useMemo } from 'react';
import { FAMILY_SCREEN_V2_EARLY_ACCESS_FEATURE_FLAG } from '../featureFlags';
import { useAppNavigate } from '../Hooks/useAppNavigate';
import {
  useFamilyLookup,
  usePersonAndFamilyLookup,
} from '../Model/DirectoryModel';
import {
  DashboardChip,
  RequirementListItem,
  type DashboardChipTone,
  type DashboardRowSnoozeActions,
} from './DashboardGridParts';
import {
  DashboardWorkGrid,
  type DashboardGridGrouping,
} from './DashboardWorkGrid';
import {
  setPastDueGroupingPersonProperty,
  trackPastDueGroupingChanged,
} from './dashboardAnalytics';
import {
  requirementColumns,
  returnsColumn,
  snoozeActionColumn,
} from './dashboardGridColumns';
import {
  overdueLabel,
  overdueSeverity,
  pastDueGridRows,
  type OverdueSeverity,
  type PastDueGridRow,
} from './dashboardGridRows';
import {
  pastDueGroupedByFamily,
  requirementWindowDays,
  type DashboardPreferences,
} from './dashboardPreferences';
import { openDashboardArrangement } from './dashboardWorkNavigation';
import { useDashboardGridSnooze } from './useDashboardGridSnooze';
import type { DashboardWork } from './useDashboardWork';

const activeHiddenFields = ['wakeAt'];
const snoozedHiddenFields: string[] = [];
const defaultSortModel: GridSortModel = [
  { field: 'daysOverdue', sort: 'desc' },
];
const snoozeMessages = {
  snoozed: 'Requirement snoozed.',
  returned: 'Requirement returned to the dashboard.',
};
const severityTones: Record<OverdueSeverity, DashboardChipTone> = {
  critical: 'critical',
  warning: 'warning',
  normal: 'neutral',
};

function OverdueChip({ days }: { days: number }) {
  return (
    <DashboardChip
      label={overdueLabel(days)}
      tone={severityTones[overdueSeverity(days)]}
    />
  );
}

function pastDueColumns(
  actions: DashboardRowSnoozeActions
): GridColDef<PastDueGridRow>[] {
  return [
    ...requirementColumns<PastDueGridRow>(),
    {
      field: 'daysOverdue',
      headerName: 'Overdue',
      type: 'number',
      width: 120,
      align: 'left',
      headerAlign: 'left',
      valueFormatter: (value) => overdueLabel(value),
      renderCell: ({ value }) =>
        typeof value === 'number' && <OverdueChip days={value} />,
    },
    returnsColumn<PastDueGridRow>(),
    snoozeActionColumn<PastDueGridRow>(actions, (row) => row.requirementName),
  ];
}

function pastDueListColumn(
  actions: DashboardRowSnoozeActions
): GridListViewColDef<PastDueGridRow> {
  return {
    field: 'pastDueListItem',
    renderCell: ({ row }) => (
      <RequirementListItem
        row={row}
        chip={<OverdueChip days={row.daysOverdue} />}
        actions={actions}
      />
    ),
  };
}

const familyGroupingText: Partial<GridLocaleText> = {
  paginationRowsPerPage: 'Families per page:',
  paginationDisplayedRows: ({ from, to, count }) =>
    `${from}–${to} of ${count} families`,
  aggregationFunctionLabelMax: 'oldest',
  treeDataExpand: 'Show requirements',
  treeDataCollapse: 'Hide requirements',
};

function pastDueFamilyGrouping(
  rows: readonly PastDueGridRow[]
): DashboardGridGrouping<PastDueGridRow> {
  const familyNames = new Map(
    rows.map(({ familyId, familyName }) => [familyId, familyName] as const)
  );
  return {
    field: 'familyName',
    groupingColDef: {
      headerName: 'Family',
      flex: 1,
      minWidth: 200,
      sortable: false,
      filterable: false,
      valueFormatter: (value) => familyNames.get(String(value)) ?? '',
    },
    aggregationModel: { daysOverdue: 'max' },
    groupCount: familyNames.size,
    localeText: familyGroupingText,
  };
}

function pastDueEmptyState(
  snoozedCount: number,
  olderCount: number,
  pastDueDays: DashboardPreferences['pastDueDays']
) {
  if (snoozedCount > 0) {
    return {
      title: 'No active requirements in this view',
      message: 'Snoozed requirements are under Show snoozed.',
    };
  }

  return {
    title:
      olderCount > 0 ? 'No overdue work in this window' : 'No overdue work',
    message:
      pastDueDays === 'all'
        ? 'No past-due requirements.'
        : `No past-due requirements in the last ${pastDueDays} days.`,
  };
}

function olderRequirementsMessage(count: number) {
  return count === 1
    ? "1 older requirement isn't shown."
    : `${count} older requirements aren't shown.`;
}

export function DashboardPastDueGrid({ work }: { work: DashboardWork }) {
  const {
    requirements,
    today,
    preferences,
    updatePreferences,
    snoozeScope,
    refreshSnoozes,
  } = work;
  const theme = useTheme();
  const isPhone = useMediaQuery(theme.breakpoints.down('sm'));
  const familyLookup = useFamilyLookup();
  const personLookup = usePersonAndFamilyLookup();
  const navigate = useAppNavigate();
  const familyV2 =
    useFeatureFlagEnabled(FAMILY_SCREEN_V2_EARLY_ACCESS_FEATURE_FLAG) === true;

  const lookups = useMemo(
    () => ({ family: familyLookup, person: personLookup }),
    [familyLookup, personLookup]
  );
  const activeRows = useMemo(
    () => pastDueGridRows(requirements.pastDue, today, lookups),
    [requirements.pastDue, today, lookups]
  );
  const snoozedRows = useMemo(
    () =>
      pastDueGridRows(
        requirements.snoozed.pastDue,
        today,
        lookups,
        requirements.wakeAt
      ),
    [requirements.snoozed.pastDue, requirements.wakeAt, today, lookups]
  );
  const familyGrouping = useMemo(
    () => pastDueFamilyGrouping(activeRows),
    [activeRows]
  );

  const { showingSnoozed, actions, snoozedToggle, overlays } =
    useDashboardGridSnooze({
      activeRows,
      snoozedCount: snoozedRows.length,
      snoozeScope,
      refreshSnoozes,
      messages: snoozeMessages,
    });
  const columns = useMemo(() => pastDueColumns(actions), [actions]);
  const listViewColumn = useMemo(() => pastDueListColumn(actions), [actions]);
  const canGroup = !isPhone && !showingSnoozed;
  const groupedByFamily = pastDueGroupedByFamily(preferences);

  useEffect(() => {
    if (isPhone) {
      return;
    }

    setPastDueGroupingPersonProperty(groupedByFamily);
  }, [isPhone, groupedByFamily]);

  const toolbarExtras = (
    <>
      <Select
        size="small"
        value={preferences.pastDueDays}
        className="ph-unmask"
        inputProps={{ 'aria-label': 'Past-due requirements time frame' }}
        sx={{ minHeight: { xs: 44, sm: 'auto' } }}
        onChange={({ target: { value } }) => {
          if (value === 'all') {
            updatePreferences({ pastDueDays: 'all' });
            return;
          }
          const pastDueDays = requirementWindowDays.find(
            (days) => String(days) === String(value)
          );
          if (pastDueDays) updatePreferences({ pastDueDays });
        }}
      >
        <MenuItem value="all" className="ph-unmask">
          All past due
        </MenuItem>
        {requirementWindowDays.map((days) => (
          <MenuItem key={days} value={days} className="ph-unmask">
            Last {days} days
          </MenuItem>
        ))}
      </Select>
      {canGroup && (
        <ToggleButton
          value="family"
          size="small"
          selected={groupedByFamily}
          onChange={() => {
            updatePreferences({ groupPastDueByFamily: !groupedByFamily });
            trackPastDueGroupingChanged(!groupedByFamily);
          }}
          sx={{ textTransform: 'none' }}
        >
          <span className="ph-unmask">Group by family</span>
        </ToggleButton>
      )}
      {snoozedToggle}
    </>
  );

  const olderCount = showingSnoozed ? 0 : requirements.olderPastDueCount;

  return (
    <>
      <Stack
        direction="row"
        spacing={1}
        useFlexGap
        sx={{
          mb: olderCount > 0 ? 1 : 0,
          alignItems: 'center',
          flexWrap: 'wrap',
        }}
      >
        <Typography
          role="status"
          className="ph-unmask"
          variant="body2"
          color="text.secondary"
        >
          {olderCount > 0 && olderRequirementsMessage(olderCount)}
        </Typography>
        {olderCount > 0 && (
          <Button
            size="small"
            onClick={() => updatePreferences({ pastDueDays: 'all' })}
          >
            <span className="ph-unmask">Show all</span>
          </Button>
        )}
      </Stack>
      <DashboardWorkGrid
        namespace="dashboardPastDue"
        label={
          showingSnoozed
            ? 'Snoozed past-due requirements'
            : 'Past-due requirements'
        }
        rows={showingSnoozed ? snoozedRows : activeRows}
        columns={columns}
        listViewColumn={listViewColumn}
        defaultSortModel={defaultSortModel}
        hiddenFields={showingSnoozed ? snoozedHiddenFields : activeHiddenFields}
        showingSnoozed={showingSnoozed}
        grouping={canGroup && groupedByFamily ? familyGrouping : undefined}
        toolbarExtras={toolbarExtras}
        emptyState={pastDueEmptyState(
          snoozedRows.length,
          requirements.olderPastDueCount,
          preferences.pastDueDays
        )}
        onOpenRow={(row) =>
          openDashboardArrangement(navigate, row.item, familyV2)
        }
      />
      {overlays}
    </>
  );
}
