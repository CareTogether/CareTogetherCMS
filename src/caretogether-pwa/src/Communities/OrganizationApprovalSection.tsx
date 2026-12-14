import { Close as CloseIcon } from '@mui/icons-material';
import {
  Alert,
  Box,
  Button,
  Card,
  CardActionArea,
  Chip,
  Drawer,
  IconButton,
  LinearProgress,
  Stack,
  Typography,
} from '@mui/material';
import { alpha, Theme } from '@mui/material/styles';
import { format } from 'date-fns';
import { Fragment, useState } from 'react';
import {
  CommunityInfo,
  EffectiveLocationPolicy,
  Permission,
  RoleRemovalReason,
} from '../GeneratedClient';
import { ApprovalLedgerSection } from '../Approvals/ApprovalLedgerSection';
import { uniqueMatch } from '../Hooks/workResolutionTarget';
import { WorkResolutionFocus } from '../Generic/WorkResolutionFocus';
import type { ApprovalLedgerRow } from '../Approvals/approvalLedgerViewModel';
import { ApprovalLedgerStatusChip } from '../Approvals/ApprovalLedgerStatusChip';
import { v2Typography } from '../Families/v2Typography';
import { useBackdrop } from '../Hooks/useBackdrop';
import { convertUtcDateToLocalDate } from '../Utilities/dateUtils';
import { useOrganizationApprovalsModel } from '../Model/OrganizationApprovalsModel';
import { useCommunityPermissions } from '../Model/SessionModel';
import {
  roleApprovalStatusChipColor,
  roleApprovalStatusLabel,
} from '../Volunteers/roleApprovalStatusPresentation';
import { OrganizationApprovalDetailsDrawerV2 } from './OrganizationApprovalDetailsDrawerV2';
import {
  OrganizationRoleSummaryCard,
  OrganizationApprovalViewModel,
  RemovedOrganizationRoleSummary,
} from './useOrganizationApprovalViewModel';

type SelectedRole =
  | { kind: 'active'; card: OrganizationRoleSummaryCard }
  | { kind: 'removed'; card: RemovedOrganizationRoleSummary };

function activeCardSx(status: OrganizationRoleSummaryCard['status']) {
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

function OrganizationRoleCard({
  card,
  organizationName,
  onClick,
}: {
  card: OrganizationRoleSummaryCard | RemovedOrganizationRoleSummary;
  organizationName: string;
  onClick: () => void;
}) {
  const removed = 'roleRemoval' in card;
  const statusLabel = removed
    ? card.roleRemoval.effectiveSince
      ? `Removed • ${format(
          convertUtcDateToLocalDate(card.roleRemoval.effectiveSince),
          'MMM d, yyyy'
        )}`
      : 'Removed'
    : [
        roleApprovalStatusLabel(card.status),
        card.effectiveDate
          ? format(convertUtcDateToLocalDate(card.effectiveDate), 'MMM d, yyyy')
          : undefined,
      ]
        .filter(Boolean)
        .join(' • ');

  return (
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
          '&:hover': { boxShadow: 2, transform: 'translateY(-1px)' },
          '&:focus-within': { boxShadow: 2 },
        },
        removed
          ? { bgcolor: 'action.hover', borderColor: 'divider' }
          : activeCardSx(card.status),
      ]}
    >
      <CardActionArea onClick={onClick} sx={{ height: '100%', p: 1.5 }}>
        <Stack spacing={1}>
          <Stack spacing={0.25}>
            <Typography color="text.secondary" variant="body2">
              {organizationName}
            </Typography>
            <Typography
              className="ph-unmask"
              color={removed ? 'text.secondary' : 'text.primary'}
              variant="body2"
              sx={{ fontWeight: 600 }}
            >
              {card.roleName}
            </Typography>
            <Typography
              className="ph-unmask"
              color="text.secondary"
              variant="caption"
            >
              {statusLabel}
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
      </CardActionArea>
    </Card>
  );
}

