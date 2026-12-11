import {
  DrawerBody,
  DrawerCancelButton,
  DrawerFooter,
  DrawerForm,
} from '../../Generic/DrawerLayout';
import Grid from '@mui/material/Grid';
import {
  Button,
  TextField,
  Checkbox,
  FormControlLabel,
  FormHelperText,
  FormControl,
} from '@mui/material';
import { RoleDefinition } from '../../GeneratedClient';
import { useState } from 'react';
import { useBackdrop } from '../../Hooks/useBackdrop';
import { api } from '../../Api/Api';
import { useSetAtom } from 'jotai';
import { useRequiredSelectedLocationContext } from '../../Model/Data';
import { organizationConfigurationEdited } from '../../Model/ConfigurationModel';

interface DrawerProps {
  onClose: () => void;
}

type AddEditRoleDrawerProps = DrawerProps;

export function AddRole({ onClose }: AddEditRoleDrawerProps) {
  const [roleName, setRoleName] = useState('');
  const [isProtected, setIsProtected] = useState(false);

  const { organizationId } = useRequiredSelectedLocationContext();

  const storeEdits = useSetAtom(organizationConfigurationEdited);

  const withBackdrop = useBackdrop();

  async function save() {
    await withBackdrop(async () => {
      const newConfig = await api.configuration.putRoleDefinition(
        organizationId!,
        roleName,
        new RoleDefinition({
          roleName,
          isProtected,
          permissionSets: [],
        })
      );

      storeEdits(newConfig);
      onClose();
    });
  }

  return (
    <DrawerForm
      // This allows easier editing & submitting via the keyboard
      onSubmit={(event) => {
        // Avoids a page reload
        event.preventDefault();
        save();
      }}
    >
      <DrawerBody belowAppBar>
        <Grid
          className="ph-unmask"
          container
          spacing={2}
          sx={{ maxWidth: 500 }}
        >
          <Grid size={12}>
            <h3>Add New Role</h3>
          </Grid>

          <Grid size={12}>
            <TextField
              type="text"
              fullWidth
              required
              label="Name"
              placeholder="Enter a name for the role"
              error={roleName.length === 0}
              value={roleName}
              onChange={(e) => setRoleName(e.target.value)}
              autoFocus
            />
          </Grid>

          <Grid size={12}>
            <FormControl>
              <FormControlLabel
                control={
                  <Checkbox
                    checked={isProtected}
                    onChange={(e) => setIsProtected(e.target.checked)}
                    color="primary"
                  />
                }
                label="Protected"
              />
              <FormHelperText>
                Protected roles are roles that can only be assigned to or
                removed from users by a user who has a role with the "Edit
                Person User Protected Roles" permission. Use protected roles for
                the most sensitive roles in your organization, typically staff
                roles.
              </FormHelperText>
            </FormControl>
          </Grid>
        </Grid>
      </DrawerBody>
      <DrawerFooter>
        <DrawerCancelButton className="ph-unmask" onClick={onClose} />

        <Button
          className="ph-unmask"
          type="submit"
          color="primary"
          variant="contained"
          disabled={roleName.length === 0}
        >
          Save
        </Button>
      </DrawerFooter>
    </DrawerForm>
  );
}
