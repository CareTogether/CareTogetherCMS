import { Chip, Stack, Typography } from '@mui/material';
import type {
  GridColDef,
  GridListViewColDef,
  GridSortModel,
} from '@mui/x-data-grid-premium';
import { useFeatureFlagEnabled } from 'posthog-js/react';
import { useMemo } from 'react';
import {
  FAMILY_SCREEN_V2_EARLY_ACCESS_FEATURE_FLAG,
  ORGANIZATION_APPROVALS_FEATURE_FLAG,
} from '../featureFlags';
import { useAppNavigate } from '../Hooks/useAppNavigate';
import {
  useCommunityLookup,
  useFamilyLookup,
  usePersonAndFamilyLookup,
} from '../Model/DirectoryModel';
import {
  CellText,
  DashboardChip,
  DashboardGridListItem,
  DashboardListDetails,
  DashboardNextDaysSelect,
  DashboardRowSnoozeAction,
  DateCaption,
  type DashboardRowSnoozeActions,
} from './DashboardGridParts';
import { DashboardWorkGrid } from './DashboardWorkGrid';
import {
  calendarDateColumn,
  returnsColumn,
  snoozeActionColumn,
} from './dashboardGridColumns';
import {
  expiringGridRows,
  expiryLabel,
  type ExpiringGridRow,
  type ExpiryStatus,
} from './dashboardGridRows';
import { expirationPanel } from './dashboardPanels';
import { openDashboardApproval } from './dashboardWorkNavigation';
import { useDashboardGridSnooze } from './useDashboardGridSnooze';
import type { DashboardWork } from './useDashboardWork';

const activeHiddenFields = ['wakeAt'];
const snoozedHiddenFields: string[] = [];
const defaultSortModel: GridSortModel = [
  { field: 'daysUntilExpiry', sort: 'asc' },
];
const snoozeMessages = {
  snoozed: 'Approval work snoozed.',
  returned: 'Approval work returned to the dashboard.',
};
const kindLabels: Record<ExpiringGridRow['kind'], string> = {
  approval: 'Approval',
  requirement: 'Requirement',
};
const statusLabels: Record<ExpiryStatus, string> = {
  expiring: 'Expiring',
  expired: 'Expired',
};

function relatedRequirementsLabel(count: number) {
  return `+${count} related ${count === 1 ? 'requirement' : 'requirements'}`;
}

function StatusChip({ status }: { status: ExpiryStatus }) {
  return (
    <DashboardChip
      label={<span className="ph-unmask">{statusLabels[status]}</span>}
      tone={status === 'expired' ? 'error' : 'warning'}
    />
  );
}

function KindChip({ kind }: { kind: ExpiringGridRow['kind'] }) {
  return (
    <Chip
      size="small"
      variant="outlined"
      label={<span className="ph-unmask">{kindLabels[kind]}</span>}
    />
  );
}

function ExpiryNote({
  row,
  noWrap = false,
}: {
  row: ExpiringGridRow;
  noWrap?: boolean;
}) {
  if (row.relatedRequirementCount > 0) {
    return (
      <Typography
        className="ph-unmask"
        variant="caption"
        color="text.secondary"
        noWrap={noWrap}
      >
        {relatedRequirementsLabel(row.relatedRequirementCount)}
      </Typography>
    );
  }
  if (!row.affectedRoles.length) return null;

  return (
    <Typography variant="caption" color="text.secondary" noWrap={noWrap}>
      <span className="ph-unmask">Needed for</span>{' '}
      {row.affectedRoles.join(' · ')}
    </Typography>
  );
}

function expiringColumns(
  actions: DashboardRowSnoozeActions
): GridColDef<ExpiringGridRow>[] {
  return [
    {
      field: 'name',
      headerName: 'Name',
      flex: 1.2,
      minWidth: 220,
      renderCell: ({ row }) => (
        <Stack sx={{ height: '100%', minWidth: 0, justifyContent: 'center' }}>
          <CellText>{row.name}</CellText>
          <ExpiryNote row={row} noWrap />
        </Stack>
      ),
    },
    {
      field: 'subject',
      headerName: 'Subject',
      flex: 1,
      minWidth: 180,
      renderCell: ({ value }) => <CellText>{value}</CellText>,
    },
    {
      field: 'kind',
      headerName: 'Type',
      width: 140,
      valueGetter: (_value, row) => kindLabels[row.kind],
      renderCell: ({ row }) => <KindChip kind={row.kind} />,
    },
    {
      field: 'status',
      headerName: 'Status',
      width: 130,
      valueGetter: (_value, row) => statusLabels[row.status],
      renderCell: ({ row }) => <StatusChip status={row.status} />,
    },
    calendarDateColumn<ExpiringGridRow>(
      'expirationDate',
      'Expires',
      (row) => row.expirationDate
    ),
    {
      field: 'daysUntilExpiry',
      headerName: 'Expires in',
      type: 'number',
      minWidth: 170,
      align: 'left',
      headerAlign: 'left',
      valueFormatter: (_value, row) =>
        expiryLabel(row.daysUntilExpiry, row.status),
      renderCell: ({ formattedValue }) => <CellText>{formattedValue}</CellText>,
    },
    returnsColumn<ExpiringGridRow>(),
    snoozeActionColumn<ExpiringGridRow>(actions, (row) => row.name),
  ];
}

