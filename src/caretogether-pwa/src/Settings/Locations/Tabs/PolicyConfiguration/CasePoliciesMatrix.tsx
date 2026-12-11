import {
  Alert,
  Box,
  Button,
  Chip,
  Divider,
  Stack,
  Tab,
  Tabs,
  Tooltip,
  Typography,
  useTheme,
  useMediaQuery,
} from '@mui/material';
import {
  DataGridPremium,
  GridOverlay,
  gridFilteredSortedRowIdsSelector,
  useGridApiRef,
  type GridApiPremium,
  type GridInitialState,
  type GridColumnVisibilityModel,
  type GridPinnedRowsProp,
  type GridColDef,
  type GridRenderEditCellParams,
  type GridColumnGroupingModel,
  type GridGetRowsToExportParams,
  type GridAutosizeOptions,
} from '@mui/x-data-grid-premium';
import AddIcon from '@mui/icons-material/Add';
import SettingsOutlinedIcon from '@mui/icons-material/SettingsOutlined';
import InfoOutlinedIcon from '@mui/icons-material/InfoOutlined';
import {
  createContext,
  memo,
  useCallback,
  useContext,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type ReactNode,
  type RefObject,
} from 'react';
import { useLocation } from 'react-router-dom';
import {
  EffectiveLocationPolicy,
  MonitoringRequirement,
  RecurrencePolicy,
  RequirementDefinition,
} from '../../../../GeneratedClient';
import { v2DataGridStyles } from '../../../../Families/v2DataGridStyles';
import { SettingsSaveBar, SettingsSaveBarDock } from '../../../SettingsSaveBar';
import { useUnsavedPolicyNavigation } from '../../../../Hooks/useUnsavedPolicyNavigation';
import { usePolicyGridDraft } from './usePolicyGridDraft';
import {
  discardPolicyGridCellEdits,
  samePolicyGridValue,
} from './policyGridDraft';
import { useIncrementalGridRows } from './useIncrementalGridRows';
import {
  compareMatrixPhaseSections,
  matrixPhaseSection,
  sortByMatrixPhaseSection,
} from './matrixPhaseSections';
import { fillPageHeightSx } from '../../../settingsSections';
import { pageContentHeight } from '../../../../Utilities/wideTablePageSx';
import {
  arrangementUsedActions,
  matrixActionIsResolved,
  matrixActions,
  matrixActionPhase,
  type MatrixScope,
  matrixOwner,
  matrixCellHasChanges,
  matrixCellPresentation,
  matrixRequirements,
  matrixScopes,
  applyMatrixEdits,
  matrixPhases,
  type MatrixEdit,
  type MatrixRequirement,
} from './casePolicyMatrix';
import { CasePolicyMatrixCellEditor } from './CasePolicyMatrixCellEditor';
import { MatrixAddActionDialog } from './MatrixAddActionDialog';
import { MatrixColumnsManagement } from './MatrixColumnsManagement';
import { matrixAddActionRowId } from './matrixAddActionRow';
import {
  ALL_ARRANGEMENTS_TAB,
  arrangementColumns,
  reconcileHiddenArrangements,
  rowUsesArrangement,
  tabArrangement,
  tabVisibilityModel,
  toggleArrangementVisibility,
} from './matrixColumnVisibility';
import { variantScheduleSummary } from './arrangementVariantRequirements';
import {
  CasePolicyMatrixToolbar,
  CasePolicyMatrixHistory,
} from './CasePolicyMatrixToolbar';

type MatrixCell = {
  dirty: boolean;
  own: MatrixRequirement[];
  shared: MatrixRequirement[];
  edits?: MatrixEdit[];
};
type MatrixRow = {
  id: string;
  addAction?: true;
  actionName: string;
  /** The action's phase across the location; rows are listed in phase order. */
  phase: string;
  unresolved: boolean;
  cells: Record<string, MatrixCell>;
};

/** Returns the previous value while the new one is equal, to keep memoized results. */
function useSameValue<T>(value: T) {
  const [stable, setStable] = useState(value);
  const same = stable === value || samePolicyGridValue(stable, value);
  if (!same) setStable(value);
  return same ? stable : value;
}

function matrixExportRows({ apiRef }: GridGetRowsToExportParams) {
  const rows = gridFilteredSortedRowIdsSelector(apiRef);
  const selected = apiRef.current.getSelectedRows();
  return selected.size ? rows.filter((id) => selected.has(id)) : rows;
}

function MatrixCellContents({
  cell,
  additional,
}: {
  cell: MatrixCell;
  additional: boolean;
}) {
  const presentation = matrixCellPresentation(cell, additional);
  return (
    <Stack
      spacing={0.5}
      useFlexGap
      sx={{
        py: 1,
        whiteSpace: 'normal',
        width: '100%',
        overflowWrap: 'anywhere',
      }}
    >
      {cell.dirty && (
        <Box
          component="span"
          sx={{
            position: 'absolute',
            width: '1px',
            height: '1px',
            p: 0,
            margin: '-1px',
            overflow: 'hidden',
            clip: 'rect(0, 0, 0, 0)',
            whiteSpace: 'nowrap',
            border: 0,
          }}
        >
          Unsaved changes
        </Box>
      )}
      {presentation.requirements.length === 0 && (
        <Typography
          variant="body2"
          color="text.secondary"
          role="img"
          aria-label={presentation.emptyLabel}
        >
          —
        </Typography>
      )}
      {presentation.requirements.map((item, index) => (
        <Stack key={index} spacing={0.25}>
          <Chip
            size="small"
            variant="outlined"
            label={`${item.phase} · ${item.isRequired ? 'Required' : 'Optional'}`}
            sx={{
              maxWidth: '100%',
              alignSelf: 'flex-start',
              bgcolor: 'common.white',
              color: 'text.primary',
              borderColor: 'divider',
            }}
          />
          {item.phase === 'Monitoring' &&
            variantScheduleSummary(item.recurrence).map((line, i) => (
              <Typography variant="caption" key={i}>
                {line}
              </Typography>
            ))}
          {item.readOnlyReason && (
            <Typography variant="caption" color="text.secondary">
              {item.readOnlyReason}
            </Typography>
          )}
        </Stack>
      ))}
    </Stack>
  );
}

