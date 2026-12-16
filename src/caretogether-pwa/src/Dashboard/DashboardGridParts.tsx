import {
  Button,
  Chip,
  MenuItem,
  Select,
  Stack,
  Typography,
} from '@mui/material';
import { alpha } from '@mui/material/styles';
import type { ReactNode } from 'react';
import { v2Typography } from '../Families/v2Typography';
import { formatUtcDateOnly } from '../Utilities/dateUtils';
import { DashboardSnoozeButton } from './DashboardSnoozeButton';
import type { RequirementGridRow } from './dashboardGridRows';
import {
  requirementWindowDays,
  type RequirementWindowDays,
} from './dashboardPreferences';

export type DashboardRowSnoozeActions = {
  onSnooze?: (token: string) => void;
  onUnsnooze: (token: string) => void;
};

export type DashboardChipTone = 'critical' | 'error' | 'warning' | 'neutral';

export function CellText({ children }: { children: ReactNode }) {
  return (
    <Typography {...v2Typography.browserCell} noWrap>
      {children}
    </Typography>
  );
}

export function CalendarDate({ date }: { date: string }) {
  return <time dateTime={date}>{formatUtcDateOnly(new Date(date))}</time>;
}

export function ReturnTime({ wakeAt }: { wakeAt: number }) {
  const date = new Date(wakeAt);
  return <time dateTime={date.toISOString()}>{date.toLocaleString()}</time>;
}

export function MatchCount({ count }: { count: number }) {
  if (count <= 1) return null;

  return (
    <Typography
      component="span"
      variant="body2"
      color="text.secondary"
      sx={{ ml: 0.75 }}
    >
      ×{count}
    </Typography>
  );
}

export function DashboardChip({
  label,
  tone,
}: {
  label: ReactNode;
  tone: DashboardChipTone;
}) {
  return (
    <Chip
      size="small"
      label={label}
      color={tone === 'critical' ? 'error' : 'default'}
      sx={[
        { fontWeight: 600, fontVariantNumeric: 'tabular-nums' },
        tone === 'error' && {
          color: 'error.dark',
          bgcolor: (theme) => alpha(theme.palette.error.main, 0.12),
        },
        tone === 'warning' && {
          color: 'warning.dark',
          bgcolor: (theme) => alpha(theme.palette.warning.main, 0.16),
        },
      ]}
    />
  );
}

export function DateCaption({ label, date }: { label: string; date: string }) {
  return (
    <Typography variant="caption" color="text.secondary">
      <span className="ph-unmask">{label}</span> <CalendarDate date={date} />
    </Typography>
  );
}

export function DashboardRowSnoozeAction({
  title,
  snoozeToken,
  wakeAt,
  actions,
}: {
  title: string;
  snoozeToken: string | undefined;
  wakeAt: number | undefined;
  actions: DashboardRowSnoozeActions;
}) {
  if (!snoozeToken) return null;

  if (wakeAt !== undefined) {
    return (
      <Button
        size="small"
        aria-label={`Unsnooze ${title}`}
        onClick={() => actions.onUnsnooze(snoozeToken)}
        sx={{ minHeight: { xs: 44, sm: 'auto' } }}
      >
        <span className="ph-unmask">Unsnooze</span>
      </Button>
    );
  }

  const { onSnooze } = actions;
  if (!onSnooze) return null;

  return (
    <DashboardSnoozeButton
      title={title}
      onClick={() => onSnooze(snoozeToken)}
    />
  );
}

export function DashboardListDetails({ children }: { children: ReactNode }) {
  return (
    <Typography
      variant="body2"
      color="text.secondary"
      sx={{ overflowWrap: 'anywhere' }}
    >
      {children}
    </Typography>
  );
}

export function DashboardGridListItem({
  title,
  details,
  meta,
  wakeAt,
  action,
}: {
  title: ReactNode;
  details: ReactNode;
  meta: ReactNode;
  wakeAt: number | undefined;
  action: ReactNode;
}) {
  return (
    <Stack
      direction="row"
      spacing={1}
      sx={{
        width: '100%',
        alignItems: 'center',
        whiteSpace: 'normal',
      }}
    >
      <Stack spacing={0.5} sx={{ flex: 1, minWidth: 0 }}>
        <Typography
          variant="body2"
          sx={{ fontWeight: 600, overflowWrap: 'anywhere' }}
        >
          {title}
        </Typography>
        {details}
        <Stack
          direction="row"
          spacing={1}
          useFlexGap
          sx={{ alignItems: 'center', flexWrap: 'wrap' }}
        >
          {meta}
        </Stack>
        {wakeAt !== undefined && (
          <Typography variant="caption" color="text.secondary">
            <span className="ph-unmask">Returns</span>{' '}
            <ReturnTime wakeAt={wakeAt} />
          </Typography>
        )}
      </Stack>
      {action}
    </Stack>
  );
}

export function RequirementListItem({
  row,
  chip,
  actions,
}: {
  row: RequirementGridRow;
  chip: ReactNode;
  actions: DashboardRowSnoozeActions;
}) {
  return (
    <DashboardGridListItem
      title={
        <>
          {row.requirementName}
          <MatchCount count={row.count} />
        </>
      }
      details={
        <DashboardListDetails>
          {row.familyName} · {row.arrangementType}
        </DashboardListDetails>
      }
      meta={
        <>
          {chip}
          <DateCaption label="Due" date={row.occurrenceDate} />
        </>
      }
      wakeAt={row.wakeAt}
      action={
        <DashboardRowSnoozeAction
          title={row.requirementName}
          snoozeToken={row.snoozeToken}
          wakeAt={row.wakeAt}
          actions={actions}
        />
      }
    />
  );
}

export function DashboardNextDaysSelect({
  label,
  value,
  onChange,
}: {
  label: string;
  value: RequirementWindowDays;
  onChange: (days: RequirementWindowDays) => void;
}) {
  return (
    <Select
      size="small"
      value={value}
      className="ph-unmask"
      inputProps={{ 'aria-label': label }}
      sx={{ minHeight: { xs: 44, sm: 'auto' } }}
      onChange={({ target: { value: next } }) => {
        const days = requirementWindowDays.find(
          (option) => String(option) === String(next)
        );
        if (days) onChange(days);
      }}
    >
      {requirementWindowDays.map((days) => (
        <MenuItem key={days} value={days} className="ph-unmask">
          Next {days} days
        </MenuItem>
      ))}
    </Select>
  );
}
