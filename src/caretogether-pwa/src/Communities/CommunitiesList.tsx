import ChevronRightIcon from '@mui/icons-material/ChevronRight';
import {
  Box,
  Button,
  Drawer,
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
  GridChartsIntegrationContextProvider,
  GridChartsRendererProxy,
  type GridChartsPanelProps,
  type GridColDef,
  type GridFilterModel,
  type GridListViewColDef,
  type GridRowParams,
} from '@mui/x-data-grid-premium';
import {
  ChartsRenderer,
  configurationOptions,
  type ChartsRendererProps,
} from '@mui/x-charts-premium/ChartsRenderer';
import { Permission } from '../GeneratedClient';
import { useScreenTitle } from '../Shell/ShellScreenTitle';
import { Add as AddIcon } from '@mui/icons-material';
import { useCallback, useMemo, useState } from 'react';
import { useGlobalPermissions } from '../Model/SessionModel';
import { AddEditCommunity } from './AddEditCommunity';
import { useVisibleCommunities } from '../Model/Data';
import { useAppNavigate } from '../Hooks/useAppNavigate';
import { useOrganizationConfigurationLoadable } from '../Model/ConfigurationModel';
import { useFeatureFlagEnabled } from 'posthog-js/react';
import {
  FAMILY_SCREEN_V2_EARLY_ACCESS_FEATURE_FLAG,
  ORGANIZATION_CATEGORIES_FEATURE_FLAG,
} from '../featureFlags';
import {
  v2DataGridFocusStyles,
  v2DataGridStyles,
} from '../Families/v2DataGridStyles';
import { ResponsivePageHeader } from '../Generic/ResponsivePageHeader';
import { usePersistedGridFilterModel } from '../Hooks/usePersistedGridFilterModel';
import { PersistedFilterDataGridPremium } from '../Generic/PersistedFilterDataGridPremium';
import {
  buildOrganizationsGridColumns,
  canNavigateOrganizationRow,
  categoryLabelsForDisplay,
  organizationGridExportFields,
  organizationGridFeatureProps,
  organizationGridInitialState,
  organizationGridInitialSortModel,
} from './organizationsGridColumns';
import {
  buildOrganizationGridRows,
  type OrganizationGridRow,
} from './organizationsDataGridViewModel';
import { OrganizationsChartsPanel } from './OrganizationsChartsPanel';

type OrganizationsDataGridProps = {
  columns: GridColDef<OrganizationGridRow>[];
  filterModel: GridFilterModel;
  filterModelRestored: boolean;
  onFilterModelChange: (model: GridFilterModel) => void;
  onRowClick: (row: OrganizationGridRow) => void;
  rows: OrganizationGridRow[];
};

type OrganizationView = 'list' | 'grid';

function isInteractiveElement(target: EventTarget | null) {
  if (!(target instanceof HTMLElement)) return false;

  return (
    target.closest(
      'button, a, input, textarea, select, [contenteditable]:not([contenteditable="false"]), [role="button"], [role="link"], [role="textbox"], [role="combobox"], [role="menuitem"]'
    ) !== null
  );
}

export function OrganizationsDataGrid({
  columns,
  filterModel,
  filterModelRestored,
  onFilterModelChange,
  onRowClick,
  rows,
}: OrganizationsDataGridProps) {
  const [viewOverride, setViewOverride] = useState<OrganizationView | null>(
    null
  );
  const reportingSessionKey = JSON.stringify(
    columns.map(({ aggregable, chartable, field, pivotable, type }) => [
      field,
      type,
      aggregable,
      chartable,
      pivotable,
    ])
  );

  return (
    <OrganizationsDataGridSession
      key={reportingSessionKey}
      columns={columns}
      filterModel={filterModel}
      filterModelRestored={filterModelRestored}
      onFilterModelChange={onFilterModelChange}
      onRowClick={onRowClick}
      rows={rows}
      viewOverride={viewOverride}
      onViewOverrideChange={setViewOverride}
    />
  );
}