function updateMatrixPolicy(
  value: EffectiveLocationPolicy,
  baseline: EffectiveLocationPolicy,
  scope: MatrixScope,
  actionName: string,
  edits: MatrixEdit[]
) {
  return applyMatrixEdits(
    value,
    baseline,
    scope,
    actionName,
    edits,
    (edit, previous) => {
      const action = new RequirementDefinition({
        actionName: actionName,
        isRequired: edit.isRequired,
      });
      if (edit.phase !== 'Monitoring') return action;
      const data = edit.schedule ?? edit.recurrence?.toJSON();
      const recurrence =
        previous?.recurrence &&
        JSON.stringify(data) === JSON.stringify(previous.recurrence.toJSON())
          ? previous.recurrence
          : RecurrencePolicy.fromJS(data);
      return new MonitoringRequirement({ action, recurrence });
    }
  );
}

function MatrixGroupHeader({
  name,
  kind,
  readOnly = false,
}: {
  name: string;
  kind: 'arrangement type' | 'function' | 'variant';
  readOnly?: boolean;
}) {
  return (
    <Box
      component="span"
      sx={{
        display: 'flex',
        alignItems: 'center',
        gap: 0.5,
        minWidth: 0,
        maxWidth: '100%',
      }}
    >
      <Box
        component="span"
        title={name}
        sx={{
          overflow: 'hidden',
          textOverflow: 'ellipsis',
          whiteSpace: 'nowrap',
          fontWeight: 'var(--unstable_DataGrid-headWeight)',
        }}
      >
        {name}
      </Box>
      {readOnly && (
        <Box component="span" sx={{ flexShrink: 0 }}>
          (read-only)
        </Box>
      )}
      <Box
        component="span"
        sx={{
          fontWeight: 'fontWeightRegular',
          flexShrink: 0,
          whiteSpace: 'nowrap',
        }}
      >
        {`(${kind})`}
      </Box>
    </Box>
  );
}

function summary(cell: MatrixCell, additional: boolean) {
  return (
    [
      ...cell.shared.map(
        (item) =>
          `Base ${item.phase} ${item.isRequired ? 'Required' : 'Optional'}`
      ),
      ...cell.own.map(
        (item) =>
          `${additional ? 'Additional' : 'Base'} ${item.phase} ${item.isRequired ? 'Required' : 'Optional'}`
      ),
    ].join('; ') || 'Not used'
  );
}

// Values the cells read that change while editing: reading them from context keeps
// the columns, and so the grid, from being rebuilt on every edit.
type MatrixCellState = {
  actionPhases: Map<string, ReturnType<typeof matrixActionPhase>>;
  addActionDisabledReason?: string;
  addActionHelpId: string;
  addActionButton: RefObject<HTMLButtonElement | null>;
  onAddAction: () => void;
  onEditFinished: () => void;
};
const MatrixCellStateContext = createContext<MatrixCellState | null>(null);

function useMatrixCellState() {
  const state = useContext(MatrixCellStateContext);
  if (!state) throw new Error('Matrix cells need MatrixCellStateContext.');
  return state;
}

function MatrixAddActionCell({ hasFocus }: { hasFocus: boolean }) {
  const {
    addActionButton,
    addActionDisabledReason,
    addActionHelpId,
    onAddAction,
  } = useMatrixCellState();
  return (
    <>
      <Button
        ref={addActionButton}
        tabIndex={hasFocus ? 0 : -1}
        size="small"
        startIcon={<AddIcon fontSize="small" />}
        disabled={!!addActionDisabledReason}
        aria-describedby={addActionDisabledReason ? addActionHelpId : undefined}
        onKeyDown={(event) => {
          if (event.key === 'Enter' || event.key === ' ')
            event.stopPropagation();
        }}
        onClick={(event) => {
          event.stopPropagation();
          onAddAction();
        }}
        sx={{
          minWidth: 0,
          px: 0.5,
          justifyContent: 'flex-start',
          whiteSpace: 'nowrap',
          '&.Mui-focusVisible': {
            outline: '2px solid',
            outlineColor: 'primary.main',
            outlineOffset: '-2px',
          },
        }}
      >
        Add Action
      </Button>
      {addActionDisabledReason && (
        <Box
          component="span"
          id={addActionHelpId}
          sx={{
            position: 'absolute',
            width: 1,
            height: 1,
            overflow: 'hidden',
            clipPath: 'inset(50%)',
            whiteSpace: 'nowrap',
          }}
        >
          {addActionDisabledReason}
        </Box>
      )}
    </>
  );
}

/**
 * Shown when no action matches the search or filters, or the tab has none: the
 * Add Action row is hidden then, so the message offers the button instead.
 */
function MatrixEmptyOverlay({ message }: { message: string }) {
  const { addActionDisabledReason, addActionHelpId, onAddAction } =
    useMatrixCellState();
  return (
    <GridOverlay>
      <Stack spacing={1} sx={{ alignItems: 'center', p: 2 }}>
        <Typography variant="body2" color="text.secondary">
          {message}
        </Typography>
        <Button
          size="small"
          startIcon={<AddIcon fontSize="small" />}
          disabled={!!addActionDisabledReason}
          aria-describedby={
            addActionDisabledReason ? addActionHelpId : undefined
          }
          onClick={onAddAction}
        >
          <span className="ph-unmask">Add Action</span>
        </Button>
      </Stack>
    </GridOverlay>
  );
}

