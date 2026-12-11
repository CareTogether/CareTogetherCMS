import {
  Alert,
  Box,
  Button,
  Divider,
  Drawer,
  FormControl,
  FormControlLabel,
  FormLabel,
  IconButton,
  Radio,
  RadioGroup,
  Stack,
  ToggleButton,
  ToggleButtonGroup,
  Typography,
} from '@mui/material';
import CloseIcon from '@mui/icons-material/Close';
import DeleteOutlineIcon from '@mui/icons-material/DeleteOutlined';
import {
  useId,
  useRef,
  useState,
  type KeyboardEvent,
  type SyntheticEvent,
} from 'react';
import type { GridRenderEditCellParams } from '@mui/x-data-grid-premium';
import {
  matrixPhases,
  type MatrixEdit,
  type MatrixRequirement,
  type MatrixScope,
} from './casePolicyMatrix';
import { defaultMatrixSchedule, scheduleValidation } from './matrixSchedule';
import { MatrixScheduleFields } from './MatrixScheduleFields';
import { variantScheduleSummary } from './arrangementVariantRequirements';
import type { ActionPhaseResolution } from './casePolicyActionPhases';
import { CancelButton } from '../../../../Generic/CancelButton';

export function MatrixRequirementFields({
  value,
  index = 0,
  occupied,
  phaseLocked = false,
  phaseAsHeading = false,
  onChange,
  onRemove,
}: {
  value: Omit<MatrixEdit, 'phase'> & { phase: MatrixEdit['phase'] | '' };
  index?: number;
  occupied: ReadonlySet<MatrixEdit['phase']>;
  phaseLocked?: boolean;
  /** Shows a phase that cannot change as a heading instead of radio buttons. */
  phaseAsHeading?: boolean;
  onChange: (changes: Partial<MatrixEdit>) => void;
  /** Shown when the cell has more than one requirement to remove from. */
  onRemove?: () => void;
}) {
  const editorId = useId();
  return (
    <>
      {/* A phase that cannot change is a heading, not a set of radio buttons. */}
      {phaseAsHeading && phaseLocked && value.phase ? (
        <Stack
          direction="row"
          sx={{ alignItems: 'center', justifyContent: 'space-between' }}
        >
          <Typography variant="subtitle2" component="h3">
            {value.phase} requirement
          </Typography>
          {onRemove && (
            <IconButton
              size="small"
              aria-label={`Remove ${value.phase} requirement`}
              onClick={onRemove}
            >
              <DeleteOutlineIcon fontSize="small" />
            </IconButton>
          )}
        </Stack>
      ) : (
        <FormControl component="fieldset" sx={{ minWidth: 0 }}>
          <FormLabel component="legend" id={`${editorId}-${index}-phase`}>
            {`Requirement ${index + 1} phase`}
          </FormLabel>
          <RadioGroup
            row
            aria-labelledby={`${editorId}-${index}-phase`}
            name={`${editorId}-${index}-phase`}
            value={value.phase}
            onChange={(event) => {
              const phase = event.target.value as MatrixEdit['phase'];
              if (
                value.phase === 'Monitoring' &&
                phase !== 'Monitoring' &&
                !window.confirm(
                  'Changing phase removes this monitoring schedule. Continue?'
                )
              )
                return;
              onChange({
                phase,
                recurrence:
                  phase === 'Monitoring' ? value.recurrence : undefined,
                schedule:
                  phase === 'Monitoring'
                    ? (value.schedule ?? defaultMatrixSchedule())
                    : undefined,
              });
            }}
          >
            {matrixPhases.map((phase) => (
              <FormControlLabel
                key={phase}
                value={phase}
                control={<Radio size="small" />}
                label={phase}
                disabled={
                  phase !== value.phase && (phaseLocked || occupied.has(phase))
                }
              />
            ))}
          </RadioGroup>
        </FormControl>
      )}
      <Stack spacing={0.5} sx={{ alignItems: 'flex-start' }}>
        <ToggleButtonGroup
          exclusive
          size="small"
          color="primary"
          value={value.isRequired ? 'required' : 'optional'}
          onChange={(_event, choice: 'required' | 'optional' | null) => {
            if (choice) onChange({ isRequired: choice === 'required' });
          }}
          aria-label={`Requirement ${index + 1} completion`}
          aria-describedby={`${editorId}-${index}-completion`}
        >
          <ToggleButton value="required" sx={{ px: 2 }}>
            Required
          </ToggleButton>
          <ToggleButton value="optional" sx={{ px: 2 }}>
            Optional
          </ToggleButton>
        </ToggleButtonGroup>
        <Typography
          id={`${editorId}-${index}-completion`}
          variant="caption"
          color="text.secondary"
        >
          {value.isRequired
            ? 'Staff must complete this action.'
            : 'Staff see this action, but do not have to complete it.'}
        </Typography>
      </Stack>
      {value.phase === 'Monitoring' && (
        <MatrixScheduleFields
          value={value.schedule ?? value.recurrence!.toJSON()}
          onChange={(schedule) => onChange({ schedule })}
        />
      )}
    </>
  );
}

