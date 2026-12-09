import {
  Box,
  Button,
  FormControl,
  FormControlLabel,
  FormLabel,
  IconButton,
  Radio,
  RadioGroup,
  Stack,
  Switch,
  TextField,
  Typography,
} from '@mui/material';
import AddIcon from '@mui/icons-material/Add';
import ArrowDownwardIcon from '@mui/icons-material/ArrowDownward';
import ArrowUpwardIcon from '@mui/icons-material/ArrowUpward';
import DeleteOutlinedIcon from '@mui/icons-material/DeleteOutlined';
import { useId } from 'react';
import {
  addMatrixStage,
  defaultMatrixSchedule,
  matrixChildCarePhrase,
  matrixScheduleKinds,
  matrixStagePhrase,
  wholeScheduleDays,
} from './matrixSchedule';

export function MatrixScheduleFields({
  value,
  onChange,
}: {
  value: Record<string, unknown>;
  onChange: (value: Record<string, unknown>) => void;
}) {
  const id = useId();
  const staged =
    value.discriminator === 'DurationStagesRecurrencePolicy' ||
    value.discriminator === 'DurationStagesPerChildLocationRecurrencePolicy';
  const stages = (value.stages ?? []) as {
    delay: string;
    maxOccurrences?: number | null | string;
  }[];
  function stageChange(
    index: number,
    update: Partial<(typeof stages)[number]>
  ) {
    onChange({
      ...value,
      stages: stages.map((stage, i) =>
        i === index ? { ...stage, ...update } : stage
      ),
    });
  }
  function move(index: number, offset: number) {
    const next = [...stages];
    [next[index], next[index + offset]] = [next[index + offset], next[index]];
    onChange({ ...value, stages: next });
  }
  return (
    <Stack spacing={1}>
      <FormControl>
        <FormLabel id={`${id}-type`} className="ph-unmask">
          Schedule type
        </FormLabel>
        <RadioGroup
          aria-labelledby={`${id}-type`}
          value={value.discriminator}
          onChange={(_, kind) => {
            if (
              !window.confirm(
                'Changing schedule type replaces this schedule. Continue?'
              )
            )
              return;
            onChange(defaultMatrixSchedule(kind));
          }}
        >
          {matrixScheduleKinds.map((kind) => (
            <FormControlLabel
              key={kind.value}
              value={kind.value}
              sx={{ alignItems: 'flex-start', mt: 0.5 }}
              control={
                <Radio
                  size="small"
                  sx={{ pt: 0.25 }}
                  slotProps={{
                    input: {
                      // The option's name stays short; its explanation is
                      // read as the description.
                      'aria-label': kind.label,
                      'aria-describedby': `${id}-${kind.value}`,
                    },
                  }}
                />
              }
              label={
                <Box className="ph-unmask">
                  <Typography variant="body2">{kind.label}</Typography>
                  <Typography
                    id={`${id}-${kind.value}`}
                    variant="caption"
                    color="text.secondary"
                    sx={{ display: 'block' }}
                  >
                    {kind.description}
                  </Typography>
                </Box>
              }
            />
          ))}
        </RadioGroup>
      </FormControl>
      {staged ? (
        <>
          <Typography variant="caption" color="text.secondary">
            Stages run in order. When a stage's last occurrence is due, the next
            stage starts.
          </Typography>
          {stages.map((stage, index) => {
            const n = index + 1;
            const last = index === stages.length - 1;
            return (
              <Stack
                key={index}
                spacing={1.5}
                sx={{
                  border: 1,
                  borderColor: 'divider',
                  p: 1.5,
                  borderRadius: 1,
                }}
              >
                <Stack
                  direction="row"
                  sx={{ alignItems: 'center', justifyContent: 'space-between' }}
                >
                  <Typography variant="subtitle2">Stage {n}</Typography>
                  <Stack direction="row">
                    <IconButton
                      size="small"
                      aria-label={`Move stage ${n} up`}
                      disabled={index === 0}
                      onClick={() => move(index, -1)}
                    >
                      <ArrowUpwardIcon fontSize="small" />
                    </IconButton>
                    <IconButton
                      size="small"
                      aria-label={`Move stage ${n} down`}
                      disabled={last}
                      onClick={() => move(index, 1)}
                    >
                      <ArrowDownwardIcon fontSize="small" />
                    </IconButton>
                    <IconButton
                      size="small"
                      aria-label={`Remove stage ${n}`}
                      onClick={() =>
                        onChange({
                          ...value,
                          stages: stages.filter((_, i) => i !== index),
                        })
                      }
                    >
                      <DeleteOutlinedIcon fontSize="small" />
                    </IconButton>
                  </Stack>
                </Stack>
                <Stack direction="row" spacing={1}>
                  <TextField
                    label="Every (days)"
                    type="number"
                    size="small"
                    sx={{ flex: 1 }}
                    value={wholeScheduleDays(stage.delay) ?? ''}
                    onChange={(event) =>
                      stageChange(index, {
                        delay: `${event.target.value}.00:00:00`,
                      })
                    }
                    slotProps={{
                      htmlInput: {
                        min: 1,
                        step: 1,
                        'aria-label': `Stage ${n} every (days)`,
                      },
                    }}
                  />
                  {stage.maxOccurrences != null && (
                    <TextField
                      label="Number of times"
                      type="number"
                      size="small"
                      sx={{ flex: 1 }}
                      value={stage.maxOccurrences}
                      onChange={(event) =>
                        stageChange(index, {
                          maxOccurrences:
                            event.target.value === ''
                              ? ''
                              : Number(event.target.value),
                        })
                      }
                      slotProps={{
                        htmlInput: {
                          min: 0,
                          step: 1,
                          'aria-label': `Stage ${n} number of times`,
                        },
                      }}
                    />
                  )}
                </Stack>
                {/* Only the last stage may go on without a limit; an earlier
                    one keeps the switch so the problem can be fixed. */}
                {(last || stage.maxOccurrences == null) && (
                  <FormControlLabel
                    label="Repeat until the arrangement ends"
                    control={
                      <Switch
                        size="small"
                        checked={stage.maxOccurrences == null}
                        onChange={(_, checked) =>
                          stageChange(index, {
                            maxOccurrences: checked ? null : 1,
                          })
                        }
                        slotProps={{
                          input: {
                            'aria-label': `Stage ${n} repeats until the arrangement ends`,
                          },
                        }}
                      />
                    }
                  />
                )}
                <Typography variant="caption" color="text.secondary">
                  Due{' '}
                  {matrixStagePhrase(
                    wholeScheduleDays(stage.delay) === undefined
                      ? undefined
                      : stage.delay,
                    stage.maxOccurrences
                  )}
                  .
                </Typography>
              </Stack>
            );
          })}
          <Button
            startIcon={<AddIcon />}
            sx={{ alignSelf: 'flex-start' }}
            onClick={() =>
              onChange({ ...value, stages: addMatrixStage(stages) })
            }
          >
            Add stage
          </Button>
        </>
      ) : value.discriminator === 'ChildCareOccurrenceBasedRecurrencePolicy' ? (
        <ChildCareStayFields value={value} onChange={onChange} />
      ) : (
        <>
          <FormControlLabel
            label="No deadline"
            control={
              <Switch
                size="small"
                checked={value.delay == null}
                onChange={(_, checked) =>
                  onChange({
                    ...value,
                    delay: checked ? undefined : '0.00:00:00',
                  })
                }
              />
            }
          />
          {value.delay == null ? (
            <Typography variant="caption" color="text.secondary">
              Shows as due when the arrangement starts. Completing it at any
              time counts.
            </Typography>
          ) : (
            <TextField
              size="small"
              type="number"
              label="Days after the arrangement starts"
              helperText="Staff must complete it by then. 0 means the day it starts."
              value={wholeScheduleDays(value.delay) ?? ''}
              onChange={(event) =>
                onChange({ ...value, delay: `${event.target.value}.00:00:00` })
              }
              slotProps={{ htmlInput: { min: 0, step: 1 } }}
            />
          )}
        </>
      )}
    </Stack>
  );
}

