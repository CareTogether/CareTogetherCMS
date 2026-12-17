import { Typography } from '@mui/material';
import type {
  GridColDef,
  GridListViewColDef,
  GridSortModel,
} from '@mui/x-data-grid-premium';
import { useFeatureFlagEnabled } from 'posthog-js/react';
import { useMemo } from 'react';
import { FAMILY_SCREEN_V2_EARLY_ACCESS_FEATURE_FLAG } from '../featureFlags';
import { useAppNavigate } from '../Hooks/useAppNavigate';
import {
  useFamilyLookup,
  usePersonAndFamilyLookup,
} from '../Model/DirectoryModel';
import {
  DashboardChip,
  DashboardNextDaysSelect,
  RequirementListItem,
  type DashboardRowSnoozeActions,
} from './DashboardGridParts';
import { DashboardWorkGrid } from './DashboardWorkGrid';
import {
  requirementColumns,
  returnsColumn,
  snoozeActionColumn,
} from './dashboardGridColumns';
import { dueSoonGridRows, type DueSoonGridRow } from './dashboardGridRows';
import type { RequirementWindowDays } from './dashboardPreferences';
import { openDashboardArrangement } from './dashboardWorkNavigation';
import { useDashboardGridSnooze } from './useDashboardGridSnooze';
import type { DashboardWork } from './useDashboardWork';

const activeHiddenFields = ['wakeAt'];
const snoozedHiddenFields: string[] = [];
const defaultSortModel: GridSortModel = [
  { field: 'daysUntilDue', sort: 'asc' },
];
const snoozeMessages = {
  snoozed: 'Requirement snoozed.',
  returned: 'Requirement returned to the dashboard.',
};

function DueInChip({ row }: { row: DueSoonGridRow }) {
  return (
    <DashboardChip
      label={row.dueLabel}
      tone={row.dueSoon ? 'warning' : 'neutral'}
    />
  );
}

function dueSoonColumns(
  actions: DashboardRowSnoozeActions
): GridColDef<DueSoonGridRow>[] {
  return [
    ...requirementColumns<DueSoonGridRow>(),
    {
      field: 'daysUntilDue',
      headerName: 'Due in',
      type: 'number',
      width: 150,
      align: 'left',
      headerAlign: 'left',
      valueFormatter: (_value, row) => row.dueLabel,
      renderCell: ({ row }) => <DueInChip row={row} />,
    },
    returnsColumn<DueSoonGridRow>(),
    snoozeActionColumn<DueSoonGridRow>(actions, (row) => row.requirementName),
  ];
}

function dueSoonListColumn(
  actions: DashboardRowSnoozeActions
): GridListViewColDef<DueSoonGridRow> {
  return {
    field: 'dueSoonListItem',
    renderCell: ({ row }) => (
      <RequirementListItem
        row={row}
        chip={<DueInChip row={row} />}
        actions={actions}
      />
    ),
  };
}

function dueSoonEmptyState(
  snoozedCount: number,
  hasUpcomingWork: boolean,
  upcomingDays: RequirementWindowDays
) {
  if (snoozedCount > 0) {
    return {
      title: 'No active requirements in this view',
      message: 'Snoozed requirements are under Show snoozed.',
    };
  }

  return {
    title: hasUpcomingWork ? 'Nothing due in this window' : 'No upcoming work',
    message: `No upcoming requirements in the next ${upcomingDays} days.`,
  };
}

export function DashboardDueSoonGrid({ work }: { work: DashboardWork }) {
  const {
    requirements,
    today,
    preferences,
    updatePreferences,
    snoozeScope,
    refreshSnoozes,
  } = work;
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
    () => dueSoonGridRows(requirements.upcoming, today, lookups),
    [requirements.upcoming, today, lookups]
  );
  const snoozedRows = useMemo(
    () =>
      dueSoonGridRows(
        requirements.snoozed.upcoming,
        today,
        lookups,
        requirements.wakeAt
      ),
    [requirements.snoozed.upcoming, requirements.wakeAt, today, lookups]
  );

  const { showingSnoozed, actions, snoozedToggle, overlays } =
    useDashboardGridSnooze({
      activeRows,
      snoozedCount: snoozedRows.length,
      snoozeScope,
      refreshSnoozes,
      messages: snoozeMessages,
    });
  const columns = useMemo(() => dueSoonColumns(actions), [actions]);
  const listViewColumn = useMemo(() => dueSoonListColumn(actions), [actions]);

  return (
    <>
      <DashboardWorkGrid
        namespace="dashboardDueSoon"
        label={
          showingSnoozed
            ? 'Snoozed upcoming requirements'
            : 'Upcoming requirements'
        }
        rows={showingSnoozed ? snoozedRows : activeRows}
        columns={columns}
        listViewColumn={listViewColumn}
        defaultSortModel={defaultSortModel}
        hiddenFields={showingSnoozed ? snoozedHiddenFields : activeHiddenFields}
        showingSnoozed={showingSnoozed}
        toolbarExtras={
          <>
            <DashboardNextDaysSelect
              label="Upcoming requirements time frame"
              value={preferences.upcomingDays}
              onChange={(upcomingDays) => updatePreferences({ upcomingDays })}
            />
            {snoozedToggle}
          </>
        }
        emptyState={dueSoonEmptyState(
          snoozedRows.length,
          requirements.hasUpcomingWork,
          preferences.upcomingDays
        )}
        onOpenRow={(row) =>
          openDashboardArrangement(navigate, row.item, familyV2)
        }
      />
      <Typography
        className="ph-unmask"
        variant="body2"
        color="text.secondary"
        sx={{ mt: 1 }}
      >
        Some recurring requirements show only the next occurrence.
      </Typography>
      {overlays}
    </>
  );
}
