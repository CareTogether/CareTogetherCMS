import Grid from '../Generic/GridLegacyCompat';
import { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import {
  Box,
  Button,
  CircularProgress,
  Chip,
  Divider,
  Stack,
  Typography,
  Snackbar,
  Alert,
  Menu,
  MenuItem,
  useMediaQuery,
  useTheme,
} from '@mui/material';
import {
  AddCircle as AddCircleIcon,
  CloudUpload as CloudUploadIcon,
} from '@mui/icons-material';

import { familyNameString } from '../Families/FamilyName';
import { useScreenTitle } from '../Shell/ShellScreenTitle';
import { useRequiredSelectedLocationContext } from '../Model/Data';

import { MissingRequirementRow } from '../Requirements/MissingRequirementRow';
import { CompletedRequirementRow } from '../Requirements/CompletedRequirementRow';
import { ExemptedRequirementRow } from '../Requirements/ExemptedRequirementRow';
import { V1ReferralContext } from '../Requirements/RequirementContext';
import { CreatePartneringFamilyDrawer } from '../V1Cases/CreatePartneringFamilyDrawer';
import { EditReferralDrawer } from '../V1Referrals/EditReferralDrawer';
import { OpenNewV1CaseDialog } from '../V1Cases/OpenNewV1CaseDialog';
import { useAppNavigate } from '../Hooks/useAppNavigate';
import { CloseV1ReferralDrawer } from './CloseV1ReferralDrawer';
import { downloadV1ReferralFile } from '../Model/FilesModel';

import { AddEditV1ReferralNoteDrawer } from './AddEditV1ReferralNoteDrawer';
import { ReferralTimeline } from './V1ReferralTimeline';
import { SelectReferralFamilyDrawer } from './SelectReferralFamilyDrawer';
import { UploadV1ReferralDocumentsDrawer } from './UploadV1ReferralDocumentsDrawer';
import { LinkReferralToExistingCaseDialog } from './LinkReferralToExistingCaseDialog';
import { formatStatusWithDate } from './formatStatusWithDate';
import { FunctionAssignmentsSection } from '../FunctionAssignments/FunctionAssignmentsSection';
import { useReferralDetailsCommands } from './useReferralDetailsCommands';
import { useReferralFamilyCaseWorkflow } from './useReferralFamilyCaseWorkflow';
import { useReferralDetailsViewModel } from './useReferralDetailsViewModel';
import { RecordHeader } from '../Generic/RecordHeader';

export function ReferralDetailsPage() {
  useScreenTitle('Referrals');
  const theme = useTheme();
  const isDesktop = useMediaQuery(theme.breakpoints.up('lg'));
  const [menuAnchor, setMenuAnchor] = useState<HTMLElement | null>(null);

  useEffect(() => {
    if (isDesktop) setMenuAnchor(null);
  }, [isDesktop]);

  const { referralId } = useParams<{ referralId: string }>();
  const appNavigate = useAppNavigate();

  const { organizationId, locationId } = useRequiredSelectedLocationContext();

  const [openEditReferral, setOpenEditReferral] = useState(false);
  const [openOpenCaseDialog, setOpenOpenCaseDialog] = useState(false);
  const [showAcceptedMessage, setShowAcceptedMessage] = useState(false);
  const [openCloseReferralDialog, setOpenCloseReferralDialog] = useState(false);
  const [openAddNoteDrawer, setOpenAddNoteDrawer] = useState(false);
  const [openUploadDocumentDrawer, setOpenUploadDocumentDrawer] =
    useState(false);

  const {
    buildCaseOptionsForFamily,
    canCloseReferral,
    canCreateClientFamily,
    canEditFunctionAssignments,
    canEditReferral,
    canLinkExistingCase,
    canOpenCase,
    canReopenReferral,
    canSelectFamily,
    canViewFunctionAssignments,
    family,
    familyOptions,
    functionAssignmentPolicies,
    functionAssignmentsEnabled,
    isClosed,
    isOpen,
    linkedV1Case,
    linkedV1CaseLabel,
    referral,
    referralAlreadyLinkedToCase,
    referralCustomFieldDisplayRows,
    referralDocumentDisplayRows,
    referralRequirements,
  } = useReferralDetailsViewModel(referralId);
  const {
    closeCreateFamilyWorkflow,
    closeSelectFamilyWorkflow,
    continueAfterFamilySelected,
    openCreateFamily,
    openCreateFamilyWorkflow,
    openLinkCaseDialog,
    openLinkExistingCaseDialog,
    openSelectFamilyDrawer,
    openSelectFamilyWorkflow,
    resetLinkCaseDialogState,
    selectedCaseIdToLink,
    selectedFamilyCaseOptions,
    setSelectedCaseIdToLink,
  } = useReferralFamilyCaseWorkflow({
    buildCaseOptionsForFamily,
    family,
    referralAlreadyLinkedToCase,
  });
  const {
    assignIndividualVolunteerToReferral,
    linkReferralToSelectedCase,
    reopenCurrentReferral,
    saveNewFamily,
    saveSelectedExistingFamily,
    unassignIndividualVolunteerFromReferral,
    working,
  } = useReferralDetailsCommands({
    onNewFamilySaved: closeCreateFamilyWorkflow,
    onReferralLinkedToCase: () => {
      resetLinkCaseDialogState();
      setShowAcceptedMessage(true);
    },
    onSelectedExistingFamilySaved: continueAfterFamilySelected,
  });

  if (!referralId) {
    return <Typography sx={{ p: 3 }}>Invalid referral.</Typography>;
  }

  if (!referral) {
    return (
      <Box sx={{ p: 3, textAlign: 'center' }}>
        <CircularProgress />
      </Box>
    );
  }

  const currentReferral = referral;
  const hasMobileActions =
    (!isClosed && canEditReferral) ||
    (isOpen && canCloseReferral) ||
    canCreateClientFamily ||
    canSelectFamily;

  const referralRequirementContext: V1ReferralContext = {
    kind: 'V1Referral',
    referralId: currentReferral.referralId,
  };

  const detailLinkButtonSx = {
    padding: 0,
    minWidth: 'auto',
    textTransform: 'none',
    fontSize: 'inherit',
    fontWeight: 'inherit',
    lineHeight: 'inherit',
    verticalAlign: 'baseline',
  };

  const canUploadDocuments = !isClosed && canEditReferral;
  const statusWithDate = formatStatusWithDate(
    currentReferral.status,
    currentReferral.createdAtUtc,
    currentReferral.acceptedAtUtc,
    currentReferral.closedAtUtc
  );

  const activity = (
    <ReferralTimeline
      referral={currentReferral}
      canManageNotes={canEditReferral}
    />
  );
  const functionAssignments = functionAssignmentsEnabled &&
    canViewFunctionAssignments && (
      <Grid item xs={12} sx={{ mt: isDesktop ? 2 : undefined }}>
        <FunctionAssignmentsSection
          assignments={currentReferral.assignedIndividualVolunteers ?? []}
          policies={functionAssignmentPolicies}
          canEdit={canEditFunctionAssignments}
          stackHeader={!isDesktop}
          onAssign={(personId, assignmentRole) =>
            assignIndividualVolunteerToReferral(
              currentReferral.referralId,
              personId,
              assignmentRole
            )
          }
          onUnassign={(personId, assignmentRole) =>
            unassignIndividualVolunteerFromReferral(
              currentReferral.referralId,
              personId,
              assignmentRole
            )
          }
        />
      </Grid>
    );

  return (
    <Grid
      container
      sx={{
        p: { xs: 0, sm: 3 },
        pt: { xs: 0, sm: 1, lg: 3 },
        width: '100%',
        minWidth: 0,
        overflowWrap: { xs: 'anywhere', lg: 'normal' },
      }}
      spacing={0}
    >
      {!isDesktop && (
        <RecordHeader
          title={currentReferral.title}
          titleVariant="h5"
          subtitle={<Chip label={statusWithDate} size="small" />}
          actions={{
            canAddNotes: canEditReferral,
            canUploadDocuments,
            onAddNote: () => setOpenAddNoteDrawer(true),
            onUploadDocuments: () => setOpenUploadDocumentDrawer(true),
          }}
          menu={
            hasMobileActions
              ? {
                  'aria-label': 'referral actions',
                  'aria-controls': menuAnchor
                    ? 'referral-actions-menu'
                    : undefined,
                  'aria-expanded': Boolean(menuAnchor),
                  onClick: (event) => setMenuAnchor(event.currentTarget),
                }
              : undefined
          }
        />
      )}
      <Grid
        item
        xs={12}
        sx={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: { xs: 'stretch', lg: 'center' },
          flexDirection: { xs: 'column', lg: 'row' },
          flexWrap: 'wrap',
          gap: 2,
          mb: { xs: 2, sm: 3 },
        }}
      >
        {isDesktop && (
          <Box
            sx={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 1,
              minWidth: 0,
              flex: { lg: '1 1 auto' },
            }}
          >
            <Typography variant="h5" sx={{ fontWeight: 600, minWidth: 0 }}>
              {currentReferral.title}
            </Typography>
          </Box>
        )}

        <Box
          sx={{
            display: {
              xs:
                (isClosed && canReopenReferral) ||
                canOpenCase ||
                canLinkExistingCase
                  ? 'grid'
                  : 'none',
              sm: 'grid',
              lg: 'flex',
            },
            gridTemplateColumns: {
              xs: 'minmax(0, 1fr)',
              sm: 'repeat(2, minmax(0, 1fr))',
            },
            alignItems: 'center',
            gap: { xs: 1, lg: 3 },
            flexShrink: 0,
            maxWidth: '100%',
            '& > .MuiButton-root': {
              minHeight: { xs: 44, lg: 'auto' },
              height: { xs: '100%', lg: 'auto' },
              whiteSpace: 'nowrap',
            },
          }}
        >
          {isDesktop && !isClosed && canEditReferral && (
            <Button
              variant="outlined"
              onClick={() => setOpenEditReferral(true)}
            >
              Edit Referral
            </Button>
          )}

          {isDesktop && isOpen && canCloseReferral && (
            <Button
              variant="outlined"
              onClick={() => setOpenCloseReferralDialog(true)}
            >
              Close Referral
            </Button>
          )}

          {isClosed && canReopenReferral && (
            <Button
              variant="contained"
              disabled={working}
              onClick={() => {
                void reopenCurrentReferral(currentReferral.referralId);
              }}
            >
              Reopen Referral
            </Button>
          )}

          {canOpenCase && (
            <Button
              variant="contained"
              onClick={() => setOpenOpenCaseDialog(true)}
            >
              Open Case
            </Button>
          )}

          {canLinkExistingCase && (
            <Button variant="outlined" onClick={openLinkExistingCaseDialog}>
              Link to Existing Case
            </Button>
          )}
          {isDesktop && canCreateClientFamily && (
            <Button variant="contained" onClick={openCreateFamilyWorkflow}>
              ADD NEW CLIENT FAMILY
            </Button>
          )}

          {isDesktop && canSelectFamily && (
            <Button variant="contained" onClick={openSelectFamilyWorkflow}>
              Select Family
            </Button>
          )}
        </Box>
      </Grid>

      {!isDesktop && hasMobileActions && (
        <Menu
          id="referral-actions-menu"
          anchorEl={menuAnchor}
          open={Boolean(menuAnchor)}
          onClose={() => setMenuAnchor(null)}
          onClick={() => setMenuAnchor(null)}
          slotProps={{
            backdrop: {
              invisible: false,
              sx: {
                backgroundColor: {
                  xs: 'rgba(0, 0, 0, 0.5)',
                  lg: 'transparent',
                },
              },
            },
            list: { 'aria-label': 'Referral actions' },
            paper: {
              sx: {
                '& .MuiMenuItem-root': {
                  minHeight: { xs: 48, lg: 'auto' },
                  whiteSpace: 'normal',
                  overflowWrap: 'anywhere',
                },
              },
            },
          }}
        >
          {!isClosed && canEditReferral && (
            <MenuItem onClick={() => setOpenEditReferral(true)}>
              Edit Referral
            </MenuItem>
          )}
          {isOpen && canCloseReferral && (
            <MenuItem onClick={() => setOpenCloseReferralDialog(true)}>
              Close Referral
            </MenuItem>
          )}
          {canCreateClientFamily && (
            <MenuItem onClick={openCreateFamilyWorkflow}>
              Add New Client Family
            </MenuItem>
          )}
          {canSelectFamily && (
            <MenuItem onClick={openSelectFamilyWorkflow}>
              Select Family
            </MenuItem>
          )}
        </Menu>
      )}

      <Grid item xs={12} container spacing={0}>
        {isDesktop && (
          <Grid
            item
            xs={12}
            md={4}
            sx={{ pr: { md: 2 }, mb: { xs: 2, sm: 3, md: 0 } }}
          >
            <Box
              sx={{
                display: { xs: 'none', lg: 'flex' },
                gap: 1,
                mb: 1,
                flexWrap: 'wrap',
              }}
            >
              {canEditReferral && (
                <Button
                  variant="contained"
                  size="small"
                  sx={{ margin: 1 }}
                  startIcon={<AddCircleIcon />}
                  onClick={() => setOpenAddNoteDrawer(true)}
                >
                  Note
                </Button>
              )}

              {!isClosed && canEditReferral && (
                <Button
                  variant="contained"
                  size="small"
                  sx={{ margin: 1 }}
                  startIcon={<CloudUploadIcon />}
                  onClick={() => setOpenUploadDocumentDrawer(true)}
                >
                  Upload
                </Button>
              )}
            </Box>

            {activity}
          </Grid>
        )}

        <Grid item xs={12} sm={6} md={7} lg={8} sx={{ pr: { sm: 2, lg: 0 } }}>
          <Grid
            item
            xs={12}
            sx={{
              mb: { xs: 1, sm: 2 },
              '& strong': {
                display: { xs: 'block', sm: 'inline' },
                fontSize: { xs: '0.75rem', sm: 'inherit' },
                color: { xs: 'text.secondary', sm: 'inherit' },
              },
            }}
          >
            <Stack spacing={{ xs: 1, sm: 0.5 }}>
              <Typography sx={{ display: { xs: 'none', sm: 'block' } }}>
                <strong>Status:</strong> {statusWithDate}
              </Typography>

              {family ? (
                <>
                  <Typography>
                    <strong>Family:</strong>{' '}
                    <Button
                      variant="text"
                      sx={detailLinkButtonSx}
                      onClick={() => appNavigate.family(family.family.id)}
                    >
                      {familyNameString(family)}
                    </Button>
                  </Typography>

                  <Typography>
                    <strong>Case:</strong>{' '}
                    {linkedV1Case ? (
                      <Button
                        variant="text"
                        sx={detailLinkButtonSx}
                        onClick={() =>
                          appNavigate.family(family.family.id, linkedV1Case.id)
                        }
                      >
                        {linkedV1CaseLabel}
                      </Button>
                    ) : (
                      '—'
                    )}
                  </Typography>
                </>
              ) : (
                <>
                  <Typography>
                    <strong>Family:</strong> —
                  </Typography>

                  <Typography>
                    <strong>Case:</strong> —
                  </Typography>
                </>
              )}
            </Stack>
          </Grid>

          <Divider sx={{ width: '100%', mb: { xs: 1, sm: 2 } }} />

          {referralCustomFieldDisplayRows.length > 0 && (
            <Grid
              item
              xs={12}
              sx={{
                mb: { xs: 1, sm: 2 },
                '& strong': {
                  display: { xs: 'block', sm: 'inline' },
                  fontSize: { xs: '0.75rem', sm: 'inherit' },
                  color: { xs: 'text.secondary', sm: 'inherit' },
                },
              }}
            >
              {referralCustomFieldDisplayRows.map((field) => (
                <Typography
                  key={field.name}
                  variant="body2"
                  sx={{ mb: { xs: 1, sm: 0.5 } }}
                >
                  <strong>{field.name}:</strong> {field.displayValue}
                </Typography>
              ))}
            </Grid>
          )}

          {currentReferral.comment && (
            <Grid item xs={12}>
              <Typography sx={{ fontWeight: 600, mb: 1 }}>
                Referral Comment
              </Typography>

              <Box
                sx={{
                  p: 2,
                  borderRadius: 1,
                  bgcolor: 'grey.100',
                  whiteSpace: 'pre-wrap',
                }}
              >
                {currentReferral.comment}
              </Box>
            </Grid>
          )}

          {isDesktop && functionAssignments}

          <Divider sx={{ width: '100%', my: { xs: 2, sm: 3 } }} />

          <Grid container spacing={2}>
            <Grid item xs={12} lg={6}>
              <Typography variant="h6" sx={{ mb: 1 }}>
                Incomplete Requirements
              </Typography>

              {referralRequirements.map((requirement) => (
                <MissingRequirementRow
                  key={requirement.actionName}
                  requirement={requirement}
                  context={referralRequirementContext}
                />
              ))}
            </Grid>

            <Grid item xs={12} lg={6}>
              <Typography variant="h6" sx={{ mb: 1 }}>
                Completed Requirements
              </Typography>

              {currentReferral.completedRequirements?.map((completed, i) => (
                <CompletedRequirementRow
                  key={`${completed.completedRequirementId}:${i}`}
                  requirement={completed}
                  context={referralRequirementContext}
                />
              ))}

              {currentReferral.exemptedRequirements?.map((exempted, i) => (
                <ExemptedRequirementRow
                  key={`${exempted.requirementName}:${i}`}
                  requirement={exempted}
                  context={referralRequirementContext}
                />
              ))}
            </Grid>

            {referralDocumentDisplayRows.length > 0 && (
              <>
                <Divider sx={{ width: '100%', my: { xs: 2, sm: 3 } }} />
                <Grid item xs={12}>
                  <Typography sx={{ fontWeight: 600, mb: 1 }}>
                    Referral Documents
                  </Typography>

                  <Box component="ul" sx={{ pl: 3, m: 0 }}>
                    {referralDocumentDisplayRows.map((doc) => (
                      <Box
                        component="li"
                        key={doc.uploadedDocumentId}
                        sx={{ cursor: 'pointer', mb: 0.5 }}
                        onClick={() =>
                          downloadV1ReferralFile(
                            organizationId,
                            locationId,
                            currentReferral.referralId,
                            doc.uploadedDocumentId!
                          )
                        }
                      >
                        📃 {doc.uploadedFileName}
                      </Box>
                    ))}
                  </Box>
                </Grid>
              </>
            )}
          </Grid>
        </Grid>
        {!isDesktop && (
          <Grid
            item
            xs={12}
            sm={6}
            md={5}
            sx={{ minWidth: 0, mt: { xs: 2, sm: 0 } }}
          >
            <Stack spacing={2}>
              {functionAssignments}
              <Box>
                <Typography className="ph-unmask" variant="h6">
                  Activity
                </Typography>
                {activity}
              </Box>
            </Stack>
          </Grid>
        )}
      </Grid>

      {openCreateFamily && canCreateClientFamily && (
        <CreatePartneringFamilyDrawer
          onClose={async (familyId?: string) => {
            closeCreateFamilyWorkflow();
            if (!familyId) return;
            await saveNewFamily(currentReferral.referralId, familyId);
          }}
        />
      )}

      {openEditReferral && canEditReferral && (
        <EditReferralDrawer
          referral={currentReferral}
          onClose={() => setOpenEditReferral(false)}
        />
      )}

      {openOpenCaseDialog && canOpenCase && currentReferral.familyId && (
        <OpenNewV1CaseDialog
          partneringFamilyId={currentReferral.familyId}
          referralId={currentReferral.referralId}
          onClose={() => setOpenOpenCaseDialog(false)}
        />
      )}

      {openCloseReferralDialog && canCloseReferral && (
        <CloseV1ReferralDrawer
          referralId={currentReferral.referralId}
          onClose={() => setOpenCloseReferralDialog(false)}
        />
      )}

      {openAddNoteDrawer && canEditReferral && (
        <AddEditV1ReferralNoteDrawer
          referralId={currentReferral.referralId}
          onClose={() => setOpenAddNoteDrawer(false)}
        />
      )}

      {openUploadDocumentDrawer && !isClosed && canEditReferral && (
        <UploadV1ReferralDocumentsDrawer
          referralId={currentReferral.referralId}
          onClose={() => setOpenUploadDocumentDrawer(false)}
        />
      )}

      <SelectReferralFamilyDrawer
        open={openSelectFamilyDrawer && canSelectFamily}
        working={working}
        familyOptions={familyOptions}
        onCancel={closeSelectFamilyWorkflow}
        onSave={(familyId) =>
          saveSelectedExistingFamily(currentReferral.referralId, familyId)
        }
      />

      <LinkReferralToExistingCaseDialog
        open={openLinkCaseDialog && canLinkExistingCase}
        working={working}
        caseOptions={selectedFamilyCaseOptions}
        selectedCaseId={selectedCaseIdToLink}
        onSelectedCaseIdChange={setSelectedCaseIdToLink}
        onClose={resetLinkCaseDialogState}
        onLink={() =>
          linkReferralToSelectedCase({
            familyId: currentReferral.familyId,
            referralId: currentReferral.referralId,
            selectedCaseId: selectedCaseIdToLink,
          })
        }
      />

      <Snackbar
        open={showAcceptedMessage}
        autoHideDuration={5000}
        onClose={() => setShowAcceptedMessage(false)}
        anchorOrigin={{ vertical: 'top', horizontal: 'center' }}
      >
        <Alert
          severity="success"
          variant="filled"
          onClose={() => setShowAcceptedMessage(false)}
        >
          Referral linked and accepted.
        </Alert>
      </Snackbar>
    </Grid>
  );
}