function MatrixNoResultsOverlay() {
  return (
    <MatrixEmptyOverlay message="No actions match your search or filters." />
  );
}

function MatrixNoRowsOverlay() {
  return <MatrixEmptyOverlay message="No actions are used here yet." />;
}

function MatrixActionNameCell({ row }: { row: MatrixRow }) {
  // The grid can render a removed row once more before it drops it.
  const phase = useMatrixCellState().actionPhases.get(row.actionName);
  return (
    <Stack sx={{ py: 1, whiteSpace: 'normal', overflowWrap: 'anywhere' }}>
      <Typography variant="body2">
        {row.actionName || '(blank reference)'}
      </Typography>
      {row.unresolved && (
        <Typography variant="caption" color="error">
          Unresolved reference · read-only
        </Typography>
      )}
      {(phase?.status === 'conflict' || phase?.status === 'ambiguous') &&
        !row.unresolved && (
          <Typography variant="caption" color="warning.main">
            {phase.status === 'conflict'
              ? 'Phase conflict: ' +
                [
                  ...new Set(phase.contributions.map((item) => item.phase)),
                ].join(', ')
              : 'Ambiguous arrangement phase'}
          </Typography>
        )}
    </Stack>
  );
}

function MatrixEditCell({
  params,
  scope,
}: {
  params: GridRenderEditCellParams<MatrixRow>;
  scope: MatrixScope;
}) {
  const { actionPhases, onEditFinished } = useMatrixCellState();
  return (
    <>
      <Box aria-hidden="true" sx={{ width: '100%' }}>
        <MatrixCellContents
          cell={params.row.cells[scope.field]}
          additional={!!scope.functionName}
        />
      </Box>
      <CasePolicyMatrixCellEditor
        params={params}
        requirements={params.row.cells[scope.field].own}
        shared={params.row.cells[scope.field].shared}
        phaseResolution={actionPhases.get(params.row.actionName)!}
        scopeLabel={
          scope.functionName
            ? scope.functionName + ' / ' + scope.variant
            : scope.arrangement + ' / ' + scope.label
        }
        scope={scope}
        onFinished={onEditFinished}
      />
    </>
  );
}

function matrixColumnGrouping(scopes: MatrixScope[]) {
  const grouping: GridColumnGroupingModel = [];
  for (const scope of scopes) {
    const groupId = JSON.stringify(['arrangement', scope.arrangement]);
    let group = grouping.find((item) => item.groupId === groupId);
    if (!group) {
      group = {
        groupId,
        headerName:
          scope.arrangement +
          (scope.readOnlyReason ? ' (read-only)' : '') +
          ' (arrangement type)',
        renderHeaderGroup: () => (
          <MatrixGroupHeader
            name={scope.arrangement}
            kind="arrangement type"
            readOnly={!!scope.readOnlyReason}
          />
        ),
        children: [],
      };
      grouping.push(group);
    }
    if (!scope.functionName) {
      group.children.push({ field: scope.field });
      continue;
    }
    const functionId = JSON.stringify([
      'function',
      scope.arrangement,
      scope.functionName,
    ]);
    let fn = group.children.find(
      (item) => 'groupId' in item && item.groupId === functionId
    );
    if (!fn) {
      fn = {
        groupId: functionId,
        headerName: scope.functionName + ' (function)',
        renderHeaderGroup: () => (
          <MatrixGroupHeader name={scope.functionName!} kind="function" />
        ),
        children: [],
      };
      group.children.push(fn);
    }
    if ('groupId' in fn) fn.children.push({ field: scope.field });
  }
  return grouping;
}

const baseRequirementsHelp =
  'Base requirements apply to every function variant.';

/** The All Function Variants Policy column header, with what its Base requirements mean in a tooltip. */
function MatrixBaseHeader({ name }: { name: string }) {
  return (
    <Box
      component="span"
      sx={{ display: 'flex', alignItems: 'center', gap: 0.5, minWidth: 0 }}
    >
      <Box
        component="span"
        sx={{
          overflow: 'hidden',
          textOverflow: 'ellipsis',
          whiteSpace: 'nowrap',
          fontWeight: 'var(--unstable_DataGrid-headWeight)',
        }}
      >
        {name}
      </Box>
      {/* describeChild keeps the header's accessible name to just the column name. */}
      <Tooltip
        title={<span className="ph-unmask">{baseRequirementsHelp}</span>}
        describeChild
        enterTouchDelay={0}
      >
        <Box
          component="span"
          tabIndex={0}
          // The header sorts on click; the icon only shows the tooltip.
          onClick={(event) => event.stopPropagation()}
          sx={{
            display: 'inline-flex',
            color: 'text.secondary',
            cursor: 'help',
          }}
        >
          <InfoOutlinedIcon fontSize="inherit" />
        </Box>
      </Tooltip>
    </Box>
  );
}

/** A requirement column's header: the column holds that scope's policy. */
function matrixColumnHeader(scope: MatrixScope) {
  return scope.label + ' Policy';
}