function ChildCareStayFields({
  value,
  onChange,
}: {
  value: Record<string, unknown>;
  onChange: (value: Record<string, unknown>) => void;
}) {
  const frequency = value.frequency;
  const skip =
    typeof value.initialSkipCount === 'number' ? value.initialSkipCount : '';
  const phrase = matrixChildCarePhrase(
    wholeScheduleDays(value.delay) === undefined
      ? undefined
      : String(value.delay),
    frequency,
    value.initialSkipCount,
    value.positive
  );
  // A pattern of one stay leaves nothing to pick, so these wait for more.
  const single = frequency === 1;
  return (
    // Room between fields, so each hint reads as part of the field above it.
    <Stack spacing={2.5} sx={{ pt: 1 }}>
      <TextField
        size="small"
        type="number"
        label="Days to complete after a stay starts"
        helperText="0 means the same day."
        value={wholeScheduleDays(value.delay) ?? ''}
        onChange={(event) =>
          onChange({ ...value, delay: `${event.target.value}.00:00:00` })
        }
        slotProps={{ htmlInput: { min: 0, step: 1 } }}
      />
      <TextField
        size="small"
        type="number"
        label="Pattern repeats every (stays)"
        helperText="1 applies it to every stay; 3 uses a pattern of three stays."
        value={frequency ?? ''}
        onChange={(event) => {
          const next =
            event.target.value === '' ? '' : Number(event.target.value);
          // With one stay per pattern there is nothing to pick from.
          onChange(
            next === 1
              ? { ...value, frequency: 1, initialSkipCount: 0, positive: true }
              : { ...value, frequency: next }
          );
        }}
        slotProps={{ htmlInput: { min: 1, step: 1 } }}
      />
      <TextField
        size="small"
        type="number"
        label="Stay in the pattern"
        disabled={single}
        helperText={
          single
            ? 'Set the pattern to 2 or more stays to pick one of them.'
            : typeof frequency === 'number'
              ? `Which of the ${frequency} stays, from 1 to ${frequency}.`
              : undefined
        }
        // Stored as the stays skipped before it, shown from 1.
        value={skip === '' ? '' : skip + 1}
        onChange={(event) =>
          onChange({
            ...value,
            initialSkipCount:
              event.target.value === '' ? '' : Number(event.target.value) - 1,
          })
        }
        slotProps={{ htmlInput: { min: 1, step: 1 } }}
      />
      <FormControl disabled={single}>
        <FormLabel sx={{ typography: 'body2' }}>Applies to</FormLabel>
        <RadioGroup
          row
          value={value.positive === false ? 'others' : 'this'}
          onChange={(_, choice) =>
            onChange({ ...value, positive: choice === 'this' })
          }
        >
          <FormControlLabel
            value="this"
            control={<Radio size="small" />}
            label="That stay"
          />
          <FormControlLabel
            value="others"
            control={<Radio size="small" />}
            label="All other stays"
          />
        </RadioGroup>
      </FormControl>
      {phrase && (
        <Typography variant="caption" color="text.secondary">
          Due {phrase}.
        </Typography>
      )}
    </Stack>
  );
}
