import {
  Box,
  Button,
  Divider,
  IconButton,
  ListItemIcon,
  ListItemText,
  Menu,
  MenuItem,
  Toolbar,
  useMediaQuery,
  useTheme,
} from '@mui/material';
import {
  AddCircle as AddCircleIcon,
  CloudUpload as CloudUploadIcon,
  Add,
  ArrowDropDown,
  MoreVert as MoreVertIcon,
  Print as PrintIcon,
} from '@mui/icons-material';
import type { MouseEvent, ReactNode } from 'react';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { RecordHeader } from '../Generic/RecordHeader';
import {
  personFullName,
  type PrintableFamilyMember,
} from './FamilyMemberPrintData';

type RoleActionV2 = {
  key: string;
  label: string;
  onClick: () => void;
};

type FamilyScreenActionsMenuV2Props = {
  canAddNotes: boolean;
  canEditFamilyInfo: boolean;
  canUploadDocuments: boolean;
  familyMemberPrintInformationEnabled: boolean;
  hasFamilyActions: boolean;
  hasMoreMenuActions: boolean;
  header?: ReactNode;
  title: ReactNode;
  isDesktop: boolean;
  menuAnchor: Element | null;
  onAddAdult: () => void;
  onAddChild: () => void;
  onAddNote: () => void;
  onCloseMenu: () => void;
  onCompleteOther: () => void;
  onDeleteFamily: () => void;
  onOpenMenu: (event: MouseEvent<HTMLElement>) => void;
  onPrintFamilyMemberInformation: (member: PrintableFamilyMember) => void;
  onPrintNotes: () => void;
  onToggleTestFamily: () => void;
  onUploadDocuments: () => void;
  printableFamilyMembers: PrintableFamilyMember[];
  roleRemovalActions: RoleActionV2[];
  roleResetActions: RoleActionV2[];
  showCompleteOtherAction: boolean;
  showDeleteFamilyAction: boolean;
  showToggleTestFamilyAction: boolean;
  toggleTestFamilyLabel: string;
};