function expiringListColumn(
  actions: DashboardRowSnoozeActions
): GridListViewColDef<ExpiringGridRow> {
  return {
    field: 'expiringListItem',
    renderCell: ({ row }) => (
      <DashboardGridListItem
        title={row.name}
        details={
          <>
            <DashboardListDetails>{row.subject}</DashboardListDetails>
            <ExpiryNote row={row} />
          </>
        }
        meta={
          <>
            <StatusChip status={row.status} />
            <KindChip kind={row.kind} />
            <DateCaption
              label={row.status === 'expired' ? 'Expired on' : 'Expires on'}
              date={row.expirationDate}
            />
          </>
        }
        wakeAt={row.wakeAt}
        action={
          <DashboardRowSnoozeAction
            title={row.name}
            snoozeToken={row.snoozeToken}
            wakeAt={row.wakeAt}
            actions={actions}
          />
        }
      />
    ),
  };
}

function expiringEmptyState(snoozedCount: number) {
  if (snoozedCount > 0) {
    return {
      title: 'No active approval work in this view',
      message: 'Snoozed approval work is under Show snoozed.',
    };
  }

  return {
    title: expirationPanel.emptyTitle,
    message: expirationPanel.emptyMessage,
  };
}

export function DashboardExpiringGrid({ work }: { work: DashboardWork }) {
  const {
    approvals,
    evaluationTime,
    preferences,
    updatePreferences,
    snoozeScope,
    refreshSnoozes,
  } = work;
  const familyLookup = useFamilyLookup();
  const personLookup = usePersonAndFamilyLookup();
  const communityLookup = useCommunityLookup();
  const navigate = useAppNavigate();
  const familyV2 =
    useFeatureFlagEnabled(FAMILY_SCREEN_V2_EARLY_ACCESS_FEATURE_FLAG) === true;
  const organizationApprovals =
    useFeatureFlagEnabled(ORGANIZATION_APPROVALS_FEATURE_FLAG) === true;

  const lookups = useMemo(
    () => ({
      family: familyLookup,
      person: personLookup,
      community: communityLookup,
    }),
    [familyLookup, personLookup, communityLookup]
  );
  const today = evaluationTime.toISOString().slice(0, 10);
  const activeRows = useMemo(
    () => expiringGridRows(approvals.work, today, lookups),
    [approvals.work, today, lookups]
  );
  const snoozedRows = useMemo(
    () =>
      expiringGridRows(approvals.snoozedWork, today, lookups, approvals.wakeAt),
    [approvals.snoozedWork, approvals.wakeAt, today, lookups]
  );

  const { showingSnoozed, actions, snoozedToggle, overlays } =
    useDashboardGridSnooze({
      activeRows,
      snoozedCount: snoozedRows.length,
      snoozeScope,
      refreshSnoozes,
      messages: snoozeMessages,
    });
  const columns = useMemo(() => expiringColumns(actions), [actions]);
  const listViewColumn = useMemo(() => expiringListColumn(actions), [actions]);

  return (
    <>
      <DashboardWorkGrid
        namespace="dashboardExpiring"
        label={
          showingSnoozed
            ? 'Snoozed expiring approvals and requirements'
            : 'Expiring approvals and requirements'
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
              label="Expiring approvals and requirements time frame"
              value={preferences.expirationDays}
              onChange={(expirationDays) =>
                updatePreferences({ expirationDays })
              }
            />
            {snoozedToggle}
          </>
        }
        emptyState={expiringEmptyState(snoozedRows.length)}
        onOpenRow={(row) =>
          openDashboardApproval(
            navigate,
            row.target,
            {
              kind: row.kind === 'approval' ? 'role' : 'requirement',
              name: row.name,
            },
            { familyV2, organizationApprovals }
          )
        }
      />
      {overlays}
    </>
  );
}