function OrganizationsDataGridSession({
  columns,
  filterModel,
  filterModelRestored,
  onFilterModelChange,
  onRowClick,
  rows,
  viewOverride,
  onViewOverrideChange,
}: OrganizationsDataGridProps & {
  viewOverride: OrganizationView | null;
  onViewOverrideChange: (view: OrganizationView) => void;
}) {
  const theme = useTheme();
  const [pivotActive, setPivotActive] = useState(false);
  const isDesktop = useMediaQuery(theme.breakpoints.up('sm'));
  const preferredView = viewOverride ?? (isDesktop ? 'grid' : 'list');
  const listView = !pivotActive && preferredView === 'list';
  const [sortModel, setSortModel] = useState(organizationGridInitialSortModel);
  const openOrganization = useCallback(
    (row: OrganizationGridRow) => {
      if (canNavigateOrganizationRow(row, pivotActive)) onRowClick(row);
    },
    [onRowClick, pivotActive]
  );
  const showCategories = columns.some(
    ({ field }) => field === 'categoryLabels'
  );
  const listViewColumn = useMemo<GridListViewColDef<OrganizationGridRow>>(
    () => ({
      field: 'organizationList',
      renderCell: ({ row, tabIndex }) => {
        if (!canNavigateOrganizationRow(row, pivotActive)) return null;

        const name = row.name || 'Unnamed organization';
        const subtitle =
          (showCategories && categoryLabelsForDisplay(row.categoryLabels)) ||
          row.description;
        return (
          <Stack
            direction="row"
            spacing={1}
            sx={{ alignItems: 'center', width: '100%', minWidth: 0 }}
          >
            <Box sx={{ flex: 1, minWidth: 0 }}>
              <Typography noWrap sx={{ fontWeight: 600 }}>
                {name}
              </Typography>
              {subtitle && (
                <Typography noWrap variant="body2" color="text.secondary">
                  {subtitle}
                </Typography>
              )}
              <Typography noWrap variant="caption" color="text.secondary">
                Families: {row.memberFamilyCount} · Role assignments:{' '}
                {row.roleAssignmentCount}
              </Typography>
            </Box>
            <IconButton
              aria-label={`Open ${name}`}
              tabIndex={tabIndex}
              onClick={(event) => {
                event.stopPropagation();
                openOrganization(row);
              }}
              sx={{ width: 44, height: 44, flexShrink: 0 }}
            >
              <ChevronRightIcon />
            </IconButton>
          </Stack>
        );
      },
    }),
    [openOrganization, pivotActive, showCategories]
  );
  const primarySort = sortModel[0];
  const slots = useMemo(
    () => ({
      chartsPanel: (props: GridChartsPanelProps) => (
        <OrganizationsChartsPanel {...props} pivotActive={pivotActive} />
      ),
    }),
    [pivotActive]
  );
  const renderChart = useCallback(
    (props: ChartsRendererProps) =>
      pivotActive && props.chartType ? (
        <Box sx={{ width: '100%', minWidth: 0, overflow: 'auto' }}>
          <ChartsRenderer {...props} />
        </Box>
      ) : null,
    [pivotActive]
  );

  return (
    <GridChartsIntegrationContextProvider>
      <Box sx={v2DataGridStyles(theme)}>
        <Stack
          direction="row"
          useFlexGap
          spacing={1}
          sx={{ alignItems: 'center', flexWrap: 'wrap', p: 1 }}
        >
          <ToggleButtonGroup
            aria-label="Organization view"
            value={listView ? 'list' : 'grid'}
            exclusive
            size="small"
            sx={{
              '& .MuiToggleButtonGroup-grouped': {
                minWidth: 44,
                minHeight: 44,
              },
            }}
          >
            <ToggleButton
              value="list"
              disabled={pivotActive}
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
              id="organizations-sort"
              label="Sort organizations"
              value={
                primarySort ? `${primarySort.field}:${primarySort.sort}` : ''
              }
              onChange={(event) => {
                const [field, sort] = event.target.value.split(':');
                setSortModel(
                  sort === 'asc' || sort === 'desc' ? [{ field, sort }] : []
                );
              }}
              sx={{ minWidth: 0, width: 175, maxWidth: '100%' }}
            >
              <MenuItem value="">Unsorted</MenuItem>
              {columns
                .filter(({ sortable }) => sortable !== false)
                .flatMap(({ field, headerName }) =>
                  (['asc', 'desc'] as const).map((sort) => (
                    <MenuItem
                      key={`${field}:${sort}`}
                      value={`${field}:${sort}`}
                    >
                      {headerName} (
                      {sort === 'asc' ? 'ascending' : 'descending'})
                    </MenuItem>
                  ))
                )}
            </TextField>
          )}
        </Stack>
        <PersistedFilterDataGridPremium
          sx={{
            ...v2DataGridFocusStyles(theme),
            [theme.breakpoints.down('sm')]: {
              '&.MuiDataGrid-withSidePanel': { flexDirection: 'column' },
              '& .MuiDataGrid-sidebar': {
                order: -1,
                width: '100%',
                minWidth: 0,
                maxWidth: '100%',
                maxHeight: '70vh',
              },
              '& .MuiDataGrid-sidebar .MuiDataGrid-resizablePanelHandle': {
                display: 'none',
              },
            },
          }}
          {...organizationGridFeatureProps}
          showToolbar
          listView={listView}
          listViewColumn={listViewColumn}
          sortModel={sortModel}
          onSortModelChange={setSortModel}
          chartsIntegration
          autoHeight
          pagination
          pivotActive={pivotActive}
          onPivotActiveChange={setPivotActive}
          aggregationRowsScope="filtered"
          rows={rows}
          columns={columns}
          filterModel={filterModel}
          filterModelRestored={filterModelRestored}
          scrollMemoryKey={pivotActive ? undefined : 'organizations'}
          onFilterModelChange={onFilterModelChange}
          rowHeight={listView ? 80 : 56}
          columnHeaderHeight={42}
          pageSizeOptions={[25, 50, 100]}
          hideFooter={rows.length <= 25}
          initialState={organizationGridInitialState}
          onRowClick={({ row }: GridRowParams<OrganizationGridRow>) => {
            openOrganization(row);
          }}
          onCellKeyDown={({ row }, event) => {
            if (
              !canNavigateOrganizationRow(row, pivotActive) ||
              event.defaultMuiPrevented ||
              event.ctrlKey ||
              event.metaKey ||
              event.altKey ||
              (listView && event.shiftKey && event.key === ' ') ||
              isInteractiveElement(event.target) ||
              (event.key !== 'Enter' && event.key !== ' ')
            ) {
              return;
            }

            event.preventDefault();
            onRowClick(row);
          }}
          slots={slots}
          slotProps={{
            chartsPanel: {
              schema: {
                bar: configurationOptions.bar,
                column: configurationOptions.column,
                pie: configurationOptions.pie,
              },
            },
            toolbar: {
              csvOptions: { fields: [...organizationGridExportFields] },
              excelOptions: { fields: [...organizationGridExportFields] },
              printOptions: { fields: [...organizationGridExportFields] },
            },
          }}
        />
      </Box>
      <GridChartsRendererProxy
        id="organizations-report"
        label="Organization counts"
        renderer={renderChart}
      />
    </GridChartsIntegrationContextProvider>
  );
}