function matrixColumns(
  scopes: MatrixScope[],
  compact: boolean
): GridColDef<MatrixRow>[] {
  return [
    {
      field: 'actionName',
      hideable: false,
      headerName: 'Actions',
      // Widths are set to the content when the grid is autosized; these
      // apply until then and bound it.
      minWidth: 100,
      maxWidth: compact ? 160 : 320,
      width: compact ? 140 : 240,
      renderCell: ({ row, hasFocus }) =>
        row.addAction ? (
          <MatrixAddActionCell hasFocus={hasFocus} />
        ) : (
          <MatrixActionNameCell row={row} />
        ),
    },
    {
      field: 'phase',
      hideable: false,
      headerName: 'Phase',
      width: 120,
      // Setup, then Monitoring, then Closeout, not alphabetical.
      sortComparator: compareMatrixPhaseSections,
      // Fixed phase names, so safe for analytics; padded like the action name.
      renderCell: ({ row }: { row: MatrixRow }) => (
        <Typography variant="body2" className="ph-unmask" sx={{ py: 1 }}>
          {row.phase}
        </Typography>
      ),
    },
    ...scopes.map((scope) => ({
      field: scope.field,
      cellClassName: 'policy-requirement-cell',
      hideable: false,
      headerName: scope.functionName
        ? matrixColumnHeader(scope) + ' (variant)'
        : matrixColumnHeader(scope),
      renderHeader: scope.functionName
        ? () => (
            <MatrixGroupHeader
              name={matrixColumnHeader(scope)}
              kind="variant"
            />
          )
        : () => <MatrixBaseHeader name={matrixColumnHeader(scope)} />,
      width: 280,
      minWidth: 120,
      // Long schedule descriptions wrap instead of widening the column.
      maxWidth: 360,
      editable: true,
      valueGetter: (_value: unknown, row: MatrixRow) =>
        row.addAction
          ? ''
          : summary(row.cells[scope.field], !!scope.functionName),
      valueSetter: (edits: MatrixEdit[], row: MatrixRow) => ({
        ...row,
        cells: {
          ...row.cells,
          [scope.field]: { ...row.cells[scope.field], edits },
        },
      }),
      renderCell: ({ row }: { row: MatrixRow }) =>
        row.addAction ? null : (
          <MatrixCellContents
            cell={row.cells[scope.field]}
            additional={!!scope.functionName}
          />
        ),
      renderEditCell: (params: GridRenderEditCellParams<MatrixRow>) => (
        <MatrixEditCell params={params} scope={scope} />
      ),
    })),
  ];
}

/** Sizes a button in the tab bar like the tabs around it. */
const matrixTabActionSx = {
  minHeight: 48,
  px: 2,
  borderRadius: 0,
  whiteSpace: 'nowrap',
  flexShrink: 0,
} as const;

/** The tab that shows arrangement administration instead of the matrix. */
const MANAGE_TAB = 'manage';

/** Puts a non-tab element in the tab bar; Tabs passes tab props to each child. */
function TabBarItem({ children }: { children: ReactNode }) {
  return <>{children}</>;
}

const noHiddenArrangements: ReadonlySet<string> = new Set();

const mobileMatrixHeight = pageContentHeight(false);

/** Columns are as wide as their header and their widest cell. */
const AUTOSIZE_DELAY_MS = 150;

const matrixAutosizeOptions: GridAutosizeOptions = {
  includeHeaders: true,
  includeOutliers: true,
};

const matrixInitialState: GridInitialState = {
  pinnedColumns: { left: ['actionName', 'phase'] },
  density: 'compact',
};

