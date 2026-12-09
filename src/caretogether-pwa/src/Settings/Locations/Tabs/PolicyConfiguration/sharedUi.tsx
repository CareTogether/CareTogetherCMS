import {
  Add as AddIcon,
  ControlPointDuplicate as DuplicateIcon,
  Delete as DeleteIcon,
} from '@mui/icons-material';
import {
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogContentText,
  DialogTitle,
  IconButton,
  Stack,
  TableCell,
  TableRow,
  Tooltip,
  Typography,
} from '@mui/material';
import { createContext, ReactNode, useContext, useState } from 'react';
import { listText } from './policyUtils';

const StandalonePolicyHeadingContext = createContext<string | undefined>(
  undefined
);

export function StandalonePolicyContent({
  title,
  children,
}: {
  title: string;
  children: ReactNode;
}) {
  return (
    <StandalonePolicyHeadingContext.Provider value={title}>
      <Stack component="section" aria-label={title} sx={{ minWidth: 0 }}>
        {children}
      </Stack>
    </StandalonePolicyHeadingContext.Provider>
  );
}

export function ValuesText({ values }: { values?: string[] }) {
  return <Typography variant="body2">{listText(values)}</Typography>;
}

export function EditableActions({ onAdd }: { onAdd: () => void }) {
  return (
    <Stack direction="row" spacing={1} useFlexGap sx={{ flexWrap: 'wrap' }}>
      <Button
        size="small"
        variant="contained"
        startIcon={<AddIcon />}
        onClick={onAdd}
      >
        Add
      </Button>
    </Stack>
  );
}

export function SectionHeader({
  title,
  children,
  actions,
}: {
  title: string;
  children?: ReactNode;
  actions?: ReactNode;
}) {
  const standaloneHeading = useContext(StandalonePolicyHeadingContext);
  const hideTitle = title === standaloneHeading;
  if (hideTitle && !actions && !children) return null;
  return (
    <Stack spacing={1.5} sx={{ mb: 2 }}>
      {(!hideTitle || actions) && (
        <Stack
          direction={{ xs: 'column', sm: 'row' }}
          spacing={1}
          sx={{
            alignItems: { xs: 'stretch', sm: 'center' },
            justifyContent: hideTitle ? 'flex-end' : 'space-between',
          }}
        >
          {!hideTitle && <Typography variant="h6">{title}</Typography>}
          {actions}
        </Stack>
      )}
      {children}
    </Stack>
  );
}

export function EmptyRow({
  colSpan,
  label,
}: {
  colSpan: number;
  label: string;
}) {
  return (
    <TableRow>
      <TableCell colSpan={colSpan}>
        <Typography variant="body2" color="text.secondary">
          {label}
        </Typography>
      </TableCell>
    </TableRow>
  );
}

export function ConfirmedRowAction({
  label,
  action,
  icon,
  title,
  message,
  blockedReason,
  onClick,
}: {
  label: string;
  action: string;
  icon: ReactNode;
  title: string;
  message: string;
  /** When set, the dialog explains why the action is not possible instead of confirming it. */
  blockedReason?: string;
  onClick: () => void;
}) {
  const [confirming, setConfirming] = useState(false);

  function closeDialog() {
    setConfirming(false);
  }

  function confirmDuplicate() {
    onClick();
    closeDialog();
  }

  return (
    <>
      <Tooltip title={action}>
        <IconButton
          size="small"
          aria-label={`${action} ${label}`}
          onClick={(event) => {
            event.stopPropagation();
            setConfirming(true);
          }}
        >
          {icon}
        </IconButton>
      </Tooltip>

      <Dialog
        className="ph-unmask"
        open={confirming}
        onClose={closeDialog}
        onClick={(event) => event.stopPropagation()}
      >
        <DialogTitle>
          {blockedReason ? `Cannot ${action.toLowerCase()} ${label}` : title}
        </DialogTitle>
        <DialogContent>
          <DialogContentText>{blockedReason ?? message}</DialogContentText>
        </DialogContent>
        <DialogActions>
          {blockedReason ? (
            <Button variant="contained" onClick={closeDialog}>
              OK
            </Button>
          ) : (
            <>
              <Button onClick={closeDialog}>No</Button>
              <Button variant="contained" onClick={confirmDuplicate}>
                Yes
              </Button>
            </>
          )}
        </DialogActions>
      </Dialog>
    </>
  );
}

export function DuplicateRowAction({
  label,
  onClick,
}: {
  label: string;
  onClick: () => void;
}) {
  return (
    <ConfirmedRowAction
      label={label}
      action="Duplicate"
      icon={<DuplicateIcon fontSize="small" />}
      title={`Duplicate ${label}?`}
      message={`Are you sure you want to duplicate ${label}?`}
      onClick={onClick}
    />
  );
}

export function DeleteRowAction({
  label,
  blockedReason,
  onClick,
}: {
  label: string;
  blockedReason?: string;
  onClick: () => void;
}) {
  return (
    <ConfirmedRowAction
      label={label}
      action="Delete"
      icon={<DeleteIcon fontSize="small" />}
      title={`Delete ${label}?`}
      message={`Are you sure you want to delete ${label}?`}
      blockedReason={blockedReason}
      onClick={onClick}
    />
  );
}
