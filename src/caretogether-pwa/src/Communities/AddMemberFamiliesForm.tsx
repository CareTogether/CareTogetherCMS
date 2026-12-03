import { DrawerFooter } from '../Generic/DrawerFooter';
import Grid from '@mui/material/Grid';
import {
  Autocomplete,
  Box,
  Button,
  FormControl,
  TextField,
} from '@mui/material';
import { AddCommunityMemberFamily, Community } from '../GeneratedClient';
import { useCommunityCommand } from '../Model/DirectoryModel';
import { useState } from 'react';
import { useBackdrop } from '../Hooks/useBackdrop';
import { familyNameString } from '../Families/FamilyName';
import { useVisibleFamilies } from '../Model/Data';

interface DrawerProps {
  onClose: () => void;
}
interface AddMemberFamiliesFormProps extends DrawerProps {
  community: Community;
}
export function AddMemberFamiliesForm({
  community,
  onClose,
}: AddMemberFamiliesFormProps) {
  interface CandidateFamily {
    id: string;
    label: string; // Required by Autocomplete component
  }

  const [families, setFamilies] = useState([] as CandidateFamily[]);

  const addMemberFamily = useCommunityCommand(
    (communityId, familyId: string) => {
      const command = new AddCommunityMemberFamily();
      command.communityId = communityId;
      command.familyId = familyId;
      return command;
    }
  );

  const withBackdrop = useBackdrop();

  async function save() {
    await withBackdrop(async () => {
      for (const family of families) {
        await addMemberFamily(community.id!, family.id!);
      }
      onClose();
    });
  }

  const allFamilies = useVisibleFamilies();

  // Only include families that are not already members of this community
  const candidateFamilies = allFamilies
    .filter((family) => !community.memberFamilies?.includes(family.family!.id!))
    .sort((a, b) => {
      const aPrimaryContact = a.family!.adults!.find(
        (adult) => a.family!.primaryFamilyContactPersonId === adult.item1!.id
      )?.item1;
      const bPrimaryContact = b.family!.adults!.find(
        (adult) => b.family!.primaryFamilyContactPersonId === adult.item1!.id
      )?.item1;

      const aFirst = aPrimaryContact?.firstName ?? '';
      const aLast = aPrimaryContact?.lastName ?? '';
      const bFirst = bPrimaryContact?.firstName ?? '';
      const bLast = bPrimaryContact?.lastName ?? '';

      // Sort by last name, then by first name (of the family's primary contact)
      return aLast < bLast
        ? -1
        : aLast > bLast
          ? 1
          : aFirst < bFirst
            ? -1
            : aFirst > bFirst
              ? 1
              : 0;
    })
    .map(
      (family) =>
        ({
          id: family.family!.id!,
          label: familyNameString(family),
        }) as CandidateFamily
    );

  return (
    <>
      <Box
        sx={{
          flex: 1,
          minHeight: 0,
          overflowY: 'auto',
          p: 2,
          pt: { xs: 7, sm: 8, md: 6 },
        }}
      >
        <Grid container spacing={2} sx={{ maxWidth: 500 }}>
          <Grid size={12}>
            <h3>Add Member Families</h3>
          </Grid>
          <Grid size={12}>
            <FormControl required fullWidth size="small" sx={{ marginTop: 1 }}>
              <Autocomplete
                multiple
                clearOnEscape
                disableCloseOnSelect
                onChange={(_event, newValue: CandidateFamily[]) => {
                  setFamilies(newValue);
                }}
                options={candidateFamilies}
                isOptionEqualToValue={(option, value) => option.id === value.id}
                renderInput={(params) => (
                  <TextField
                    required
                    {...params}
                    label="Select families to add to this organization"
                  />
                )}
              />
            </FormControl>
          </Grid>
        </Grid>
      </Box>
      <DrawerFooter>
        <Button color="secondary" variant="text" onClick={onClose}>
          Cancel
        </Button>
        <Button
          color="primary"
          variant="contained"
          disabled={families.length === 0}
          onClick={save}
        >
          Save
        </Button>
      </DrawerFooter>
    </>
  );
}
