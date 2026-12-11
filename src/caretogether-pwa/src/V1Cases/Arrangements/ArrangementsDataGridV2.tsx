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
  type GridColumnVisibilityModel,
  type GridListViewColDef,
} from '@mui/x-data-grid-premium';
import { useMemo, useState } from 'react';
import { v2DataGridStyles } from '../../Families/v2DataGridStyles';
import { usePersistedGridFilterModel } from '../../Hooks/usePersistedGridFilterModel';
import { PersistedFilterDataGridPremium } from '../../Generic/PersistedFilterDataGridPremium';
import {
  arrangementsInitialSortModel,
  arrangementsDefaultColumnVisibility,
  buildArrangementsGridColumns,
  arrangementPhaseLabel,
  usesChildLocation,
} from './arrangementsGridColumns';
import type { ArrangementBrowserRowV2 } from './arrangementViewModel';
import { arrangementPhaseColor } from './arrangementPresentationV2';

export type ArrangementView = 'list' | 'grid';

type ArrangementsDataGridV2Props = {
  filterScopeId?: string;
  highlightedArrangementId?: string;
  onRowClick: (row: ArrangementBrowserRowV2) => void;
  onViewOverrideChange: (view: ArrangementView) => void;
  rows: ArrangementBrowserRowV2[];
  viewOverride: ArrangementView | null;
};

function arrangementDateSummary(row: ArrangementBrowserRowV2) {
  if (row.cancelledDate) return `Cancelled ${row.cancelledDate}`;
  if (row.endedDate) return `Ended ${row.endedDate}`;
  if (row.startedDate) return `Started ${row.startedDate}`;
  if (row.plannedStartDate) return `Planned start ${row.plannedStartDate}`;
  if (row.requestedDate) return `Requested ${row.requestedDate}`;
  return null;
}

