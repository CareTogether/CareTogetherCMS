import {
  Box,
  Card,
  CardActionArea,
  LinearProgress,
  Stack,
  Tooltip,
  Typography,
} from '@mui/material';
import { alpha, Theme } from '@mui/material/styles';
import { format } from 'date-fns';
import { convertUtcDateToLocalDate } from '../Utilities/dateUtils';
import {
  roleApprovalStatusChipColor,
  roleApprovalStatusLabel,
} from '../Volunteers/roleApprovalStatusPresentation';
import type {
  RemovedRoleSummary,
  RoleSummaryCard,
} from './roleSummaryViewModel';

type RoleSummaryCardV2Props = {
  card: RoleSummaryCard | RemovedRoleSummary;
  onClick?: () => void;
};

function statusSx(status: RoleSummaryCard['status']) {
  return (theme: Theme) => {
    const color = roleApprovalStatusChipColor(status);

    if (color === 'default') {
      return {
        backgroundColor: theme.palette.action.hover,
        borderColor: theme.palette.divider,
      };
    }

    return {
      backgroundColor: alpha(theme.palette[color].main, 0.06),
      borderColor: alpha(theme.palette[color].main, 0.28),
    };
  };
}

function isRemovedRoleSummary(
  card: RoleSummaryCard | RemovedRoleSummary
): card is RemovedRoleSummary {
  return !('status' in card);
}

function statusLabel(card: RoleSummaryCard) {
  const label = roleApprovalStatusLabel(card.status);

  return card.effectiveDate
    ? `${label} • ${format(convertUtcDateToLocalDate(card.effectiveDate), 'MMM d, yyyy')}`
    : label;
}

function removedStatusLabel(card: RemovedRoleSummary) {
  return card.roleRemoval.effectiveSince
    ? `Removed • ${format(
        convertUtcDateToLocalDate(card.roleRemoval.effectiveSince),
        'MMM d, yyyy'
      )}`
    : 'Removed';
}

export function RoleSummaryCardV2({ card, onClick }: RoleSummaryCardV2Props) {
  const removed = isRemovedRoleSummary(card);
  const content = (
    <Stack spacing={1}>
      <Stack spacing={0.25}>
        <Typography color="text.secondary" variant="body2">
          {card.subject.label}
        </Typography>
        <Typography
          className="ph-unmask"
          color={removed ? 'text.secondary' : 'text.primary'}
          variant="body2"
          sx={{ fontWeight: 600 }}
        >
          {card.roleName}
        </Typography>
        <Typography color="text.secondary" variant="caption">
          {removed ? removedStatusLabel(card) : statusLabel(card)}
        </Typography>
      </Stack>

      {removed ? (
        <Box
          sx={{
            height: 5,
            borderRadius: 999,
            bgcolor: 'action.disabledBackground',
          }}
        />
      ) : (
        <LinearProgress
          aria-label={`${card.completionPercentage}% complete`}
          variant="determinate"
          value={card.completionPercentage}
          sx={{ height: 5, borderRadius: 999 }}
        />
      )}
    </Stack>
  );

  const roleSummaryCard = (
    <Card
      variant="outlined"
      sx={[
        {
          width: 240,
          flex: '0 0 auto',
          transition: (theme) =>
            theme.transitions.create(['box-shadow', 'transform'], {
              duration: theme.transitions.duration.shortest,
            }),
        },
        removed
          ? {
              bgcolor: 'action.hover',
              borderColor: 'divider',
            }
          : statusSx(card.status),
        onClick
          ? {
              '&:hover': {
                boxShadow: 2,
                transform: 'translateY(-1px)',
              },
              '&:focus-within': {
                boxShadow: 2,
              },
            }
          : {},
      ]}
    >
      {onClick ? (
        <CardActionArea
          className="ct-role-summary-card-action"
          onClick={onClick}
          sx={{ height: '100%', p: 1.5, cursor: 'pointer' }}
        >
          {content}
        </CardActionArea>
      ) : (
        <Box sx={{ p: 1.5 }}>{content}</Box>
      )}
    </Card>
  );

  return (
    <Tooltip
      title="See details"
      slotProps={{ tooltip: { className: 'ph-unmask' } }}
    >
      {roleSummaryCard}
    </Tooltip>
  );
}
