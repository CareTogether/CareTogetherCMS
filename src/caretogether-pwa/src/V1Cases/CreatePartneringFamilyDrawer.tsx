import {
  DrawerBody,
  DrawerCancelButton,
  DrawerFooter,
} from '../Generic/DrawerLayout';
import Grid from '../Generic/GridLegacyCompat';
import { useState } from 'react';
import {
  Button,
  Checkbox,
  Drawer,
  FormControl,
  FormControlLabel,
  FormGroup,
  FormLabel,
  InputAdornment,
  InputLabel,
  MenuItem,
  Radio,
  RadioGroup,
  Select,
  TextField,
  Typography,
  Autocomplete,
} from '@mui/material';
import { Warning as WarningIcon } from '@mui/icons-material';
import {
  ExactAge,
  Gender,
  PhoneNumberType,
  EmailAddressType,
  IAddress,
  Address,
} from '../GeneratedClient';
import { useDirectoryModel } from '../Model/DirectoryModel';
import { ValidateDatePicker } from '../Generic/Forms/ValidateDatePicker';
import {
  useAdultFamilyRelationships,
  useEthnicities,
} from '../Model/ConfigurationModel';
import { useBackdrop } from '../Hooks/useBackdrop';
import { subYears } from 'date-fns';
import { AddressFormFields } from '../Families/AddressEditor';

interface CreatePartneringFamilyDrawerProps {
  onClose: (partneringFamilyId?: string) => void;
}

function optional(arg: string | null): string | null {
  return arg && arg.length > 0 ? arg : null;
}