export function CommunitiesList() {
  const isV2 =
    useFeatureFlagEnabled(FAMILY_SCREEN_V2_EARLY_ACCESS_FEATURE_FLAG) === true;
  useScreenTitle('Organizations');

  const organizationCategoriesEnabled =
    useFeatureFlagEnabled(ORGANIZATION_CATEGORIES_FEATURE_FLAG) === true;

  const communities = useVisibleCommunities().flatMap(({ community }) =>
    community ? [community] : []
  );
  const organizationConfiguration = useOrganizationConfigurationLoadable();
  const categoriesById = useMemo(
    () =>
      new Map(
        (organizationConfiguration?.organizationCategories ?? []).flatMap(
          (category) => (category.id ? [[category.id, category] as const] : [])
        )
      ),
    [organizationConfiguration?.organizationCategories]
  );
  const rows = useMemo(
    () => buildOrganizationGridRows(communities, categoriesById),
    [categoriesById, communities]
  );
  const columns = useMemo(
    () => buildOrganizationsGridColumns({ organizationCategoriesEnabled }),
    [organizationCategoriesEnabled]
  );
  const { filterModel, filterModelRestored, onFilterModelChange } =
    usePersistedGridFilterModel({
      columns,
      namespace: 'organizations',
    });

  const appNavigate = useAppNavigate();
  function openCommunity(row: OrganizationGridRow) {
    appNavigate.organization(row.id);
  }

  const [addDrawerOpen, setAddDrawerOpen] = useState(false);
  const permissions = useGlobalPermissions();

  return (
    <>
      <Stack
        spacing={isV2 ? { xs: 1, sm: 2 } : 2}
        sx={{ flex: 1, minHeight: 0, minWidth: 0 }}
      >
        {isV2 ? (
          <ResponsivePageHeader
            title="Organizations"
            titleComponent="h1"
            description="Browse and manage organizations."
            actions={
              <Button
                size="small"
                variant="contained"
                startIcon={<AddIcon />}
                sx={{
                  maxWidth: '100%',
                }}
                onClick={() => setAddDrawerOpen(true)}
                disabled={
                  organizationCategoriesEnabled &&
                  organizationConfiguration == null
                }
              >
                ADD NEW ORGANIZATION
              </Button>
            }
          />
        ) : (
          <Box sx={{ display: 'flex', justifyContent: 'flex-end' }}>
            <Button
              size="small"
              variant="contained"
              startIcon={<AddIcon />}
              sx={{
                maxWidth: '100%',
              }}
              onClick={() => setAddDrawerOpen(true)}
              disabled={
                organizationCategoriesEnabled &&
                organizationConfiguration == null
              }
            >
              ADD NEW ORGANIZATION
            </Button>
          </Box>
        )}

        <OrganizationsDataGrid
          columns={columns}
          filterModel={filterModel}
          filterModelRestored={filterModelRestored}
          onFilterModelChange={onFilterModelChange}
          onRowClick={openCommunity}
          rows={rows}
        />
      </Stack>
      {permissions(Permission.CreateOrganization) && (
        <Drawer
          anchor="right"
          open={addDrawerOpen}
          onClose={() => setAddDrawerOpen(false)}
          slotProps={{
            paper: {
              sx: {
                padding: 2,
                paddingTop: { xs: 7, sm: 8, md: 6 },
              },
            },
          }}
        >
          <AddEditCommunity
            availableCategories={
              organizationCategoriesEnabled
                ? (organizationConfiguration?.organizationCategories ?? [])
                : undefined
            }
            onClose={() => setAddDrawerOpen(false)}
          />
        </Drawer>
      )}
    </>
  );
}