// Memoized: re-rendering the grid takes a few hundred milliseconds, so it re-renders
// only when one of these props changes, not on every change to the draft.
const CasePoliciesMatrixGrid = memo(function CasePoliciesMatrixGrid({
  apiRef,
  rows,
  pinnedRows,
  columns,
  grouping,
  columnVisibilityModel,
  groups,
  hidden,
  visibilityLocked,
  onToggleVisibility,
  scopes,
  editing,
  saving,
  onEditingChange,
  processRowUpdate,
  onError,
}: {
  apiRef: RefObject<GridApiPremium | null>;
  rows: MatrixRow[];
  pinnedRows: GridPinnedRowsProp<MatrixRow>;
  columns: GridColDef<MatrixRow>[];
  grouping: GridColumnGroupingModel;
  columnVisibilityModel: GridColumnVisibilityModel;
  groups: ReturnType<typeof arrangementColumns>;
  hidden: ReadonlySet<string>;
  visibilityLocked: boolean;
  onToggleVisibility: (id: string) => void;
  scopes: MatrixScope[];
  editing: boolean;
  saving: boolean;
  onEditingChange: (editing: boolean) => void;
  processRowUpdate: (updated: MatrixRow, original: MatrixRow) => MatrixRow;
  onError: (message: string) => void;
}) {
  // Fits the columns to the cells shown: again when the rows or columns change,
  // and after each edit, whose content can be wider.
  useEffect(() => {
    if (editing) return;
    // Waits for the rows to be measured: until then the grid renders only the
    // few rows that fit its estimated heights, and autosizing measures those.
    const timer = window.setTimeout(
      () => void apiRef.current?.autosizeColumns(matrixAutosizeOptions),
      AUTOSIZE_DELAY_MS
    );
    return () => window.clearTimeout(timer);
  }, [apiRef, rows, columns, columnVisibilityModel, editing]);
  return (
    <DataGridPremium<MatrixRow>
      apiRef={apiRef}
      aria-label="Case Policies requirements matrix"
      rows={rows}
      pinnedRows={pinnedRows}
      getCellClassName={({ row, field }) =>
        row.cells[field]?.dirty ? 'policy-cell-unsaved' : ''
      }
      columns={columns}
      columnGroupingModel={grouping}
      columnVisibilityModel={columnVisibilityModel}
      columnGroupHeaderHeight={42}
      getRowHeight={() => 'auto'}
      // Most rows hold one line; a close estimate renders more rows at first.
      getEstimatedRowHeight={() => 48}
      showToolbar
      historyStackSize={0}
      slots={{
        toolbar: CasePolicyMatrixToolbar,
        columnsManagement: MatrixColumnsManagement,
        noResultsOverlay: MatrixNoResultsOverlay,
        noRowsOverlay: MatrixNoRowsOverlay,
      }}
      slotProps={{
        columnsManagement: {
          arrangementVisibility: {
            groups,
            hidden,
            disabled: editing || saving || visibilityLocked,
            onToggle: onToggleVisibility,
          },
        },
        toolbar: {
          sx: { flexWrap: 'wrap', flex: '0 0 auto' },
          csvOptions: { getRowsToExport: matrixExportRows },
          printOptions: { getRowsToExport: matrixExportRows },
          excelOptions: { getRowsToExport: matrixExportRows },
        },
        baseButton: { disabled: editing },
        baseIconButton: { disabled: editing },
        baseTextField: { disabled: editing },
      }}
      initialState={matrixInitialState}
      autosizeOptions={matrixAutosizeOptions}
      hideFooter
      disableRowSelectionOnClick
      isRowSelectable={({ row }) => !row.addAction}
      disableClipboardPaste
      disableAggregation
      disablePivoting
      disableRowGrouping
      disableColumnMenu={editing || saving}
      disableColumnFilter={editing}
      disableColumnSelector={editing || saving}
      disableColumnReorder={editing}
      disableColumnSorting={editing}
      isCellEditable={({ row, field }) => {
        if (row.addAction) return false;
        const scope = scopes.find((item) => item.field === field);
        const own: MatrixRequirement[] = row.cells[field]?.own ?? [];
        return (
          !!scope &&
          !saving &&
          !scope.readOnlyReason &&
          !row.unresolved &&
          (own.some((item) => !item.readOnlyReason) ||
            matrixPhases.some(
              (phase) => !own.some((item) => item.phase === phase)
            ))
        );
      }}
      onCellClick={(params) => {
        if (
          params.isEditable &&
          apiRef.current!.getCellMode(params.id, params.field) === 'view'
        ) {
          onEditingChange(true);
          apiRef.current!.startCellEditMode({
            id: params.id,
            field: params.field,
          });
        }
      }}
      onCellEditStart={() => onEditingChange(true)}
      onCellEditStop={(params, event) => {
        if (params.reason === 'cellFocusOut') event.defaultMuiPrevented = true;
        if (params.reason === 'escapeKeyDown') onEditingChange(false);
      }}
      processRowUpdate={processRowUpdate}
      onProcessRowUpdateError={(error) =>
        onError(
          error instanceof Error
            ? error.message
            : 'The cell could not be applied.'
        )
      }
      sx={{
        '& .policy-requirement-cell': { bgcolor: 'common.white' },
        '& .MuiDataGrid-cell.policy-cell-unsaved, & .MuiDataGrid-cell.policy-cell-unsaved:focus, & .MuiDataGrid-cell.policy-cell-unsaved:focus-within':
          {
            outline: '1px solid',
            outlineColor: 'error.main',
            outlineOffset: '-1px',
          },
        '& .MuiDataGrid-cell--editable': {
          cursor: 'pointer',
          '&:hover': { bgcolor: 'action.hover' },
        },
        '& .MuiDataGrid-cell': { alignItems: 'flex-start' },
        // The pinned Add Action row stays out of sorting and filtering, but it
        // follows the last action instead of sticking to the bottom: people
        // scroll to the end looking for an action, and add it when it is missing.
        // The empty space below short lists goes after it, not before.
        '& .MuiDataGrid-bottomContainer': { position: 'static' },
        // With nothing to list, the empty-list message offers Add Action.
        '&:has(.MuiDataGrid-overlay) .MuiDataGrid-bottomContainer': {
          display: 'none',
        },
        '& .MuiDataGrid-bottomContainer .MuiDataGrid-cell': {
          alignItems: 'center',
        },
        '& .MuiDataGrid-filler': { order: 1 },
        // The bottom scroll shadow would otherwise stay where the row was pinned.
        '& .MuiDataGrid-scrollShadow--vertical': {
          bottom:
            'calc(var(--DataGrid-hasScrollX) * var(--DataGrid-scrollbarSize))',
        },
      }}
    />
  );
});