export function CreatePartneringFamilyDrawer({
  onClose,
}: CreatePartneringFamilyDrawerProps) {
  const [fields, setFields] = useState({
    v1CaseOpenedAtLocal: new Date(),
    firstName: '',
    lastName: '',
    gender: null as Gender | null,
    dateOfBirth: null as Date | null,
    ethnicity: '',
    isInHousehold: true,
    relationshipToFamily: '',
    address: null as IAddress | null,
    phoneNumber: '',
    phoneType: PhoneNumberType.Mobile,
    emailAddress: '',
    emailType: EmailAddressType.Personal,
    notes: null as string | null,
    concerns: null as string | null,
  });
  const {
    v1CaseOpenedAtLocal,
    firstName,
    lastName,
    gender,
    dateOfBirth,
    ethnicity,
    isInHousehold,
    relationshipToFamily,
    address,
    phoneNumber,
    phoneType,
    emailAddress,
    emailType,
    notes,
    concerns,
  } = fields;
  const directoryModel = useDirectoryModel();

  const relationshipTypes = useAdultFamilyRelationships();
  const ethnicities = useEthnicities();

  const [dobError, setDobError] = useState(false);

  const withBackdrop = useBackdrop();

  //   const [referralDateError, setReferralDateError] = useState(false);

  async function save() {
    await withBackdrop(async () => {
      if (firstName.length <= 0 || lastName.length <= 0) {
        alert('First and last name are required. Try again.');
      } else {
        const age = dateOfBirth == null ? null : new ExactAge();
        if (dateOfBirth != null) age!.dateOfBirth = dateOfBirth;

        const familyId = crypto.randomUUID();

        await directoryModel.createPartneringFamilyWithNewAdult(
          familyId,
          v1CaseOpenedAtLocal,
          firstName,
          lastName,
          gender,
          age?.toJSON(),
          optional(ethnicity),
          isInHousehold,
          optional(relationshipToFamily),
          address == null
            ? null
            : new Address({ ...address, id: crypto.randomUUID() }),
          optional(phoneNumber),
          phoneType,
          optional(emailAddress),
          emailType,
          notes == null ? undefined : notes,
          concerns == null ? undefined : concerns
        );
        //TODO: Error handling (start with a basic error dialog w/ request to share a screenshot, and App Insights logging)
        onClose(familyId);
      }
    });
  }

  return (
    <Drawer
      anchor="right"
      open
      onClose={() => onClose()}
      slotProps={{
        paper: {
          sx: {
            width: { xs: '100%', sm: 600 },
            boxSizing: 'border-box',
            top: 45,
            height: 'calc(100% - 45px)',
          },
        },
      }}
    >
      <DrawerBody>
        <Grid container spacing={2}>
          <Grid item xs={12}>
            <Typography variant="h6">
              Create Partnering Family - First Adult
            </Typography>
          </Grid>

          <Grid item xs={12}>
            <Typography variant="body2" color="text.secondary">
              Provide the basic information needed for the first adult in the
              family.
            </Typography>
          </Grid>

          {/* <Grid item xs={12}>
          <ValidateDatePicker
            label="When was this Case opened?"
            value={v1CaseOpenedAtLocal}
            disableFuture
            onChange={(date) =>
              date && setFields({ ...fields, v1CaseOpenedAtLocal: date })
            }
            onErrorChange={setReferralDateError}
            textFieldProps={{ fullWidth: true, required: true }}
          />
        </Grid> */}

          <Grid item xs={12} sm={6}>
            <TextField
              required
              label="First Name"
              fullWidth
              size="small"
              value={firstName}
              onChange={(e) =>
                setFields({ ...fields, firstName: e.target.value })
              }
            />
          </Grid>

          <Grid item xs={12} sm={6}>
            <TextField
              required
              label="Last Name"
              fullWidth
              size="small"
              value={lastName}
              onChange={(e) =>
                setFields({ ...fields, lastName: e.target.value })
              }
            />
          </Grid>

          <Grid item xs={12} sm={6}>
            <Autocomplete
              fullWidth
              size="small"
              options={relationshipTypes}
              value={
                relationshipTypes.find((r) => r === relationshipToFamily) ??
                null
              }
              onChange={(_, value) =>
                setFields({
                  ...fields,
                  relationshipToFamily: value ?? '',
                })
              }
              renderInput={(params) => (
                <TextField {...params} label="Relationship to Family" />
              )}
            />
          </Grid>

          <Grid item xs={12} sm={6}>
            <FormGroup row>
              <FormControlLabel
                control={
                  <Checkbox
                    checked={isInHousehold}
                    onChange={(e) =>
                      setFields({
                        ...fields,
                        isInHousehold: e.target.checked,
                      })
                    }
                    size="small"
                  />
                }
                label="In Household"
              />
            </FormGroup>
          </Grid>

          <Grid item xs={12}>
            <FormControl>
              <FormLabel>Gender</FormLabel>
              <RadioGroup
                row
                value={gender == null ? null : Gender[gender]}
                onChange={(e) =>
                  setFields({
                    ...fields,
                    gender: Gender[e.target.value as keyof typeof Gender],
                  })
                }
              >
                <FormControlLabel
                  value="Male"
                  control={<Radio size="small" />}
                  label="Male"
                />
                <FormControlLabel
                  value="Female"
                  control={<Radio size="small" />}
                  label="Female"
                />
                <FormControlLabel
                  value="SeeNotes"
                  control={<Radio size="small" />}
                  label="See Notes"
                />
              </RadioGroup>
            </FormControl>
          </Grid>

          <Grid item xs={12} sm={6}>
            <ValidateDatePicker
              label="Date of birth"
              value={dateOfBirth}
              maxDate={subYears(new Date(), 16)}
              openTo="year"
              onChange={(date) => setFields({ ...fields, dateOfBirth: date })}
              onErrorChange={setDobError}
              textFieldProps={{ size: 'small', fullWidth: true }}
            />
          </Grid>

          <Grid item xs={12} sm={6}>
            <FormControl fullWidth size="small">
              <InputLabel id="ethnicity-label">Ethnicity</InputLabel>
              <Select
                labelId="ethnicity-label"
                label="Ethnicity"
                value={ethnicity}
                onChange={(e) =>
                  setFields({ ...fields, ethnicity: e.target.value as string })
                }
              >
                <MenuItem value="" disabled>
                  Select an ethnicity
                </MenuItem>
                {ethnicities.map((e) => (
                  <MenuItem key={e} value={e}>
                    {e}
                  </MenuItem>
                ))}
              </Select>
            </FormControl>
          </Grid>

          <Grid item xs={12} sm={6}>
            <TextField
              id="phone-number"
              label="Phone Number"
              fullWidth
              size="small"
              type="tel"
              value={phoneNumber}
              onChange={(e) =>
                setFields({ ...fields, phoneNumber: e.target.value })
              }
            />
          </Grid>

          <Grid item xs={12} sm={6}>
            <RadioGroup
              aria-label="Phone type"
              name="phoneType"
              row
              value={PhoneNumberType[phoneType]}
              onChange={(e) =>
                setFields({
                  ...fields,
                  phoneType:
                    PhoneNumberType[
                      e.target.value as keyof typeof PhoneNumberType
                    ],
                })
              }
            >
              <FormControlLabel
                value={PhoneNumberType[PhoneNumberType.Mobile]}
                control={<Radio size="small" />}
                label="Mobile"
              />
              <FormControlLabel
                value={PhoneNumberType[PhoneNumberType.Home]}
                control={<Radio size="small" />}
                label="Home"
              />
              <FormControlLabel
                value={PhoneNumberType[PhoneNumberType.Work]}
                control={<Radio size="small" />}
                label="Work"
              />
            </RadioGroup>
          </Grid>

          <Grid item xs={12} sm={6}>
            <TextField
              id="email-address"
              label="Email Address"
              fullWidth
              size="small"
              type="email"
              value={emailAddress}
              onChange={(e) =>
                setFields({ ...fields, emailAddress: e.target.value })
              }
            />
          </Grid>

          <Grid item xs={12} sm={6}>
            <RadioGroup
              aria-label="Email type"
              name="emailType"
              row
              value={EmailAddressType[emailType]}
              onChange={(e) =>
                setFields({
                  ...fields,
                  emailType:
                    EmailAddressType[
                      e.target.value as keyof typeof EmailAddressType
                    ],
                })
              }
            >
              <FormControlLabel
                value={EmailAddressType[EmailAddressType.Personal]}
                control={<Radio size="small" />}
                label="Personal"
              />
              <FormControlLabel
                value={EmailAddressType[EmailAddressType.Work]}
                control={<Radio size="small" />}
                label="Work"
              />
            </RadioGroup>
          </Grid>

          <AddressFormFields
            address={address}
            onEdit={(value) => setFields({ ...fields, address: value })}
          />

          <Grid item xs={12}>
            <TextField
              label="Concerns"
              multiline
              fullWidth
              minRows={2}
              size="small"
              slotProps={{
                input: {
                  startAdornment: (
                    <InputAdornment position="start">
                      <WarningIcon />
                    </InputAdornment>
                  ),
                },
              }}
              value={concerns ?? ''}
              onChange={(e) =>
                setFields({ ...fields, concerns: e.target.value })
              }
            />
          </Grid>

          <Grid item xs={12}>
            <TextField
              label="Notes"
              multiline
              fullWidth
              minRows={2}
              size="small"
              value={notes ?? ''}
              onChange={(e) => setFields({ ...fields, notes: e.target.value })}
              helperText="This note is associated with this family member."
            />
          </Grid>
        </Grid>
      </DrawerBody>
      <DrawerFooter>
        <DrawerCancelButton onClick={() => onClose()} />

        <Button
          variant="contained"
          color="primary"
          onClick={save}
          disabled={dobError}
        >
          Create Family
        </Button>
      </DrawerFooter>
    </Drawer>
  );
}