export function ArrangementsDataGridV2({
  filterScopeId,
  highlightedArrangementId,
  onRowClick,
  onViewOverrideChange,
  rows,
  viewOverride,
}: ArrangementsDataGridV2Props) {
  const theme = useTheme();
  const isDesktop = useMediaQuery(theme.breakpoints.up('sm'));
  const view = viewOverride ?? (isDesktop ? 'grid' : 'list');
  const listView = view === 'list';
  const [sortModel, setSortModel] = useState(arrangementsInitialSortModel);
  const columns = useMemo(() => buildArrangementsGridColumns(rows), [rows]);
  const { filterModel, filterModelRestored, onFilterModelChange } =
    usePersistedGridFilterModel({
      columns,
      entityId: filterScopeId,
      namespace: 'arrangements',
    });
  const [columnVisibilityModel, setColumnVisibilityModel] =
    useState<GridColumnVisibilityModel>({});
  const visibleColumns = useMemo(
    () => ({
      ...arrangementsDefaultColumnVisibility(columns),
      ...columnVisibilityModel,
    }),
    [columnVisibilityModel, columns]
  );
  const listViewColumn = useMemo<GridListViewColDef<ArrangementBrowserRowV2>>(
    () => ({
      field: 'arrangementList',
      renderCell: ({ row, tabIndex }) => {
        const title = row.participantLabel || row.arrangementType;
        const details = [
          row.participantLabel && row.arrangementType,
          arrangementDateSummary(row),
        ]
          .filter(Boolean)
          .join(' · ');
        const context =
          (usesChildLocation(row.arrangementPolicy) &&
            row.currentLocationLabel) ||
          row.caseLabel;

        return (
          <Stack
            direction="row"
            spacing={1}
            sx={{ alignItems: 'center', width: '100%', minWidth: 0 }}
          >
            <Box sx={{ flex: 1, minWidth: 0 }}>
              <Typography
                variant="body1"
                sx={{ fontWeight: 600, overflowWrap: 'anywhere' }}
              >
                {title}
              </Typography>
              {details && (
                <Typography variant="body2" sx={{ overflowWrap: 'anywhere' }}>
                  {details}
                </Typography>
              )}
              {context && (
                <Typography
                  variant="body2"
                  color="text.secondary"
                  sx={{ overflowWrap: 'anywhere' }}
                >
                  {context}
                </Typography>
              )}
              <Chip
                label={arrangementPhaseLabel(row.phase)}
                color={arrangementPhaseColor(row.phase ?? undefined)}
                size="small"
                sx={{ mt: 0.5 }}
              />
            </Box>
            <IconButton
              aria-label={`Open arrangement for ${title}`}
              tabIndex={tabIndex}
              onClick={(event) => {
                event.stopPropagation();
                onRowClick(row);
              }}
              sx={{ width: 44, height: 44, flexShrink: 0 }}
            >
              <ChevronRightIcon />
            </IconButton>
          </Stack>
        );
      },
    }),
    [onRowClick]
  );
  const sortableColumns = columns.filter(({ sortable }) => sortable !== false);
  const primarySort = sortModel[0];
  const exportFields = listView
    ? columns
        .filter(
          ({ field, disableExport }) =>
            visibleColumns[field] !== false && !disableExport
        )
        .map(({ field }) => field)
    : undefined;
  const pageSize = 10;
  const paginationNeeded = rows.length > pageSize;

  return (
    <Box
      sx={{
        ...v2DataGridStyles(theme, {
          highlightedRowClassName: 'arrangement-row-highlight',
          highlightedRowColor: theme.palette.primary.main,
        }),
        minWidth: 0,
      }}
    >
      <Stack
        direction="row"
        useFlexGap
        spacing={1}
        sx={{ flexWrap: 'wrap', alignItems: 'center', p: 1 }}
      >
        <ToggleButtonGroup
          aria-label="Arrangement view"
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
            id="arrangements-sort"
            label="Sort arrangements"
            value={
              primarySort &&
              sortableColumns.some(({ field }) => field === primarySort.field)
                ? `${primarySort.field}:${primarySort.sort}`
                : ''
            }
            onChange={(event) => {
              const value = event.target.value;
              const separator = value.lastIndexOf(':');
              const sort = value.slice(separator + 1);
              setSortModel(
                sort === 'asc' || sort === 'desc'
                  ? [{ field: value.slice(0, separator), sort }]
                  : []
              );
            }}
            sx={{ minWidth: 0, width: 220, maxWidth: '100%' }}
          >
            <MenuItem value="">Unsorted</MenuItem>
            {sortableColumns.flatMap(({ field, headerName }) =>
              (['asc', 'desc'] as const).map((sort) => (
                <MenuItem
                  key={`${field}:${sort}`}
                  value={`${field}:${sort}`}
                  sx={{ whiteSpace: 'normal' }}
                >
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
        density="comfortable"
        disableAggregation
        disablePivoting
        disableRowGrouping
        rows={rows}
        columns={columns}
        filterModel={filterModel}
        filterModelRestored={filterModelRestored}
        scrollMemoryKey="arrangements"
        onFilterModelChange={onFilterModelChange}
        columnVisibilityModel={visibleColumns}
        onColumnVisibilityModelChange={setColumnVisibilityModel}
        getRowHeight={() => 'auto'}
        getEstimatedRowHeight={() => 72}
        columnHeaderHeight={42}
        disableRowSelectionOnClick
        hideFooter={!paginationNeeded}
        onRowClick={({ row }) => onRowClick(row)}
        onCellKeyDown={
          listView
            ? ({ row }, event) => {
                if (
                  event.key === 'Enter' &&
                  event.target === event.currentTarget
                )
                  onRowClick(row);
              }
            : undefined
        }
        slotProps={
          exportFields
            ? {
                toolbar: {
                  csvOptions: { fields: exportFields },
                  excelOptions: { fields: exportFields },
                },
              }
            : undefined
        }
        pageSizeOptions={[10, 25, 50]}
        getRowClassName={({ row }) =>
          row.id === highlightedArrangementId ? 'arrangement-row-highlight' : ''
        }
        initialState={{
          columns: {
            columnVisibilityModel: arrangementsDefaultColumnVisibility(columns),
          },
          pagination: {
            paginationModel: { pageSize },
          },
        }}
        sx={{
          '& .MuiDataGrid-cell': {
            py: 1,
          },
        }}
      />
    </Box>
  );
}
