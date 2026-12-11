import Grid from '@mui/material/Grid';
import { useEffect, useMemo, useState } from 'react';
import {
  Autocomplete,
  Button,
  Drawer,
  TextField,
  Typography,
} from '@mui/material';
import {
  DrawerBody,
  DrawerCancelButton,
  DrawerFooter,
  DrawerForm,
} from '../Generic/DrawerLayout';

export interface FamilyOption {
  id: string;
  label: string;
}

interface SelectReferralFamilyDrawerProps {
  open: boolean;
  working?: boolean;
  familyOptions: FamilyOption[];
  onCancel: () => void;
  onSave: (familyId: string) => void;
}

export function SelectReferralFamilyDrawer({
  open,
  working = false,
  familyOptions,
  onCancel,
  onSave,
}: SelectReferralFamilyDrawerProps) {
  const [selected, setSelected] = useState<FamilyOption | null>(null);

  useEffect(() => {
    if (!open) {
      setSelected(null);
    }
  }, [open]);

  const canSave = useMemo(
    () => !!selected?.id && !working,
    [selected, working]
  );

  return (
    <Drawer
      anchor="right"
      open={open}
      onClose={onCancel}
      slotProps={{
        paper: {
          sx: {
            width: { xs: '100%', sm: 500 },
            top: 45,
            height: 'calc(100% - 45px)',
            display: 'flex',
          },
        },
      }}
    >
      <DrawerForm
        onSubmit={(e) => {
          e.preventDefault();
          if (selected?.id) onSave(selected.id);
        }}
      >
        <DrawerBody>
          <Grid container spacing={2}>
            <Grid size={12}>
              <Typography variant="h6">Select Family</Typography>
            </Grid>

            <Grid size={12}>
              <Autocomplete
                disablePortal
                options={familyOptions}
                getOptionLabel={(opt) => opt.label}
                isOptionEqualToValue={(option, value) => option.id === value.id}
                value={selected}
                onChange={(_, option) => setSelected(option)}
                disabled={working}
                noOptionsText="No partnering families found"
                renderInput={(params) => (
                  <TextField {...params} label="Family" fullWidth />
                )}
              />
            </Grid>

            <Grid size={12}>
              <Typography variant="body2" color="text.secondary">
                After selecting and saving a family, it cannot be edited or
                removed from this referral.
              </Typography>
            </Grid>
          </Grid>
        </DrawerBody>
        <DrawerFooter>
          <DrawerCancelButton onClick={onCancel} disabled={working} />
          <Button
            color="primary"
            variant="contained"
            type="submit"
            disabled={!canSave}
          >
            Save
          </Button>
        </DrawerFooter>
      </DrawerForm>
    </Drawer>
  );
}
