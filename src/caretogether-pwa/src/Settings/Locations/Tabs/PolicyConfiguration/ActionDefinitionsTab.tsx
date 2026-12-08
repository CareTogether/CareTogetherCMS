import {
  Alert,
  Box,
  IconButton,
  Stack,
  Tooltip,
  Typography,
  useTheme,
} from '@mui/material';
import EditIcon from '@mui/icons-material/Edit';
import {
  DataGridPremium,
  gridEditRowsStateSelector,
  useGridApiContext,
  useGridApiRef,
  useGridSelector,
  type GridApiPremium,
  type GridCellParams,
  type GridColDef,
  type GridRowId,
} from '@mui/x-data-grid-premium';
import {
  createContext,
  memo,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type RefObject,
} from 'react';
import {
  ActionRequirement,
  EffectiveLocationPolicy,
} from '../../../../GeneratedClient';
import { v2DataGridStyles } from '../../../../Families/v2DataGridStyles';
import { useSidePanel } from '../../../../Hooks/useSidePanel';
import {
  usePolicyTransitionGuard,
  useUnsavedPolicyNavigation,
} from '../../../../Hooks/useUnsavedPolicyNavigation';
import {
  ActionDefinitionSidePanel,
  DeleteRowAction,
  EditableActions,
  SectionHeader,
  clonePolicyWithActionDefinition,
  getRequirementUsage,
} from './shared';
import {
  buildActionDefinitionGridColumns,
  buildActionDefinitionGridRows,
  actionDefinitionFromGridRow,
  keepUnchangedActionDefinitionRows,
  sameActionDefinitionRowIds,
  canEditActionValidity,
  type ActionDefinitionGridRow,
} from './actionDefinitionsDataGrid';
import { usePolicyGridDraft } from './usePolicyGridDraft';
import { PolicyGridDraftActions } from './PolicyGridDraftActions';
import { discardPolicyGridCellEdits } from './policyGridDraft';

// Row buttons read this instead of the columns depending on it, so a save starting
// or ending does not rebuild every column of the grid.
const RowActionsDisabled = createContext(false);

// gridRowIsEditingSelector only reports row edit mode; this grid edits single cells.
const rowHasCellEdits = (apiRef: RefObject<GridApiPremium>, rowId: GridRowId) =>
  Boolean(gridEditRowsStateSelector(apiRef)[rowId]);

function RowActions({
  row,
  onEdit,
  onDelete,
}: {
  row: ActionDefinitionGridRow;
  onEdit: (actionName: string, action: ActionRequirement) => void;
  onDelete: (actionName: string) => void;
}) {
  // Only the row being edited re-renders when a cell edit starts or stops: toggling
  // the buttons (and their tooltips) of every row made each click noticeably slow.
  const apiRef = useGridApiContext();
  const rowEditing = useGridSelector(apiRef, rowHasCellEdits, row.id);
  const disabled = useContext(RowActionsDisabled) || rowEditing;
  return (
    <Stack direction="row" spacing={0.5}>
      <Tooltip title="Edit details">
        <IconButton
          size="small"
          aria-label={`Edit details ${row.actionName}`}
          disabled={disabled}
          onClick={() => onEdit(row.actionName, row.action)}
        >
          <EditIcon />
        </IconButton>
      </Tooltip>
      <DeleteRowAction
        label={row.actionName}
        disabled={disabled}
        onClick={() => onDelete(row.actionName)}
      />
    </Stack>
  );
}

function NoActionDefinitionsOverlay() {
  return (
    <Typography color="text.secondary" variant="body2">
      No action definitions configured.
    </Typography>
  );
}

const editableCellStyles = {
  '& .MuiDataGrid-cell--editable': {
    cursor: 'text',
    '&:hover': { bgcolor: 'action.hover' },
    '&:focus-within': {
      outline: '2px solid',
      outlineColor: 'primary.main',
    },
  },
};
const initialGridState = { pinnedColumns: { right: ['actions'] } };
const gridSlots = { noRowsOverlay: NoActionDefinitionsOverlay };

// Memoized with stable props, so the tab re-rendering (starting a cell edit, the
// change counter) does not re-render the grid and every one of its cells.
const ActionDefinitionsGrid = memo(function ActionDefinitionsGrid({
  apiRef,
  rows,
  columns,
  saving,
  onEditingChange,
  processRowUpdate,
  onError,
}: {
  apiRef: RefObject<GridApiPremium | null>;
  rows: ActionDefinitionGridRow[];
  columns: GridColDef<ActionDefinitionGridRow>[];
  saving: boolean;
  onEditingChange: (editing: boolean) => void;
  processRowUpdate: (row: ActionDefinitionGridRow) => ActionDefinitionGridRow;
  onError: (message: string) => void;
}) {
  const theme = useTheme();
  const styles = useMemo(() => v2DataGridStyles(theme), [theme]);
  const isCellEditable = useCallback(
    ({ row, field }: GridCellParams<ActionDefinitionGridRow>) =>
      !saving &&
      (field !== 'validity' || canEditActionValidity(row.action.validity)),
    [saving]
  );
  return (
    <Box sx={styles}>
      <DataGridPremium
        aria-label="Action Definitions"
        apiRef={apiRef}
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
        onCellDoubleClick={(_, event) => {
          event.defaultMuiPrevented = true;
        }}
        onCellEditStart={() => onEditingChange(true)}
        onCellEditStop={(params, event) => {
          if (params.reason === 'cellFocusOut')
            event.defaultMuiPrevented = true;
          if (params.reason === 'escapeKeyDown') onEditingChange(false);
        }}
        showToolbar
        autoHeight
        rows={rows}
        columns={columns}
        rowHeight={56}
        columnHeaderHeight={42}
        disableRowSelectionOnClick
        disableClipboardPaste
        disableColumnSorting
        disableAggregation
        disablePivoting
        disableRowGrouping
        hideFooter
        initialState={initialGridState}
        slots={gridSlots}
        isCellEditable={isCellEditable}
        processRowUpdate={processRowUpdate}
        sx={editableCellStyles}
        onProcessRowUpdateError={(error) =>
          onError(
            error instanceof Error
              ? error.message
              : 'The change could not be saved.'
          )
        }
      />
    </Box>
  );
});

