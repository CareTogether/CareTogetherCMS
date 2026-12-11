import {
  Alert,
  Box,
  Chip,
  FormControl,
  InputLabel,
  MenuItem,
  Select,
} from '@mui/material';
import { useDirectoryModel } from '../Model/DirectoryModel';
import { useInlineEditor } from '../Hooks/useInlineEditor';
import { CombinedFamilyInfo, Permission } from '../GeneratedClient';
import { PersonName } from './PersonName';
import { useFamilyPermissions } from '../Model/SessionModel';
import type { usePrimaryContactDraft } from './usePrimaryContactDraft';
import ContactEmergencyIcon from '@mui/icons-material/ContactEmergency';

type PrimaryContactEditorProps = {
  family: CombinedFamilyInfo;
  draft?: ReturnType<typeof usePrimaryContactDraft>;
};

export function PrimaryContactEditor({
  family,
  draft,
}: PrimaryContactEditorProps) {
  const directoryModel = useDirectoryModel();

  const primaryFamilyContactPersonId =
    family.family!.primaryFamilyContactPersonId!;

  const adults = family.family!.adults!;
  const primaryContactPerson = adults.find(
    (adult) => adult.item1!.id === primaryFamilyContactPersonId
  )?.item1;
  const primaryContactPersonDeleted = !primaryContactPerson;

  const isAvailableAdult = (adultId?: string) =>
    adultId !== undefined &&
    adults.some((adult) => adult.item1?.id === adultId);
  const editor = useInlineEditor(
    draft?.save ??
      (async (adultId) =>
        await directoryModel.updatePrimaryFamilyContact(
          family.family!.id!,
          adultId
        )),
    primaryFamilyContactPersonId,
    draft
      ? (adultId) => !draft.conflict && isAvailableAdult(adultId)
      : undefined,
    draft?.control
  );

  const permissions = useFamilyPermissions(family);

  const draftContactUnavailable =
    draft &&
    editor.value !== primaryFamilyContactPersonId &&
    !isAvailableAdult(editor.value);

  return editor.editing ? (
    <Box>
      <FormControl required fullWidth size="small">
        <InputLabel id="primarycontact-label">Primary Contact</InputLabel>
        <Select
          labelId="primarycontact-label"
          label="Primary Contact"
          id="primarycontact"
          value={draftContactUnavailable ? '' : editor.value}
          disabled={draft?.control.pending}
          onChange={(e) => editor.setValue(e.target.value as string)}
        >
          <MenuItem key="placeholder" value="" disabled>
            Select the primary contact for the family
          </MenuItem>
          {adults.map((adult) => (
            <MenuItem key={adult.item1!.id!} value={adult.item1!.id!}>
              <PersonName person={adult.item1!} />
            </MenuItem>
          ))}
          {primaryContactPersonDeleted && (
            <MenuItem
              key={primaryFamilyContactPersonId}
              value={primaryFamilyContactPersonId}
              disabled
            >
              ⚠ DELETED PERSON
            </MenuItem>
          )}
        </Select>
      </FormControl>
      {draft?.conflict && (
        <Alert severity="warning" className="ph-unmask">
          The primary contact changed while you were editing. Cancel and edit
          again to use the latest contact.
        </Alert>
      )}
      {editor.cancelButton}
      {editor.saveButton}
    </Box>
  ) : (
    <Box>
      {primaryContactPersonDeleted && (
        <>
          <Chip
            className="ph-unmask"
            size="medium"
            label={'No primary contact!'}
            color="error"
          />
          <br />
        </>
      )}{' '}
      <ContactEmergencyIcon
        fontSize="small"
        sx={{ verticalAlign: 'text-top', marginRight: 1 }}
        color="action"
      />
      <span className="ph-unmask">Primary Contact:</span>{' '}
      <PersonName person={primaryContactPerson} />
      {permissions(Permission.EditFamilyInfo) && editor.editButton}
    </Box>
  );
}
