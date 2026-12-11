import ChevronRightIcon from '@mui/icons-material/ChevronRight';
import {
  Box,
  Chip,
  IconButton,
  MenuItem,
  Stack,
  TextField,
  ToggleButton,
  ToggleButtonGroup,
  Typography,
  useMediaQuery,
  useTheme,
} from '@mui/material';
import {
  type GridInitialState,
  type GridListViewColDef,
} from '@mui/x-data-grid-premium';
import { useCallback, useMemo, useState } from 'react';
import {
  assignmentsDefaultColumnVisibility,
  assignmentsInitialSortModel,
  buildVolunteerAssignmentsGridColumns,
  formatAssignmentDate,
} from './volunteerAssignmentsGridColumns';
import {
  assignmentBrowserStatusPresentation,
  assignmentPersonLabel,
  assignmentTypeLabel,
  type AssignmentBrowserRowV2,
} from './volunteerAssignmentViewModel';
import { v2DataGridStyles } from './v2DataGridStyles';
import { v2Typography } from './v2Typography';
import { usePersistedGridFilterModel } from '../Hooks/usePersistedGridFilterModel';
import { PersistedFilterDataGridPremium } from '../Generic/PersistedFilterDataGridPremium';

export type AssignmentView = 'list' | 'grid';

type VolunteerAssignmentsDataGridV2Props = {
  filterScopeId?: string;
  onRowClick: (row: AssignmentBrowserRowV2) => void;
  onViewOverrideChange: (view: AssignmentView) => void;
  rows: AssignmentBrowserRowV2[];
  viewOverride: AssignmentView | null;
};

const assignmentsGridInitialState: GridInitialState = {
  columns: {
    columnVisibilityModel: assignmentsDefaultColumnVisibility,
  },
};

function clearActiveGridElement() {
  const activeElement = document.activeElement;

  if (!(activeElement instanceof HTMLElement)) return;

  activeElement.blur();
}