function OrganizationRoleDetailsDrawer({
  communityInfo,
  selectedRole,
  onClose,
}: {
  communityInfo: CommunityInfo;
  selectedRole: SelectedRole | null;
  onClose: () => void;
}) {
  const permissions = useCommunityPermissions(communityInfo);
  const model = useOrganizationApprovalsModel();
  const withBackdrop = useBackdrop();
  const card = selectedRole?.card;
  const activeCard =
    selectedRole?.kind === 'active' ? selectedRole.card : undefined;
  const removed = selectedRole?.kind === 'removed';
  const requirements = activeCard?.requirements ?? [];

  async function updateParticipation() {
    if (!card) return;
    await withBackdrop(() =>
      removed
        ? model.resetRole(communityInfo.community.id, card.roleName)
        : model.removeRole(
            communityInfo.community.id,
            card.roleName,
            RoleRemovalReason.OptOut
          )
    );
    onClose();
  }

  return (
    <Drawer
      anchor="right"
      aria-labelledby="organization-role-details-title"
      open={selectedRole !== null}
      onClose={onClose}
      slotProps={{
        paper: {
          sx: {
            width: { xs: '100%', sm: 500, md: 560 },
            p: 2,
            pt: { xs: 7, sm: 8, md: 6 },
          },
        },
      }}
    >
      {card && (
        <Stack spacing={2}>
          <Box
            sx={{
              display: 'flex',
              alignItems: 'flex-start',
              justifyContent: 'space-between',
              gap: 1,
            }}
          >
            <Box sx={{ minWidth: 0, flex: 1 }}>
              <Typography
                {...v2Typography.fieldLabel}
                sx={[
                  v2Typography.fieldLabel.sx,
                  { textTransform: 'uppercase' },
                ]}
              >
                Organization Role
              </Typography>
              <Typography
                className="ph-unmask"
                id="organization-role-details-title"
                {...v2Typography.workspaceTitle}
              >
                {card.roleName}
              </Typography>
              {activeCard && (
                <Chip
                  className="ph-unmask"
                  color={roleApprovalStatusChipColor(activeCard.status)}
                  label={roleApprovalStatusLabel(activeCard.status)}
                  size="small"
                  sx={{ mt: 1 }}
                />
              )}
              {removed && (
                <Chip
                  className="ph-unmask"
                  label="Removed"
                  size="small"
                  sx={{ mt: 1 }}
                />
              )}
            </Box>
            <IconButton aria-label="close role details" onClick={onClose}>
              <CloseIcon />
            </IconButton>
          </Box>

          {activeCard && (
            <Stack spacing={1}>
              <Typography {...v2Typography.sectionTitle}>
                Requirements
              </Typography>
              {requirements.length === 0 ? (
                <Typography {...v2Typography.secondaryValue}>
                  No requirements to display.
                </Typography>
              ) : (
                requirements.map((requirement: ApprovalLedgerRow) => (
                  <Box
                    key={requirement.id}
                    sx={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: 1,
                      borderBottom: 1,
                      borderColor: 'divider',
                      py: 1,
                    }}
                  >
                    <Typography
                      className="ph-unmask"
                      {...v2Typography.browserCell}
                    >
                      {requirement.requirementName}
                    </Typography>
                    <ApprovalLedgerStatusChip row={requirement} />
                  </Box>
                ))
              )}
            </Stack>
          )}

          {permissions(Permission.EditOrganizationRoleParticipation) && (
            <Button
              color={removed ? 'primary' : 'error'}
              variant="contained"
              onClick={() => void updateParticipation()}
            >
              {removed ? 'Restore Role' : 'Opt Out'}
            </Button>
          )}
        </Stack>
      )}
    </Drawer>
  );
}

export function OrganizationApprovalSection({
  communityInfo,
  policy,
  viewModel,
  linkedRow,
  onLinkedRowClose,
}: {
  communityInfo: CommunityInfo;
  policy: EffectiveLocationPolicy;
  viewModel: OrganizationApprovalViewModel;
  linkedRow?: ApprovalLedgerRow;
  onLinkedRowClose?: () => void;
}) {
  const permissions = useCommunityPermissions(communityInfo);
  const { approvalLedgerRows } = viewModel;
  const configuredRoles = Object.keys(
    policy.organizationApprovalPolicy?.organizationRoles ?? {}
  );

  if (configuredRoles.length === 0) return null;

  const canViewProgress = permissions(Permission.ViewApprovalProgress);
  if (!canViewProgress) return null;

  return (
    <Stack spacing={2}>
      {canViewProgress && (
        <ApprovalLedgerSection
          rows={approvalLedgerRows}
          linkedRow={linkedRow}
          onLinkedRowClose={onLinkedRowClose}
          renderDetailsDrawer={(row, open, onClose) => (
            <OrganizationApprovalDetailsDrawerV2
              communityInfo={communityInfo}
              policy={policy}
              row={row}
              open={open}
              onClose={onClose}
            />
          )}
        />
      )}

      {canViewProgress && approvalLedgerRows.length === 0 && (
        <Alert severity="info">
          There are no approval requirements to display yet.
        </Alert>
      )}
    </Stack>
  );
}

export function OrganizationApprovalRoleSummaryCards({
  communityInfo,
  viewModel,
  linkedRoleName,
  onLinkedRoleClose,
}: {
  communityInfo: CommunityInfo;
  viewModel: OrganizationApprovalViewModel;
  linkedRoleName?: string;
  onLinkedRoleClose?: () => void;
}) {
  const permissions = useCommunityPermissions(communityInfo);
  const [selectedRole, setSelectedRole] = useState<SelectedRole | null>(null);
  const { removedRoleSummaries, roleSummaryCards } = viewModel;
  const linkedRole = uniqueMatch(
    roleSummaryCards,
    (card) => card.roleName === linkedRoleName
  );
  const showLinkedDrawer =
    !!linkedRole && permissions(Permission.ViewApprovalProgress);

  if (
    !communityInfo.approvalInfo ||
    !permissions(Permission.ViewApprovalStatus) ||
    (roleSummaryCards.length === 0 && removedRoleSummaries.length === 0)
  ) {
    return null;
  }

  return (
    <Box sx={{ mb: 2 }}>
      <Box sx={{ overflowX: 'auto', pb: 0.5 }}>
        <Stack
          direction="row"
          spacing={1}
          sx={{ width: 'max-content', minWidth: '100%' }}
        >
          {roleSummaryCards.map((card) => {
            const content = (
              <OrganizationRoleCard
                card={card}
                organizationName={communityInfo.community.name}
                onClick={() => setSelectedRole({ kind: 'active', card })}
              />
            );
            return card === linkedRole ? (
              <WorkResolutionFocus key={card.id}>{content}</WorkResolutionFocus>
            ) : (
              <Fragment key={card.id}>{content}</Fragment>
            );
          })}
          {removedRoleSummaries.map((card) => (
            <OrganizationRoleCard
              key={card.id}
              card={card}
              organizationName={communityInfo.community.name}
              onClick={() => setSelectedRole({ kind: 'removed', card })}
            />
          ))}
        </Stack>
      </Box>
      <OrganizationRoleDetailsDrawer
        communityInfo={communityInfo}
        selectedRole={
          showLinkedDrawer ? { kind: 'active', card: linkedRole } : selectedRole
        }
        onClose={() => {
          setSelectedRole(null);
          if (showLinkedDrawer) onLinkedRoleClose?.();
        }}
      />
    </Box>
  );
}
