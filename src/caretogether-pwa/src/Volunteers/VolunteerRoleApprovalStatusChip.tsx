import { Chip, SxProps, Theme } from '@mui/material';
import {
  formatUtcDateOnly,
  isDateOnlyRangeCurrent,
} from '../Utilities/dateUtils';
import {
  DateOnlyTimelineOfRoleApprovalStatus,
  RoleApprovalStatus,
} from '../GeneratedClient';
import {
  isRoleApprovalStatusVisibleInSummary,
  roleApprovalStatusChipColor,
  roleApprovalStatusLabel,
} from './roleApprovalStatusPresentation';

type VolunteerRoleApprovalStatusChipProps = {
  currentStatus?: RoleApprovalStatus;
  personName?: string;
  roleName: string;
  statusLabel?: string;
  status?: DateOnlyTimelineOfRoleApprovalStatus;
  sx?: SxProps<Theme> | undefined;
};

const FUTURE_CUTOFF = new Date(3000, 0, 1);

export function VolunteerRoleApprovalStatusChip({
  currentStatus,
  personName,
  roleName,
  statusLabel,
  status,
  sx,
}: VolunteerRoleApprovalStatusChipProps) {
  const currentStatusRange = status?.ranges?.find((range) =>
    isDateOnlyRangeCurrent(range)
  );
  const currentStatusValue = currentStatus ?? currentStatusRange?.tag;
  if (
    currentStatusValue == null ||
    !isRoleApprovalStatusVisibleInSummary(currentStatusValue)
  ) {
    return null;
  }

  const expiresAt = currentStatusRange?.end;
  const label =
    expiresAt && expiresAt < FUTURE_CUTOFF
      ? `${statusLabel ?? `${roleApprovalStatusLabel(currentStatusValue)} ${roleName}`} until ${formatUtcDateOnly(expiresAt)}`
      : (statusLabel ?? `${roleApprovalStatusLabel(currentStatusValue)} ${roleName}`);

  return (
    <Chip
      size="small"
      color={roleApprovalStatusChipColor(currentStatusValue)}
      sx={sx}
      label={personName ? `${personName}: ${label}` : label}
    />
  );
}