export function VolunteerAssignmentsDataGridV2({
  filterScopeId,
  onRowClick,
  onViewOverrideChange,
  rows,
  viewOverride,
}: VolunteerAssignmentsDataGridV2Props) {
  const theme = useTheme();
  const isDesktop = useMediaQuery(theme.breakpoints.up('sm'));
  const view = viewOverride ?? (isDesktop ? 'grid' : 'list');
  const listView = view === 'list';
  const [sortModel, setSortModel] = useState(assignmentsInitialSortModel);
  const columns = useMemo(
    () => buildVolunteerAssignmentsGridColumns(rows),
    [rows]
  );
  const { filterModel, filterModelRestored, onFilterModelChange } =
    usePersistedGridFilterModel({
      columns,
      entityId: filterScopeId,
      namespace: 'volunteerAssignments',
    });
  const openAssignment = useCallback(
    (row: AssignmentBrowserRowV2) => {
      if (!row.childFamilyId) return;

      onRowClick(row);
      clearActiveGridElement();
    },
    [onRowClick]
  );

  const listViewColumn = useMemo<GridListViewColDef<AssignmentBrowserRowV2>>(
    () => ({
      field: 'assignmentList',
      renderCell: ({ row, tabIndex }) => {
        const person = assignmentPersonLabel(row.personLabel);
        const status = assignmentBrowserStatusPresentation(row.status);
        const date = row.endedAtUtc
          ? `Ended ${formatAssignmentDate(row.endedAtUtc)}`
          : row.startedAtUtc &&
            `Started ${formatAssignmentDate(row.startedAtUtc)}`;

        return (
          <Stack
            direction="row"
            spacing={1}
            sx={{ alignItems: 'center', width: '100%', lineHeight: 'normal' }}
          >
            <Box sx={{ flex: 1, minWidth: 0 }}>
              <Typography
                {...v2Typography.browserCell}
                sx={{ fontWeight: 600 }}
                noWrap
              >
                {person}
              </Typography>
              <Typography {...v2Typography.browserSecondary} noWrap>
                {assignmentTypeLabel(row.arrangementType)}
              </Typography>
              {date && (
                <Typography {...v2Typography.browserSecondary} noWrap>
                  {date}
                </Typography>
              )}
            </Box>
            <Chip label={status.label} color={status.color} size="small" />
            {row.childFamilyId && (
              <IconButton
                aria-label={`Open family for ${person}`}
                tabIndex={tabIndex}
                onClick={(event) => {
                  event.stopPropagation();
                  openAssignment(row);
                }}
                sx={{ width: 44, height: 44 }}
              >
                <ChevronRightIcon />
              </IconButton>
            )}
          </Stack>
        );
      },
    }),
    [openAssignment]
  );
  const primarySort = sortModel[0];

  return (
    <Box sx={v2DataGridStyles(theme)}>
      <Stack
        direction="row"
        useFlexGap
        spacing={1}
        sx={{ flexWrap: 'wrap', alignItems: 'center', p: 1 }}
      >
        <ToggleButtonGroup
          aria-label="Assignment view"
          value={view}
          exclusive
          size="small"
          sx={{
            '& .MuiToggleButtonGroup-grouped': { minWidth: 44, minHeight: 44 },
          }}
        >
          <ToggleButton
            value="list"
            onClick={() => onViewOverrideChange('list')}
          >
            <span className="ph-unmask">List</span>
          </ToggleButton>
          <ToggleButton
            value="grid"
            onClick={() => onViewOverrideChange('grid')}
          >
            <span className="ph-unmask">Grid</span>
          </ToggleButton>
        </ToggleButtonGroup>
        {listView && (
          <TextField
            select
            size="small"
            id="volunteer-assignments-sort"
            label="Sort assignments"
            value={
              primarySort ? `${primarySort.field}:${primarySort.sort}` : ''
            }
            onChange={(event) => {
              const [field, sort] = event.target.value.split(':');
              setSortModel(
                sort === 'asc' || sort === 'desc' ? [{ field, sort }] : []
              );
            }}
            sx={{ minWidth: 175 }}
          >
            <MenuItem value="">Unsorted</MenuItem>
            {columns
              .filter(({ sortable }) => sortable !== false)
              .flatMap(({ field, headerName }) =>
                (['asc', 'desc'] as const).map((sort) => (
                  <MenuItem key={`${field}:${sort}`} value={`${field}:${sort}`}>
                    {headerName} ({sort === 'asc' ? 'ascending' : 'descending'})
                  </MenuItem>
                ))
              )}
          </TextField>
        )}
      </Stack>
      <PersistedFilterDataGridPremium
        showToolbar
        listView={listView}
        listViewColumn={listViewColumn}
        sortModel={sortModel}
        onSortModelChange={setSortModel}
        autoHeight
        disableAggregation
        disablePivoting
        disableRowGrouping
        rows={rows}
        columns={columns}
        filterModel={filterModel}
        filterModelRestored={filterModelRestored}
        scrollMemoryKey="volunteerAssignments"
        onFilterModelChange={onFilterModelChange}
        rowHeight={listView ? 76 : 56}
        columnHeaderHeight={42}
        disableRowSelectionOnClick
        hideFooter
        initialState={assignmentsGridInitialState}
        onRowClick={({ row }) => openAssignment(row)}
        onCellKeyDown={({ row }, event) => {
          if (
            listView &&
            event.key === 'Enter' &&
            event.target === event.currentTarget
          ) {
            openAssignment(row);
          }
        }}
        slotProps={
          listView
            ? {
                toolbar: {
                  csvOptions: {
                    fields: columns
                      .filter(
                        ({ disableExport, field }) =>
                          !disableExport &&
                          assignmentsDefaultColumnVisibility[field] !== false
                      )
                      .map(({ field }) => field),
                  },
                },
              }
            : undefined
        }
      />
    </Box>
  );
}