export function ActionDefinitionsTab({
  policy,
  onPolicyChange,
}: {
  policy: EffectiveLocationPolicy;
  onPolicyChange: (policy: EffectiveLocationPolicy) => Promise<boolean>;
}) {
  const apiRef = useGridApiRef();
  const draft = usePolicyGridDraft(policy, onPolicyChange, '', false, apiRef);
  const [editing, setEditing] = useState(false);
  const [drawerDirty, setDrawerDirty] = useState(false);
  useUnsavedPolicyNavigation(drawerDirty || editing, draft.saving);
  const canClose = usePolicyTransitionGuard({
    dirty: drawerDirty,
    saving: draft.saving,
  });
  const usage = useMemo(() => getRequirementUsage(draft.value), [draft.value]);
  const previousRows = useRef<ActionDefinitionGridRow[]>([]);
  const rows = useMemo(
    () =>
      keepUnchangedActionDefinitionRows(
        previousRows.current,
        buildActionDefinitionGridRows(draft.value, usage)
      ),
    [draft.value, usage]
  );
  useEffect(() => {
    previousRows.current = rows;
  }, [rows]);
  // Re-rendering the grid takes a few hundred milliseconds, so after a cell edit it
  // keeps the rows it has and gets only the changed ones; it re-renders when rows
  // are added, removed or reordered.
  const [gridRows, setGridRows] = useState(rows);
  if (gridRows !== rows && !sameActionDefinitionRowIds(gridRows, rows))
    setGridRows(rows);
  useEffect(() => {
    const api = apiRef.current;
    if (!api) return;
    const changed = rows.filter((row) => api.getRow(row.id) !== row);
    if (changed.length) api.updateRows(changed);
  }, [apiRef, rows]);
  const {
    SidePanel: ActionSidePanel,
    openSidePanel,
    closeSidePanel,
    requestCloseSidePanel,
  } = useSidePanel({
    onBeforeClose: async () => {
      if (!(await canClose())) return false;
      setDrawerDirty(false);
      return true;
    },
  });
  const [workingAction, setWorkingAction] = useState<
    { actionName?: string; action?: ActionRequirement } | undefined
  >();
  const [editError, setEditError] = useState<string>();
  const saving = draft.saving;

  function openAddAction() {
    setWorkingAction(undefined);
    openSidePanel();
  }

  const openEditAction = useCallback(
    (actionName: string, action: ActionRequirement) => {
      setWorkingAction({ actionName, action });
      openSidePanel();
    },
    [openSidePanel]
  );

  const { stage } = draft;
  const deleteAction = useCallback(
    (actionName: string) =>
      stage((current) => {
        const actionDefinitions = { ...(current.actionDefinitions ?? {}) };
        delete actionDefinitions[actionName];
        return new EffectiveLocationPolicy({ ...current, actionDefinitions });
      }),
    [stage]
  );
  const columns = useMemo(
    () =>
      buildActionDefinitionGridColumns((row) => (
        <RowActions row={row} onEdit={openEditAction} onDelete={deleteAction} />
      )),
    [deleteAction, openEditAction]
  );

  const processRowUpdate = useCallback(
    (updated: ActionDefinitionGridRow) => {
      const candidate = actionDefinitionFromGridRow(updated);
      stage((current) =>
        clonePolicyWithActionDefinition(
          current,
          updated.actionName,
          updated.actionName,
          candidate
        )
      );
      setEditing(false);
      setEditError(undefined);
      return { ...updated, action: candidate };
    },
    [stage]
  );

  return (
    <Box>
      <SectionHeader
        title="Action Definitions"
        actions={
          <EditableActions onAdd={openAddAction} disabled={saving || editing} />
        }
      />

      {editError && (
        <Alert severity="error" sx={{ mb: 1 }}>
          {editError}
        </Alert>
      )}

      <PolicyGridDraftActions
        saveSuccessId={draft.saveSuccessId}
        changeCount={draft.changeCount}
        saving={saving}
        editing={editing}
        error={draft.error}
        onSave={() => void draft.save()}
        onCancel={() => {
          draft.cancel();
          if (apiRef.current) discardPolicyGridCellEdits(apiRef.current);
          setEditing(false);
          setEditError(undefined);
        }}
      />
      <RowActionsDisabled.Provider value={saving}>
        <ActionDefinitionsGrid
          apiRef={apiRef}
          rows={gridRows}
          columns={columns}
          saving={saving}
          onEditingChange={setEditing}
          processRowUpdate={processRowUpdate}
          onError={setEditError}
        />
      </RowActionsDisabled.Provider>

      <ActionSidePanel>
        <ActionDefinitionSidePanel
          key={workingAction?.actionName ?? 'new-action-definition'}
          actionName={workingAction?.actionName}
          action={workingAction?.action}
          saveLabel="Apply to draft"
          onDirtyChange={setDrawerDirty}
          existingActionNames={rows.map((row) => row.actionName)}
          onClose={requestCloseSidePanel}
          onSave={(previousName, actionName, action) => {
            draft.stage(
              clonePolicyWithActionDefinition(
                draft.value,
                previousName,
                actionName,
                action
              )
            );
            closeSidePanel();
            setDrawerDirty(false);
          }}
        />
      </ActionSidePanel>
    </Box>
  );
}