export function FamilyScreenActionsMenuV2({
  canAddNotes,
  canEditFamilyInfo,
  canUploadDocuments,
  familyMemberPrintInformationEnabled,
  hasFamilyActions,
  hasMoreMenuActions,
  header,
  title,
  isDesktop: isTabletOrDesktop,
  menuAnchor,
  onAddAdult,
  onAddChild,
  onAddNote,
  onCloseMenu,
  onCompleteOther,
  onDeleteFamily,
  onOpenMenu,
  onPrintFamilyMemberInformation,
  onPrintNotes,
  onToggleTestFamily,
  onUploadDocuments,
  printableFamilyMembers,
  roleRemovalActions,
  roleResetActions,
  showCompleteOtherAction,
  showDeleteFamilyAction,
  showToggleTestFamilyAction,
  toggleTestFamilyLabel,
}: FamilyScreenActionsMenuV2Props) {
  const theme = useTheme();
  const isDesktop = useMediaQuery(theme.breakpoints.up('lg'));
  const [addMenuAnchor, setAddMenuAnchor] = useState<HTMLElement | null>(null);
  const pendingDrawerAction = useRef<(() => void) | null>(null);
  const restoreMenuFocus = useRef<Document | null>(null);

  useLayoutEffect(() => {
    if (menuAnchor && !menuAnchor.isConnected) {
      restoreMenuFocus.current = menuAnchor.ownerDocument;
      onCloseMenu();
    }
  });

  useEffect(() => {
    if (menuAnchor || !restoreMenuFocus.current) return;

    const ownerDocument = restoreMenuFocus.current;
    restoreMenuFocus.current = null;
    ownerDocument
      .querySelector<HTMLElement>('button[aria-controls="family-more-menu"]')
      ?.focus();
  }, [menuAnchor]);

  function closeMenuBeforeOpening(action: () => void) {
    pendingDrawerAction.current = action;
    onCloseMenu();
  }

  function openPendingDrawer() {
    const action = pendingDrawerAction.current;
    pendingDrawerAction.current = null;
    action?.();
  }

  const moreMenu = (
    <Menu
      id="family-more-menu"
      anchorEl={menuAnchor}
      keepMounted
      open={Boolean(menuAnchor)}
      onClose={onCloseMenu}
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
        list: { dense: isTabletOrDesktop, 'aria-label': 'family actions' },
        paper: {
          sx: (theme) => ({
            [theme.breakpoints.down('lg')]: {
              '& .MuiMenuItem-root': { minHeight: 48 },
            },
          }),
        },
        transition: {
          onExited: openPendingDrawer,
        },
      }}
    >
      {!isTabletOrDesktop && canEditFamilyInfo && (
        <MenuItem onClick={() => closeMenuBeforeOpening(onAddAdult)}>
          <ListItemIcon>
            <AddCircleIcon fontSize="small" />
          </ListItemIcon>
          <ListItemText className="ph-unmask" primary="Add adult" />
        </MenuItem>
      )}
      {!isTabletOrDesktop && canEditFamilyInfo && (
        <MenuItem onClick={() => closeMenuBeforeOpening(onAddChild)}>
          <ListItemIcon>
            <AddCircleIcon fontSize="small" />
          </ListItemIcon>
          <ListItemText className="ph-unmask" primary="Add child" />
        </MenuItem>
      )}
      {!isTabletOrDesktop && canEditFamilyInfo && hasMoreMenuActions && (
        <Divider component="li" />
      )}
      {roleRemovalActions.map((action) => (
        <MenuItem key={action.key} onClick={action.onClick}>
          <ListItemText primary={action.label} />
        </MenuItem>
      ))}
      {roleResetActions.map((action) => (
        <MenuItem key={action.key} onClick={action.onClick}>
          <ListItemText primary={action.label} />
        </MenuItem>
      ))}

      <MenuItem onClick={onPrintNotes}>
        <ListItemText primary="Print notes" />
      </MenuItem>

      {familyMemberPrintInformationEnabled &&
        printableFamilyMembers.map((member) => (
          <MenuItem
            key={`${member.kind}:${member.person.id}`}
            onClick={() => onPrintFamilyMemberInformation(member)}
          >
            <ListItemIcon>
              <PrintIcon fontSize="small" />
            </ListItemIcon>
            <ListItemText
              primary={
                <>
                  <span className="ph-unmask">Print </span>
                  {personFullName(member.person)}
                  <span className="ph-unmask"> information</span>
                </>
              }
            />
          </MenuItem>
        ))}

      {showCompleteOtherAction && (
        <MenuItem onClick={onCompleteOther}>
          <ListItemText primary="Complete other..." />
        </MenuItem>
      )}

      {showToggleTestFamilyAction && (
        <MenuItem onClick={onToggleTestFamily}>
          <ListItemText className="ph-unmask" primary={toggleTestFamilyLabel} />
        </MenuItem>
      )}

      {showDeleteFamilyAction && (
        <MenuItem onClick={onDeleteFamily}>
          <ListItemText className="ph-unmask" primary="Delete family" />
        </MenuItem>
      )}
    </Menu>
  );

  function renderHeader() {
    if (!isDesktop) {
      const addActions = [
        { label: 'Add adult', onSelect: onAddAdult },
        { label: 'Add child', onSelect: onAddChild },
      ];

      return (
        <>
          <RecordHeader
            title={title}
            titleVariant="h4"
            actions={{
              canAddNotes,
              canUploadDocuments,
              onAddNote,
              onUploadDocuments,
              extra: canEditFamilyInfo && (
                <>
                  <Button
                    className="ph-unmask"
                    variant="outlined"
                    size="small"
                    startIcon={<Add />}
                    endIcon={<ArrowDropDown />}
                    aria-label="Add family member"
                    aria-controls={addMenuAnchor ? 'family-add-menu' : undefined}
                    aria-haspopup="menu"
                    aria-expanded={Boolean(addMenuAnchor)}
                    onClick={(event) => setAddMenuAnchor(event.currentTarget)}
                    sx={{ textTransform: 'none' }}
                  >
                    Add
                  </Button>
                  <Menu
                    id="family-add-menu"
                    anchorEl={addMenuAnchor}
                    open={Boolean(addMenuAnchor)}
                    onClose={() => setAddMenuAnchor(null)}
                    slotProps={{
                      transition: { onExited: openPendingDrawer },
                    }}
                  >
                    {addActions.map(({ label, onSelect }) => (
                      <MenuItem
                        key={label}
                        className="ph-unmask"
                        onClick={() => {
                          pendingDrawerAction.current = onSelect;
                          setAddMenuAnchor(null);
                        }}
                      >
                        {label}
                      </MenuItem>
                    ))}
                  </Menu>
                </>
              ),
            }}
            menu={
              (isTabletOrDesktop ? hasMoreMenuActions : hasFamilyActions)
                ? {
                    'aria-label': 'family actions',
                    'aria-controls': 'family-more-menu',
                    'aria-expanded': Boolean(menuAnchor),
                    onClick: onOpenMenu,
                  }
                : undefined
            }
          />
          {header && (
            <Box data-tour="family-screen-header" sx={{ pb: 1 }}>
              {header}
            </Box>
          )}
        </>
      );
    }

    return (
      <Toolbar
        variant="dense"
        disableGutters={true}
        sx={{
          alignItems: 'flex-start',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: 2,
          py: 1,
        }}
      >
        <Box
          data-tour="family-screen-header"
          sx={{ flex: '1 1 320px', minWidth: 0 }}
        >
          <Box
            sx={{
              display: 'flex',
              alignItems: 'flex-start',
              justifyContent: 'space-between',
              gap: 1,
            }}
          >
            {header}
          </Box>
        </Box>
        <Box
          data-tour="family-screen-actions"
          sx={{
            display: 'flex',
            flex: '0 1 auto',
            flexWrap: 'wrap',
            justifyContent: 'flex-end',
            gap: 1,
          }}
        >
          {canUploadDocuments && (
            <Button
              className="ph-unmask"
              data-record-action="upload"
              onClick={onUploadDocuments}
              variant="contained"
              size="small"
              startIcon={<CloudUploadIcon />}
              sx={{ display: { xs: 'none', lg: 'inline-flex' } }}
            >
              Upload
            </Button>
          )}
          {canEditFamilyInfo && (
            <Button
              className="ph-unmask"
              onClick={onAddAdult}
              variant="contained"
              size="small"
              startIcon={<AddCircleIcon />}
            >
              Adult
            </Button>
          )}
          {canEditFamilyInfo && (
            <Button
              className="ph-unmask"
              onClick={onAddChild}
              variant="contained"
              size="small"
              startIcon={<AddCircleIcon />}
            >
              Child
            </Button>
          )}
          {canAddNotes && (
            <Button
              className="ph-unmask"
              data-record-action="note"
              onClick={onAddNote}
              variant="contained"
              size="small"
              startIcon={<AddCircleIcon />}
              sx={{ display: { xs: 'none', lg: 'inline-flex' } }}
            >
              Note
            </Button>
          )}
          {hasMoreMenuActions && (
            <IconButton
              aria-label="family actions"
              aria-controls="family-more-menu"
              aria-haspopup="menu"
              aria-expanded={Boolean(menuAnchor)}
              onClick={onOpenMenu}
              size="small"
            >
              <MoreVertIcon />
            </IconButton>
          )}
        </Box>
      </Toolbar>
    );
  }

  return (
    <>
      {renderHeader()}
      {moreMenu}
    </>
  );
}
