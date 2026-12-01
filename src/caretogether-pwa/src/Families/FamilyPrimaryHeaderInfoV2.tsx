import { TestFamilyBadge } from './TestFamilyBadge';
import {
  Box,
  Chip,
  IconButton,
  Tooltip,
  Typography,
  useMediaQuery,
  useTheme,
} from '@mui/material';
import {
  Check as CheckIcon,
  ContentCopy as ContentCopyIcon,
  Email as EmailIcon,
  Handshake as HandshakeIcon,
  Home as HomeIcon,
  People as PeopleIcon,
  Phone as PhoneIcon,
} from '@mui/icons-material';
import { useState } from 'react';
import { CombinedFamilyInfo } from '../GeneratedClient';
import { familyLastName } from './FamilyUtils';
import { PrimaryContactEditor } from './PrimaryContactEditor';
import type { usePrimaryContactDraft } from './usePrimaryContactDraft';
import { v2Typography } from './v2Typography';

type ContactInfoCopyButtonProps = {
  value: string;
  label: string;
  onCopied: (message: string) => void;
};

function ContactInfoCopyButton({
  value,
  label,
  onCopied,
}: ContactInfoCopyButtonProps) {
  const [copied, setCopied] = useState(false);

  async function handleCopy() {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
      onCopied(`${label} copied`);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      onCopied(`Unable to copy ${label.toLowerCase()}`);
    }
  }

  return (
    <Tooltip title={copied ? 'Copied' : `Copy ${label.toLowerCase()}`}>
      <IconButton
        size="small"
        aria-label={`copy ${label.toLowerCase()}`}
        onClick={() => void handleCopy()}
        sx={{
          p: 0.25,
          minWidth: { xs: 44, sm: 0 },
          minHeight: { xs: 44, sm: 0 },
        }}
      >
        {copied ? (
          <CheckIcon color="success" fontSize="small" />
        ) : (
          <ContentCopyIcon fontSize="small" />
        )}
      </IconButton>
    </Tooltip>
  );
}

type FamilyPrimaryHeaderInfoV2Props = {
  family: CombinedFamilyInfo;
  primaryContactDraft: ReturnType<typeof usePrimaryContactDraft>;
  primaryAddressText?: string;
  primaryEmailAddress?: string;
  primaryPhoneNumber?: string;
  onCopied: (message: string) => void;
};

export function FamilyPrimaryHeaderInfoV2({
  family,
  primaryContactDraft,
  primaryAddressText,
  primaryEmailAddress,
  primaryPhoneNumber,
  onCopied,
}: FamilyPrimaryHeaderInfoV2Props) {
  const theme = useTheme();
  const isDesktop = useMediaQuery(theme.breakpoints.up('lg'));
  const familyTypeChip = family.partneringFamilyInfo ? (
    <Chip icon={<HandshakeIcon />} label="Client" />
  ) : family.volunteerFamilyInfo ? (
    <Chip icon={<PeopleIcon />} label="Volunteer" />
  ) : null;

  return (
    <Box sx={{ flex: '1 1 auto', minWidth: 0 }}>
      <Box
        sx={{
          display: 'flex',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: 1,
          minWidth: 0,
          mb: 0.5,
        }}
      >
        {isDesktop && (
          <Typography variant="h4">
            {familyLastName(family)}{' '}
            <Box component="span" className="ph-unmask">
              Family
            </Box>
          </Typography>
        )}
        <TestFamilyBadge family={family} />
        {familyTypeChip}
      </Box>
      <Box
        sx={{
          display: 'flex',
          flexWrap: 'wrap',
          alignItems: 'center',
          columnGap: 2,
          rowGap: 0.5,
        }}
      >
        <Box>
          <PrimaryContactEditor family={family} draft={primaryContactDraft} />
        </Box>
        {primaryEmailAddress && (
          <Box
            sx={{
              display: 'flex',
              alignItems: 'center',
              gap: 0.5,
              minWidth: { xs: 0, sm: 'auto' },
              maxWidth: { xs: '100%', sm: 'none' },
            }}
          >
            <EmailIcon fontSize="small" color="action" />
            <Typography
              {...v2Typography.browserCell}
              sx={{
                minWidth: { xs: 0, sm: 'auto' },
                overflowWrap: { xs: 'anywhere', sm: 'normal' },
              }}
            >
              {primaryEmailAddress}
            </Typography>
            <ContactInfoCopyButton
              value={primaryEmailAddress}
              label="Email"
              onCopied={onCopied}
            />
          </Box>
        )}
        {primaryPhoneNumber && (
          <Box
            sx={{
              display: 'flex',
              alignItems: 'center',
              gap: 0.5,
              minWidth: { xs: 0, sm: 'auto' },
              maxWidth: { xs: '100%', sm: 'none' },
            }}
          >
            <PhoneIcon fontSize="small" color="action" />
            <Typography
              {...v2Typography.browserCell}
              sx={{
                minWidth: { xs: 0, sm: 'auto' },
                overflowWrap: { xs: 'anywhere', sm: 'normal' },
              }}
            >
              {primaryPhoneNumber}
            </Typography>
            <ContactInfoCopyButton
              value={primaryPhoneNumber}
              label="Phone number"
              onCopied={onCopied}
            />
          </Box>
        )}
        {primaryAddressText && (
          <Box
            sx={{
              display: 'flex',
              alignItems: 'center',
              gap: 0.5,
              minWidth: { xs: 0, sm: 'auto' },
              maxWidth: { xs: '100%', sm: 'none' },
            }}
          >
            <HomeIcon fontSize="small" color="action" />
            <Typography
              {...v2Typography.browserCell}
              sx={{
                minWidth: { xs: 0, sm: 'auto' },
                overflowWrap: { xs: 'anywhere', sm: 'normal' },
              }}
            >
              {primaryAddressText}
            </Typography>
            <ContactInfoCopyButton
              value={primaryAddressText}
              label="Address"
              onCopied={onCopied}
            />
          </Box>
        )}
      </Box>
    </Box>
  );
}