export function CasePoliciesMatrix({
  policy,
  onPolicyChange,
  onEditingStateChange,
  onAddArrangement,
  manageContent,
}: {
  policy: EffectiveLocationPolicy;
  onPolicyChange: (policy: EffectiveLocationPolicy) => Promise<boolean>;
  /** Shown after the arrangement tabs, in place of buttons above the page. */
  onAddArrangement: () => void;
  /** The Manage Arrangements & Functions tab's content. */
  manageContent: ReactNode;
  onEditingStateChange?: (state: {
    dirty: boolean;
    editing: boolean;
    saving: boolean;
  }) => void;
}) {
  const theme = useTheme();
  const compact = useMediaQuery(theme.breakpoints.down('sm'));
  const apiRef = useGridApiRef();
  const draft = usePolicyGridDraft(policy, onPolicyChange, '', true, apiRef);
  const [cellEditing, setEditing] = useState(false);
  const [adding, setAdding] = useState(false);
  const addActionButton = useRef<HTMLButtonElement>(null);
  const restoreAddActionFocus = useRef(false);
  const revealActionFrame = useRef<number | undefined>(undefined);
  const [finding, setFinding] = useState<string>();
  const editing = cellEditing || adding;
  const addActionHelpId = useId();
  useEffect(() => {
    onEditingStateChange?.({
      dirty: draft.dirty,
      editing,
      saving: draft.saving,
    });
  }, [draft.dirty, draft.saving, editing, onEditingStateChange]);
  useUnsavedPolicyNavigation(editing);
  const matrix = useMemo(() => matrixScopes(draft.value), [draft.value]);
  // Kept as the same array while unchanged, so editing a cell keeps the columns.
  const scopes = useSameValue(matrix.scopes);
  const { issues } = matrix;
  const { pathname } = useLocation();
  useEffect(
    () => () => {
      if (revealActionFrame.current !== undefined)
        cancelAnimationFrame(revealActionFrame.current);
    },
    [pathname]
  );
  const groups = useMemo(() => arrangementColumns(scopes), [scopes]);
  const [visibility, setVisibility] = useState<{
    scope: string;
    hidden: ReadonlySet<string>;
  }>(() => ({ scope: pathname, hidden: new Set() }));
  const hidden = useMemo(
    () =>
      visibility.scope === pathname
        ? reconcileHiddenArrangements(visibility.hidden, groups)
        : new Set<string>(),
    [visibility, groups, pathname]
  );
  const [tab, setTab] = useState(ALL_ARRANGEMENTS_TAB);
  const managing = tab === MANAGE_TAB;
  const [leaveError, setLeaveError] = useState<string>();
  // A tab whose arrangement type is gone falls back to showing every arrangement.
  const arrangement = useMemo(() => tabArrangement(groups, tab), [groups, tab]);
  const columnVisibilityModel = useMemo(
    () => tabVisibilityModel(groups, hidden, arrangement),
    [groups, hidden, arrangement]
  );
  useEffect(() => {
    setVisibility((current) => {
      const next =
        current.scope === pathname
          ? reconcileHiddenArrangements(current.hidden, groups)
          : new Set<string>();
      return current.scope === pathname && current.hidden === next
        ? current
        : { scope: pathname, hidden: next };
    });
  }, [groups, pathname]);
  const toggleVisibility = useCallback(
    (id: string) => {
      if (editing || draft.saving || !groups.some((group) => group.id === id))
        return;
      setVisibility((current) => ({
        scope: pathname,
        hidden: toggleArrangementVisibility(
          current.scope === pathname
            ? reconcileHiddenArrangements(current.hidden, groups)
            : new Set(),
          id
        ),
      }));
    },
    [editing, draft.saving, groups, pathname]
  );
  const rows: Omit<MatrixRow, 'phase'>[] = useMemo(() => {
    const baseFields = new Set(
      matrixScopes(draft.base).scopes.map((item) => item.field)
    );
    const owners = new Map(
      scopes.map((scope) => [scope.field, matrixOwner(draft.value, scope)])
    );
    const baseOwners = new Map(
      scopes
        .filter((scope) => baseFields.has(scope.field))
        .map((scope) => [scope.field, matrixOwner(draft.base, scope)])
    );
    const baselineScopes = new Set(
      matrixScopes(policy).scopes.map((item) => item.field)
    );
    const requirements = new Map(
      scopes.map((scope) => {
        const owner = matrixOwner(draft.value, scope);
        return [
          scope.field,
          matrixRequirements(
            owner,
            baselineScopes.has(scope.field) ? matrixOwner(policy, scope) : owner
          ),
        ];
      })
    );
    const sharedFields = new Map(
      scopes
        .filter((scope) => !scope.functionName)
        .map((scope) => [scope.arrangement, scope.field])
    );
    const actionNames = arrangementUsedActions(draft.value, draft.base, policy);
    return actionNames.map((actionName) => ({
      id: actionName,
      actionName,
      unresolved: !matrixActionIsResolved(draft.value, actionName),
      cells: Object.fromEntries(
        scopes.map((scope) => [
          scope.field,
          {
            dirty:
              baseOwners.has(scope.field) &&
              matrixCellHasChanges(
                baseOwners.get(scope.field)!,
                owners.get(scope.field)!,
                actionName
              ),
            own: requirements
              .get(scope.field)!
              .filter((item) => item.actionName === actionName),
            shared: scope.functionName
              ? requirements
                  .get(sharedFields.get(scope.arrangement)!)!
                  .filter((item) => item.actionName === actionName)
              : [],
          },
        ])
      ),
    }));
  }, [draft.base, draft.value, policy, scopes]);
  const { stage, base: draftBase } = draft;
  const processRowUpdate = useCallback(
    (updated: MatrixRow, original: MatrixRow) => {
      const scope = scopes.find(
        (item) =>
          updated.cells[item.field]?.edits !== original.cells[item.field]?.edits
      );
      if (!scope) {
        setEditing(false);
        return original;
      }
      let candidate: EffectiveLocationPolicy | undefined;
      stage((current) => {
        candidate = updateMatrixPolicy(
          current,
          policy,
          scope,
          updated.actionName,
          updated.cells[scope.field].edits!
        );
        return candidate;
      });
      setEditing(false);
      // A save in flight ignores the change.
      if (!candidate) return original;
      const staged = candidate;
      const baselineFields = new Set(
        matrixScopes(policy).scopes.map((item) => item.field)
      );
      const baseFields = new Set(
        matrixScopes(draftBase).scopes.map((item) => item.field)
      );
      const projected = new Map(
        scopes.map((item) => {
          const owner = matrixOwner(staged, item);
          return [
            item.field,
            matrixRequirements(
              owner,
              baselineFields.has(item.field) ? matrixOwner(policy, item) : owner
            ).filter(
              (requirement) => requirement.actionName === updated.actionName
            ),
          ];
        })
      );
      return {
        ...updated,
        cells: Object.fromEntries(
          scopes.map((item) => [
            item.field,
            {
              dirty:
                baseFields.has(item.field) &&
                matrixCellHasChanges(
                  matrixOwner(draftBase, item),
                  matrixOwner(staged, item),
                  updated.actionName
                ),
              own: projected.get(item.field)!,
              shared: item.functionName
                ? projected.get(
                    scopes.find(
                      (shared) =>
                        shared.arrangement === item.arrangement &&
                        !shared.functionName
                    )!.field
                  )!
                : [],
            },
          ])
        ),
      };
    },
    [draftBase, policy, scopes, stage]
  );
  const addActionId = matrixAddActionRowId([
    ...matrixActions(draft.value),
    ...matrixActions(policy),
    ...rows.map((row) => row.id),
  ]);
  const pinnedRows = useMemo(
    () => ({
      bottom: [
        {
          id: addActionId,
          addAction: true as const,
          actionName: '',
          phase: '',
          unresolved: false,
          cells: {},
        } satisfies MatrixRow,
      ],
    }),
    [addActionId]
  );
  useEffect(() => {
    if (adding || !restoreAddActionFocus.current) return;
    restoreAddActionFocus.current = false;
    apiRef.current?.setCellFocus(addActionId, 'actionName');
    const frame = requestAnimationFrame(() => addActionButton.current?.focus());
    return () => cancelAnimationFrame(frame);
  }, [adding, addActionId, apiRef]);
  const addActionDisabledReason = editing
    ? 'Finish or cancel the current edit before adding an action.'
    : draft.saving
      ? 'Wait for the policy save to finish before adding an action.'
      : !scopes.some((scope) => !scope.readOnlyReason)
        ? 'Add Action requires an editable arrangement scope.'
        : undefined;
  const actionPhases = useMemo(
    () =>
      new Map(
        rows.map((row) => [
          row.actionName,
          matrixActionPhase(draft.value, policy, row.actionName),
        ])
      ),
    [rows, draft.value, policy]
  );
  const phasedRows = useMemo(
    () =>
      sortByMatrixPhaseSection(
        rows.map((row) => ({
          ...row,
          phase: matrixPhaseSection(actionPhases.get(row.actionName)),
        }))
      ),
    [rows, actionPhases]
  );
  const tabRows = useMemo(
    () =>
      arrangement
        ? phasedRows.filter((row) => rowUsesArrangement(row.cells, arrangement))
        : phasedRows,
    [phasedRows, arrangement]
  );
  const gridRows = useIncrementalGridRows(tabRows, apiRef, samePolicyGridValue);
  const panelGroups = useMemo(
    () => (arrangement ? [arrangement] : groups),
    [arrangement, groups]
  );
  const onAddAction = useCallback(() => setAdding(true), []);
  const onEditFinished = useCallback(() => setEditing(false), []);
  const cellState = useMemo(
    () => ({
      actionPhases,
      addActionDisabledReason,
      addActionHelpId,
      addActionButton,
      onAddAction,
      onEditFinished,
    }),
    [
      actionPhases,
      addActionDisabledReason,
      addActionHelpId,
      onAddAction,
      onEditFinished,
    ]
  );
  useEffect(() => {
    const api = apiRef.current;
    if (!api || !finding || editing) return;
    const actionName = finding;
    let focused = false;
    function focus() {
      if (!api || focused || !api.getRow(actionName)) return;
      const rowIndex = api.getRowIndexRelativeToVisibleRows(actionName);
      if (rowIndex < 0 || rowIndex === undefined) return;
      focused = true;
      api.scrollToIndexes({ rowIndex, colIndex: 0 });
      api.setCellFocus(actionName, 'actionName');
    }
    const unsubscribeRows = api.subscribeEvent('rowsSet', focus);
    const unsubscribeFilters = api.subscribeEvent('filteredRowsSet', focus);
    focus();
    return () => {
      unsubscribeRows();
      unsubscribeFilters();
    };
  }, [apiRef, editing, finding, rows]);
  const grouping = useMemo(() => matrixColumnGrouping(scopes), [scopes]);
  const columns = useMemo(
    () => matrixColumns(scopes, compact),
    [scopes, compact]
  );
  return (
    <MatrixCellStateContext.Provider value={cellState}>
      <CasePolicyMatrixHistory
        value={{
          canUndo: draft.canUndo && !editing,
          canRedo: draft.canRedo && !editing,
          undo: draft.undo,
          redo: draft.redo,
        }}
      >
        <Stack spacing={2} sx={{ minWidth: 0, ...fillPageHeightSx }}>
          {!scopes.some((scope) => !scope.readOnlyReason) && (
            <Typography variant="body2">
              Add Action requires an editable arrangement scope.
            </Typography>
          )}
          {finding && rows.some((row) => row.actionName === finding) && (
            <Alert
              severity="info"
              action={
                <Button
                  color="inherit"
                  disabled={editing || draft.saving}
                  onClick={() => {
                    setTab(ALL_ARRANGEMENTS_TAB);
                    apiRef.current?.setFilterModel({
                      items: [],
                      quickFilterValues: [],
                    });
                    if (revealActionFrame.current !== undefined)
                      cancelAnimationFrame(revealActionFrame.current);
                    revealActionFrame.current = requestAnimationFrame(() => {
                      const rowIndex =
                        apiRef.current?.getRowIndexRelativeToVisibleRows(
                          finding
                        );
                      if (rowIndex !== undefined && rowIndex >= 0) {
                        apiRef.current?.scrollToIndexes({
                          rowIndex,
                          colIndex: 0,
                        });
                        apiRef.current?.setCellFocus(finding, 'actionName');
                      }
                    });
                  }}
                >
                  Reveal action (clear filters)
                </Button>
              }
            >
              {finding} is in the matrix. If filters hide it, reveal the action
              to configure its available scopes.
            </Alert>
          )}
          {adding && (
            <MatrixAddActionDialog
              open={adding}
              policy={draft.value}
              baseline={policy}
              visibleActions={rows.map((row) => row.actionName)}
              onClose={() => {
                restoreAddActionFocus.current = true;
                setAdding(false);
              }}
              onFind={(name) => {
                if (!tabRows.some((row) => row.actionName === name))
                  setTab(ALL_ARRANGEMENTS_TAB);
                setAdding(false);
                setFinding(name);
              }}
              onApply={(name, scope, edit) => {
                draft.stage((current) =>
                  updateMatrixPolicy(current, policy, scope, name, [edit])
                );
                if (arrangement && scope.arrangement !== arrangement.name)
                  setTab(ALL_ARRANGEMENTS_TAB);
                setAdding(false);
                setFinding(name);
              }}
            />
          )}
          {issues.length > 0 && (
            <Alert severity="warning">
              Ambiguous scopes are excluded from the matrix and remain available
              in Manage Arrangements &amp; Functions. {issues.join('; ')}
            </Alert>
          )}
          {scopes.length === 0 && (
            <Alert severity="info">
              No uniquely named arrangements are available. Configure
              arrangements and functions using Manage Arrangements &amp;
              Functions.
            </Alert>
          )}
          {rows.length === 0 && (
            <Alert severity="info">
              No actions are used in arrangements yet. Use Add Action to
              configure an existing Action Definition.
            </Alert>
          )}
          <Tabs
            value={
              managing ? MANAGE_TAB : (arrangement?.id ?? ALL_ARRANGEMENTS_TAB)
            }
            onChange={(_, value: string) => {
              // The matrix keeps its draft while hidden, but administration
              // changes the policy under it, so it has to be saved first.
              if (value === MANAGE_TAB && draft.dirty) {
                setLeaveError(
                  'Save or Cancel matrix changes before managing arrangements and functions.'
                );
                return;
              }
              setLeaveError(undefined);
              setTab(value);
            }}
            variant="scrollable"
            scrollButtons="auto"
            aria-label="Case Policies views"
            sx={{
              flex: '0 0 auto',
              mb: -1,
              minWidth: 0,
            }}
          >
            <Tab
              value={ALL_ARRANGEMENTS_TAB}
              label={<span className="ph-unmask">All arrangements</span>}
              disabled={editing || draft.saving}
            />
            {groups.length > 1 &&
              groups.map((group) => (
                <Tab
                  key={group.id}
                  value={group.id}
                  label={group.name}
                  disabled={editing || draft.saving}
                />
              ))}
            {/* An action, not a view: it opens the Add Arrangement panel. */}
            <TabBarItem>
              <Button
                startIcon={<AddIcon />}
                onClick={onAddArrangement}
                sx={matrixTabActionSx}
              >
                <span className="ph-unmask">Add Arrangement</span>
              </Button>
            </TabBarItem>
            <TabBarItem>
              <Divider
                orientation="vertical"
                flexItem
                sx={{ my: 1.5, mx: 1 }}
              />
            </TabBarItem>
            <Tab
              value={MANAGE_TAB}
              icon={<SettingsOutlinedIcon />}
              iconPosition="start"
              label={
                <span className="ph-unmask">
                  Manage Arrangements &amp; Functions
                </span>
              }
              disabled={editing || draft.saving}
              sx={{ minHeight: 48 }}
            />
          </Tabs>
          {leaveError && draft.dirty && (
            <Alert severity="info">{leaveError}</Alert>
          )}
          {managing && (
            <Box
              role="region"
              aria-label="Manage Arrangements & Functions"
              sx={{ ...fillPageHeightSx, overflowY: 'auto', minWidth: 0 }}
            >
              {manageContent}
            </Box>
          )}
          <Box
            onKeyDown={(event) => {
              if (
                !(event.ctrlKey || event.metaKey) ||
                event.altKey ||
                editing ||
                draft.saving
              )
                return;
              const target = event.target as HTMLElement;
              if (target.closest('input, textarea, [contenteditable="true"]'))
                return;
              const key = event.key.toLowerCase();
              if (key !== 'z' && key !== 'y') return;
              event.preventDefault();
              if (key === 'y' || event.shiftKey) draft.redo();
              else draft.undo();
            }}
            sx={{
              ...v2DataGridStyles(theme),
              // On desktop it takes the page height left over and the page does not
              // scroll; on smaller screens the page scrolls and it fills the screen.
              flex: { md: 1 },
              height: {
                xs: mobileMatrixHeight.xs,
                sm: mobileMatrixHeight.sm,
                md: 'auto',
              },
              minHeight: { md: 240 },
              minWidth: 0,
              // Hidden, not unmounted, so the grid keeps its state.
              ...(managing && { display: 'none' }),
            }}
          >
            <CasePoliciesMatrixGrid
              apiRef={apiRef}
              rows={gridRows}
              pinnedRows={pinnedRows}
              columns={columns}
              grouping={grouping}
              columnVisibilityModel={columnVisibilityModel}
              groups={panelGroups}
              hidden={arrangement ? noHiddenArrangements : hidden}
              visibilityLocked={!!arrangement}
              onToggleVisibility={toggleVisibility}
              scopes={scopes}
              editing={editing}
              saving={draft.saving}
              onEditingChange={setEditing}
              processRowUpdate={processRowUpdate}
              onError={draft.setError}
            />
          </Box>
          {!managing && (
            <SettingsSaveBarDock>
              <SettingsSaveBar
                saveSuccessId={draft.saveSuccessId}
                dirty={draft.dirty}
                saving={draft.saving}
                editing={editing}
                error={draft.error}
                onSave={() => void draft.save()}
                onCancel={() => {
                  if (apiRef.current)
                    discardPolicyGridCellEdits(apiRef.current);
                  draft.cancel();
                  setEditing(false);
                }}
              />
            </SettingsSaveBarDock>
          )}
        </Stack>
      </CasePolicyMatrixHistory>
    </MatrixCellStateContext.Provider>
  );
}
