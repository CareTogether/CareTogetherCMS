import { useCallback, useMemo, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { Search as SearchIcon } from '@mui/icons-material';
import {
  Autocomplete,
  Box,
  Container,
  FilterOptionsState,
  IconButton,
  InputAdornment,
  Paper,
  TextField,
  useMediaQuery,
  useTheme,
} from '@mui/material';
import { familyNameString } from '../Families/FamilyName';
import { CombinedFamilyInfo } from '../GeneratedClient';
import { useVisibleFamilies } from '../Model/Data';
import { useAppNavigate } from '../Hooks/useAppNavigate';
import { personNameString } from '../Families/PersonName';
import {
  filterAndRankShellSearchResults,
  normalizeShellSearchText,
} from './shellSearch';
import {
  ShellSearchMatchDetail,
  ShellSearchMatchExplanation,
} from './ShellSearchMatchExplanation';

const MAX_DISPLAYED_RESULTS = 100;

const v2DesktopSearchFieldSx = {
  '& .MuiOutlinedInput-root': {
    backgroundColor: 'background.paper',
    borderRadius: 1,
  },
  '& input': { color: 'text.primary' },
  '& input::placeholder': { color: 'text.secondary', opacity: 1 },
  '& .MuiInputAdornment-root .MuiSvgIcon-root': { color: 'text.secondary' },
} as const;

interface FamilySearchResult {
  id: string;
  label: string;
  normalizedPrimaryContactFirstName: string;
  normalizedPrimaryContactLastName: string;
  normalizedPrimaryContactName: string;
  normalizedOtherNameTexts: string[];
  normalizedSearchText: string;
  phones: string[];
  matchDetails: ShellSearchMatchDetail[];
  isClient: boolean;
  isVolunteer: boolean;
}

function buildFamilySearchResult(
  family: CombinedFamilyInfo
): FamilySearchResult {
  const primaryContactPersonId =
    family.family?.primaryFamilyContactPersonId?.toLowerCase();
  let normalizedPrimaryContactFirstName = '';
  let normalizedPrimaryContactLastName = '';
  let normalizedPrimaryContactName = '';
  const normalizedOtherNameTexts: string[] = [];
  const primaryContactMatchDetails: ShellSearchMatchDetail[] = [];
  const otherNameMatchDetails: ShellSearchMatchDetail[] = [];
  const otherMatchDetails: ShellSearchMatchDetail[] = [];
  const textParts: string[] = [];
  const phones: string[] = [];

  for (const adult of family.family?.adults ?? []) {
    const person = adult.item1;
    if (!person) continue;

    const normalizedName = normalizeShellSearchText(personNameString(person));
    if (person.id?.toLowerCase() === primaryContactPersonId) {
      normalizedPrimaryContactFirstName = normalizeShellSearchText(
        person.firstName ?? ''
      );
      normalizedPrimaryContactLastName = normalizeShellSearchText(
        person.lastName ?? ''
      );
      normalizedPrimaryContactName = normalizedName;
      primaryContactMatchDetails.push({
        label: 'Primary contact',
        value: personNameString(person),
        normalizedValue: normalizedName,
      });
    } else {
      normalizedOtherNameTexts.push(normalizedName);
      otherNameMatchDetails.push({
        label: 'Household member',
        value: personNameString(person),
        normalizedValue: normalizedName,
      });
    }

    for (const email of person.emailAddresses ?? []) {
      if (!email.address) continue;
      textParts.push(email.address.toLowerCase());
      otherMatchDetails.push({
        label: 'Email',
        value: email.address,
        normalizedValue: normalizeShellSearchText(email.address),
      });
    }

    for (const phone of person.phoneNumbers ?? []) {
      if (!phone.number) continue;
      const phoneDigits = phone.number.replace(/[^0-9]/g, '');
      phones.push(phoneDigits);
      otherMatchDetails.push({
        label: 'Phone',
        value: phone.number,
        normalizedValue: normalizeShellSearchText(phone.number),
        phoneDigits,
      });
    }

    for (const address of person.addresses ?? []) {
      const addressValue = [
        address.line1,
        address.line2,
        address.city,
        address.state,
        address.county,
        address.postalCode,
      ]
        .filter(Boolean)
        .join(', ');
      const normalizedAddress = normalizeShellSearchText(addressValue);
      textParts.push(normalizedAddress);
      otherMatchDetails.push({
        label: 'Address',
        value: addressValue,
        normalizedValue: normalizedAddress,
      });
    }
  }

  for (const child of family.family?.children ?? []) {
    const childName = personNameString(child);
    const normalizedChildName = normalizeShellSearchText(childName);
    normalizedOtherNameTexts.push(normalizedChildName);
    otherNameMatchDetails.push({
      label: 'Household member',
      value: childName,
      normalizedValue: normalizedChildName,
    });
  }

  return {
    id: family.family!.id!,
    label: familyNameString(family) || family.family!.id!,
    normalizedPrimaryContactFirstName,
    normalizedPrimaryContactLastName,
    normalizedPrimaryContactName,
    normalizedOtherNameTexts,
    normalizedSearchText: normalizeShellSearchText(textParts.join(' ')),
    phones,
    matchDetails: primaryContactMatchDetails.concat(
      otherNameMatchDetails,
      otherMatchDetails
    ),
    isClient: family.partneringFamilyInfo != null,
    isVolunteer: family.volunteerFamilyInfo != null,
  };
}

function familyTypeSuffix(result: FamilySearchResult): string {
  if (result.isClient && result.isVolunteer) return ' (client/volunteer)';
  if (result.isClient) return ' (client)';
  if (result.isVolunteer) return ' (volunteer)';
  return '';
}

interface ShellSearchBarProps {
  v2DesktopPresentation?: boolean;
  openMobileSearch: boolean;
  setOpenMobileSearch: (value: boolean) => void;
}
export function ShellSearchBar({
  v2DesktopPresentation = false,
  openMobileSearch,
  setOpenMobileSearch,
}: ShellSearchBarProps) {
  const theme = useTheme();
  const isDesktop = useMediaQuery(theme.breakpoints.up('md'));
  const useV2Dropdown = v2DesktopPresentation && isDesktop;

  const families = useVisibleFamilies();

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const searchBoxRef = useRef<any | null>(null);

  const navigateTo = useAppNavigate();

  const [searchText, setSearchText] = useState('');

  const searchResults = useMemo(
    () => families.map(buildFamilySearchResult),
    [families]
  );

  const filterFamilies = useCallback(
    (
      results: FamilySearchResult[],
      state: FilterOptionsState<FamilySearchResult>
    ) =>
      filterAndRankShellSearchResults(
        results,
        state.inputValue,
        MAX_DISPLAYED_RESULTS
      ),
    []
  );

  function openAndFocusSearch() {
    flushSync(() => {
      setOpenMobileSearch(true);
    });
    searchBoxRef.current.click();
  }

  const selectFamily = useCallback(
    (_event: React.SyntheticEvent, result: FamilySearchResult | null) => {
      if (!result) return;
      setSearchText('');
      navigateTo.family(result.id);
    },
    [navigateTo]
  );

  const getOptionLabel = useCallback(
    (result: FamilySearchResult) => result.label,
    []
  );

  const searchInner = (
    <Autocomplete
      ref={searchBoxRef}
      size={isDesktop && !useV2Dropdown ? 'small' : 'medium'}
      fullWidth
      onBlur={() => setOpenMobileSearch(false)}
      autoHighlight
      value={null}
      inputValue={searchText}
      onInputChange={(_event, value, reason) => {
        if (reason === 'selectOption' || reason === 'reset') return;
        setSearchText(value);
      }}
      options={searchResults}
      openOnFocus
      filterOptions={filterFamilies}
      getOptionKey={(result) => result.id}
      getOptionLabel={getOptionLabel}
      onChange={selectFamily}
      renderOption={(props, result) => (
        <li {...props}>
          <div
            style={{
              overflow: 'hidden',
              textOverflow: 'ellipsis',
              whiteSpace: 'nowrap',
            }}
          >
            {result.label}
            <small className="ph-unmask" style={{ opacity: 0.7 }}>
              {familyTypeSuffix(result)}
            </small>
            <ShellSearchMatchExplanation
              details={result.matchDetails}
              query={searchText}
            />
          </div>
        </li>
      )}
      slots={{ paper: Paper }}
      slotProps={{
        paper: {
          sx: {
            backgroundColor: theme.palette.primary.light,
            color: theme.palette.primary.contrastText,
            ...(useV2Dropdown && {
              backgroundColor: '#FFFFFF',
              color: theme.palette.text.primary,
              '& small, & .MuiTypography-caption': {
                color: theme.palette.text.secondary,
                opacity: 1,
              },
              '& .MuiAutocomplete-option:hover, & .MuiAutocomplete-option.Mui-focused':
                { backgroundColor: theme.palette.action.hover },
              '& .MuiAutocomplete-option[aria-selected="true"]': {
                backgroundColor: theme.palette.action.selected,
                '&.Mui-focused, &:hover': {
                  backgroundColor: theme.palette.action.hover,
                },
              },
            }),
          },
        },
      }}
      renderInput={(params) => (
        <TextField
          id={params.id}
          disabled={params.disabled}
          fullWidth={params.fullWidth}
          size={params.size}
          variant="outlined"
          placeholder="Search families and people"
          sx={
            useV2Dropdown
              ? v2DesktopSearchFieldSx
              : {
                  '.Mui-focused': {
                    backgroundColor: theme.palette.primary.dark,
                  },
                  '& input, & .MuiInputAdornment-root': {
                    color: theme.palette.primary.contrastText,
                  },
                  '& .MuiOutlinedInput-notchedOutline, .Mui-focused & .MuiOutlinedInput-notchedOutline':
                    {
                      borderColor: '#fff8',
                    },
                }
          }
          slotProps={{
            ...params.slotProps,
            input: {
              ...params.slotProps.input,
              endAdornment: (
                <InputAdornment position="end">
                  <SearchIcon />
                </InputAdornment>
              ),
            },
            htmlInput: {
              ...params.slotProps.htmlInput,
              type: 'search',
            },
          }}
        />
      )}
    />
  );

  if (useV2Dropdown) {
    return <Box sx={{ width: '100%' }}>{searchInner}</Box>;
  }

  return (
    <Container
      maxWidth={isDesktop ? 'xs' : false}
      sx={{
        width: { xs: openMobileSearch ? '100%' : 6, md: '100%' },
        marginRight: 4,
        marginLeft: 0,
      }}
      style={{ paddingLeft: 0, paddingRight: isDesktop ? 0 : 3 }}
    >
      {isDesktop ? (
        <Container maxWidth="xs" style={{ padding: 0 }}>
          {searchInner}
        </Container>
      ) : openMobileSearch ? (
        searchInner
      ) : (
        <IconButton
          size="large"
          sx={{ color: theme.palette.primary.contrastText }}
          onClick={openAndFocusSearch}
        >
          <SearchIcon />
        </IconButton>
      )}
    </Container>
  );
}
