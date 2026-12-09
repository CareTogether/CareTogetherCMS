import {
  Alert,
  Box,
  Button,
  Chip,
  Stack,
  Typography,
  useTheme,
  useMediaQuery,
} from '@mui/material';
import {
  DataGridPremium,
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
} from '@mui/x-data-grid-premium';
import AddIcon from '@mui/icons-material/Add';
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
import { PolicyGridDraftActions } from './PolicyGridDraftActions';
import { useUnsavedPolicyNavigation } from '../../../../Hooks/useUnsavedPolicyNavigation';
import { usePolicyGridDraft } from './usePolicyGridDraft';
import {
  discardPolicyGridCellEdits,
  samePolicyGridValue,
} from './policyGridDraft';
import { useIncrementalGridRows } from './useIncrementalGridRows';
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
  arrangementColumns,
  arrangementVisibilityModel,
  reconcileHiddenArrangements,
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
            label={`${presentation.provenance} · ${item.phase} · ${item.isRequired ? 'Required' : 'Optional'}`}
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

function MatrixActionNameCell({ row }: { row: MatrixRow }) {
  const phase = useMatrixCellState().actionPhases.get(row.actionName)!;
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
      {['conflict', 'ambiguous'].includes(phase.status) && !row.unresolved && (
        <Typography variant="caption" color="warning.main">
          {phase.status === 'conflict'
            ? 'Phase conflict: ' +
              [...new Set(phase.contributions.map((item) => item.phase))].join(
                ', '
              )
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
            : scope.arrangement + ' / Base'
        }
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

function matrixColumns(
  scopes: MatrixScope[],
  compact: boolean
): GridColDef<MatrixRow>[] {
  return [
    {
      field: 'actionName',
      hideable: false,
      headerName: 'Actions',
      minWidth: 140,
      width: compact ? 140 : 240,
      renderCell: ({ row, hasFocus }) =>
        row.addAction ? (
          <MatrixAddActionCell hasFocus={hasFocus} />
        ) : (
          <MatrixActionNameCell row={row} />
        ),
    },
    ...scopes.map((scope) => ({
      field: scope.field,
      cellClassName: 'policy-requirement-cell',
      hideable: false,
      headerName: scope.functionName ? scope.label + ' (variant)' : scope.label,
      renderHeader: scope.functionName
        ? () => <MatrixGroupHeader name={scope.label} kind="variant" />
        : undefined,
      width: 280,
      minWidth: 230,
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

const matrixHeight = pageContentHeight(false);

const matrixInitialState: GridInitialState = {
  pinnedColumns: { left: ['actionName'] },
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
  onToggleVisibility: (id: string) => void;
  scopes: MatrixScope[];
  editing: boolean;
  saving: boolean;
  onEditingChange: (editing: boolean) => void;
  processRowUpdate: (updated: MatrixRow, original: MatrixRow) => MatrixRow;
  onError: (message: string) => void;
}) {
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
      getRowHeight={({ model }) => (model.addAction ? 56 : 'auto')}
      getEstimatedRowHeight={() => 120}
      showToolbar
      historyStackSize={0}
      slots={{
        toolbar: CasePolicyMatrixToolbar,
        columnsManagement: MatrixColumnsManagement,
      }}
      slotProps={{
        columnsManagement: {
          arrangementVisibility: {
            groups,
            hidden,
            disabled: editing || saving,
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
      }}
    />
  );
});

export function CasePoliciesMatrix({
  policy,
  onPolicyChange,
  onEditingStateChange,
}: {
  policy: EffectiveLocationPolicy;
  onPolicyChange: (policy: EffectiveLocationPolicy) => Promise<boolean>;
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
  const columnVisibilityModel = useMemo(
    () => arrangementVisibilityModel(groups, hidden),
    [groups, hidden]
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
  const rows: MatrixRow[] = useMemo(() => {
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
  const gridRows = useIncrementalGridRows(rows, apiRef, samePolicyGridValue);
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
        <Stack spacing={2} sx={{ minWidth: 0 }}>
          <Typography variant="body2">
            Base requirements apply to every variant. Additional requirements
            apply only to the selected assignment variant; they do not override
            Base. Click a cell or press Enter to edit all of its phases.
          </Typography>
          <PolicyGridDraftActions
            saveSuccessId={draft.saveSuccessId}
            changeCount={draft.changeCount}
            saving={draft.saving}
            editing={editing}
            error={draft.error}
            onSave={() => void draft.save()}
            onCancel={() => {
              if (apiRef.current) discardPolicyGridCellEdits(apiRef.current);
              draft.cancel();
              setEditing(false);
            }}
          />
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
                setAdding(false);
                setFinding(name);
              }}
              onApply={(name, scope, edit) => {
                draft.stage((current) =>
                  updateMatrixPolicy(current, policy, scope, name, [edit])
                );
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
              // Like the calendar: fills the screen, and the shell's bottom padding
              // adds scroll space below so the support chat button covers no rows.
              height: matrixHeight,
              minHeight: 520,
              minWidth: 0,
            }}
          >
            <CasePoliciesMatrixGrid
              apiRef={apiRef}
              rows={gridRows}
              pinnedRows={pinnedRows}
              columns={columns}
              grouping={grouping}
              columnVisibilityModel={columnVisibilityModel}
              groups={groups}
              hidden={hidden}
              onToggleVisibility={toggleVisibility}
              scopes={scopes}
              editing={editing}
              saving={draft.saving}
              onEditingChange={setEditing}
              processRowUpdate={processRowUpdate}
              onError={draft.setError}
            />
          </Box>
        </Stack>
      </CasePolicyMatrixHistory>
    </MatrixCellStateContext.Provider>
  );
}