function ScopeLine({ name, kind }: { name: string; kind?: string }) {
  return (
    <Typography variant="body2" color="text.secondary">
      <Box component="span" sx={{ fontWeight: 500, color: 'text.primary' }}>
        {name}
      </Box>
      {kind && (
        <>
          {' '}
          <span className="ph-unmask">({kind})</span>
        </>
      )}
    </Typography>
  );
}

export function CasePolicyMatrixCellEditor({
  params,
  requirements,
  shared,
  scopeLabel,
  scope,
  phaseResolution,
  onFinished,
}: {
  params: GridRenderEditCellParams;
  requirements: MatrixRequirement[];
  shared: MatrixRequirement[];
  /** Names the panel for assistive technology. */
  scopeLabel: string;
  scope: MatrixScope;
  phaseResolution: ActionPhaseResolution;
  onFinished: () => void;
}) {
  const initial = requirements
    .filter((item) => !item.readOnlyReason)
    .map(({ id, phase, isRequired, recurrence }) => ({
      id,
      phase,
      isRequired,
      recurrence,
    }));
  const [values, setValues] = useState<MatrixEdit[]>(initial);
  const [error, setError] = useState<string>();
  const nextId = useRef(0);
  const protectedRows = requirements.filter((item) => item.readOnlyReason);
  const occupied = new Set(
    [...protectedRows, ...values].map((item) => item.phase)
  );
  const available = matrixPhases.filter(
    (phase) =>
      !occupied.has(phase) &&
      (phaseResolution.status === 'unused'
        ? values.length === 0
        : phaseResolution.status === 'single' &&
          phase === phaseResolution.phase)
  );
  const preserveAssignments =
    phaseResolution.status === 'conflict' ||
    phaseResolution.status === 'ambiguous';
  const invalid = values
    .map((item) =>
      item.phase === 'Monitoring'
        ? scheduleValidation(item.schedule ?? item.recurrence?.toJSON())
        : undefined
    )
    .find(Boolean);
  function update(index: number, value: Partial<MatrixEdit>) {
    setValues((current) =>
      current.map((item, i) => (i === index ? { ...item, ...value } : item))
    );
  }
  function cancel() {
    params.api.stopCellEditMode({
      id: params.id,
      field: params.field,
      ignoreModifications: true,
    });
    onFinished();
    params.api.setCellFocus(params.id, params.field);
  }
  async function apply() {
    try {
      const valid = await params.api.setEditCellValue({
        id: params.id,
        field: params.field,
        value: values,
      });
      if (valid === false) return;
      params.api.stopCellEditMode({ id: params.id, field: params.field });
      params.api.setCellFocus(params.id, params.field);
    } catch (value) {
      setError(
        value instanceof Error
          ? value.message
          : 'The cell could not be applied.'
      );
    }
  }
  const title = `${String(params.id)} — ${scopeLabel}`;
  const changed = JSON.stringify(values) !== JSON.stringify(initial);
  return (
    <Drawer
      open
      anchor="right"
      // Escape cancels; a click outside cancels only when nothing was changed.
      onClose={(_, reason) => {
        if (reason === 'backdropClick' && changed) return;
        cancel();
      }}
      // Above the app bar, which otherwise covers the panel's title.
      sx={{ zIndex: (theme) => theme.zIndex.drawer + 2 }}
      slotProps={{
        paper: {
          role: 'dialog',
          'aria-label': `Edit ${title}`,
          // The panel renders in a portal, but React still bubbles its events
          // to the grid cell, where they would end the edit or move focus.
          // That also keeps Escape from the drawer, so it is handled here.
          onKeyDown: (event: KeyboardEvent) => {
            event.stopPropagation();
            if (event.key !== 'Escape') return;
            event.preventDefault();
            cancel();
          },
          onClick: (event: SyntheticEvent) => event.stopPropagation(),
          sx: {
            width: { xs: '100vw', sm: 600 },
            maxWidth: '100vw',
            boxSizing: 'border-box',
            display: 'flex',
            flexDirection: 'column',
          },
        },
      }}
    >
      <Stack
        direction="row"
        sx={{
          alignItems: 'flex-start',
          justifyContent: 'space-between',
          gap: 1,
          p: 2,
        }}
      >
        {/* The action, then the column's scope, one level per line as in the
            matrix headers. */}
        <Stack sx={{ minWidth: 0 }}>
          <Typography variant="h6" component="h2">
            {String(params.id)}
          </Typography>
          <ScopeLine name={scope.arrangement} kind="arrangement type" />
          {scope.functionName ? (
            <>
              <ScopeLine name={scope.functionName} kind="function" />
              <ScopeLine name={scope.label + ' Policy'} kind="variant" />
            </>
          ) : (
            <ScopeLine name={scope.label + ' Policy'} />
          )}
        </Stack>
        <IconButton aria-label="Close" onClick={cancel}>
          <CloseIcon />
        </IconButton>
      </Stack>
      <Box sx={{ flex: 1, minHeight: 0, overflowY: 'auto', px: 2, pb: 2 }}>
        <Stack spacing={2}>
          {/* Only when the action's phase limits what can be changed here. */}
          {preserveAssignments && phaseResolution.message && (
            <Alert severity="warning">{phaseResolution.message}</Alert>
          )}
          {shared.map((item) => (
            <Typography key={item.id} variant="body2" color="primary">
              Base · {item.phase} · {item.isRequired ? 'Required' : 'Optional'}{' '}
              (edit in the All Function Variants Policy column)
            </Typography>
          ))}
          {protectedRows.map((item) => (
            <Alert severity="info" key={item.id}>
              {item.phase} · {item.isRequired ? 'Required' : 'Optional'} ·{' '}
              {item.readOnlyReason}
              {item.phase === 'Monitoring' &&
                variantScheduleSummary(item.recurrence).map((line, index) => (
                  <Typography
                    variant="caption"
                    sx={{ display: 'block' }}
                    key={index}
                  >
                    {line}
                  </Typography>
                ))}
            </Alert>
          ))}
          {values.length === 0 && (
            <Typography variant="body2">
              Not used in this scope
              {protectedRows.length
                ? ' except for the protected contributions above'
                : ''}
              .
            </Typography>
          )}
          {values.map((item, index) => (
            <Stack key={item.id} spacing={2}>
              {index > 0 && <Divider />}
              <MatrixRequirementFields
                value={item}
                index={index}
                occupied={occupied}
                phaseLocked={phaseResolution.status !== 'unused'}
                phaseAsHeading
                onChange={(changes) => update(index, changes)}
                onRemove={
                  values.length > 1 && !preserveAssignments
                    ? () =>
                        setValues((current) =>
                          current.filter((_, i) => i !== index)
                        )
                    : undefined
                }
              />
            </Stack>
          ))}
          <Stack direction="row" spacing={1} sx={{ flexWrap: 'wrap' }}>
            {available.map((phase) => (
              <Button
                key={phase}
                onClick={() =>
                  setValues((current) => [
                    ...current,
                    {
                      id: 'new-' + nextId.current++,
                      phase,
                      isRequired: true,
                      schedule:
                        phase === 'Monitoring'
                          ? defaultMatrixSchedule()
                          : undefined,
                    },
                  ])
                }
              >
                Add {phase}
              </Button>
            ))}
          </Stack>
          {(invalid || error) && (
            <Alert severity="error">{invalid || error}</Alert>
          )}
        </Stack>
      </Box>
      <Stack
        direction="row"
        spacing={1}
        sx={{
          alignItems: 'center',
          p: 2,
          borderTop: 1,
          borderColor: 'divider',
        }}
      >
        {/* Empties the cell: the action is not used in this scope. */}
        <Button
          color="error"
          startIcon={<DeleteOutlineIcon />}
          disabled={preserveAssignments || values.length === 0}
          onClick={() => setValues([])}
        >
          Clear cell
        </Button>
        <Box sx={{ flex: 1 }} />
        <CancelButton onClick={cancel}>Cancel</CancelButton>
        <Button
          variant="contained"
          disabled={
            phaseResolution.status === 'ambiguous' || !!invalid || !changed
          }
          onClick={() => void apply()}
        >
          Apply to draft
        </Button>
      </Stack>
    </Drawer>
  );
}
