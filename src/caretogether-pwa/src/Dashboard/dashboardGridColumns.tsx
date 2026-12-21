import type { GridColDef, GridValidRowModel } from '@mui/x-data-grid-premium';
import { formatUtcDateOnly } from '../Utilities/dateUtils';
import {
  CalendarDate,
  CellText,
  DashboardRowSnoozeAction,
  MatchCount,
  ReturnTime,
  type DashboardRowSnoozeActions,
} from './DashboardGridParts';
import {
  calendarDateValue,
  type RequirementGridRow,
} from './dashboardGridRows';

type SnoozableRow = GridValidRowModel & {
  snoozeToken: string | undefined;
  wakeAt: number | undefined;
};

export function calendarDateColumn<R extends GridValidRowModel>(
  field: string,
  headerName: string,
  dateOf: (row: R) => string | undefined
): GridColDef<R> {
  return {
    field,
    headerName,
    type: 'date',
    width: 120,
    valueGetter: (_value, row) => {
      const date = dateOf(row);
      return date === undefined ? null : calendarDateValue(date);
    },
    valueFormatter: (_value, row) => {
      const date = dateOf(row);
      return date === undefined ? '' : formatUtcDateOnly(new Date(date));
    },
    renderCell: ({ row }) => {
      const date = dateOf(row);
      if (date === undefined) return null;

      return (
        <CellText>
          <CalendarDate date={date} />
        </CellText>
      );
    },
  };
}

export function requirementColumns<
  R extends GridValidRowModel & RequirementGridRow,
>(): GridColDef<R>[] {
  return [
    {
      field: 'requirementName',
      headerName: 'Requirement',
      flex: 1.2,
      minWidth: 200,
      renderCell: ({ row }) => (
        <CellText>
          {row.requirementName}
          <MatchCount count={row.count} />
        </CellText>
      ),
    },
    {
      field: 'familyName',
      headerName: 'Family',
      flex: 1,
      minWidth: 160,
      groupingValueGetter: (_value, row) => row.familyId,
      renderCell: ({ formattedValue }) => <CellText>{formattedValue}</CellText>,
    },
    {
      field: 'arrangementType',
      headerName: 'Arrangement',
      flex: 1,
      minWidth: 150,
      renderCell: ({ value }) => <CellText>{value}</CellText>,
    },
    {
      field: 'assignee',
      headerName: 'Assigned to',
      flex: 1,
      minWidth: 180,
      renderCell: ({ value }) => <CellText>{value}</CellText>,
    },
    calendarDateColumn<R>(
      'occurrenceDate',
      'Due',
      (row) => row.occurrenceDate
    ),
  ];
}

export function returnsColumn<R extends SnoozableRow>(): GridColDef<R> {
  return {
    field: 'wakeAt',
    headerName: 'Returns',
    type: 'dateTime',
    minWidth: 190,
    valueGetter: (_value, row) =>
      row.wakeAt === undefined ? null : new Date(row.wakeAt),
    renderCell: ({ row }) =>
      row.wakeAt !== undefined && (
        <CellText>
          <ReturnTime wakeAt={row.wakeAt} />
        </CellText>
      ),
  };
}

export function snoozeActionColumn<R extends SnoozableRow>(
  actions: DashboardRowSnoozeActions,
  titleOf: (row: R) => string
): GridColDef<R> {
  return {
    field: 'actions',
    headerName: 'Actions',
    width: 120,
    align: 'right',
    headerAlign: 'right',
    sortable: false,
    filterable: false,
    hideable: false,
    disableColumnMenu: true,
    getApplyQuickFilterFn: () => null,
    renderCell: ({ row }) => (
      <DashboardRowSnoozeAction
        title={titleOf(row)}
        snoozeToken={row.snoozeToken}
        wakeAt={row.wakeAt}
        actions={actions}
      />
    ),
  };
}
