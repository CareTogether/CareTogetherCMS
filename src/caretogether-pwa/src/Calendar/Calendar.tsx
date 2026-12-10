import { FAMILY_SCREEN_V2_EARLY_ACCESS_FEATURE_FLAG } from '../featureFlags';
import { v2Typography } from '../Families/v2Typography';
import { useFeatureFlagEnabled } from 'posthog-js/react';
import { Container, Stack, Typography } from '@mui/material';
import {
  useLocationConfiguration,
  useOrganizationConfiguration,
} from '../Model/ConfigurationModel';
import { useScreenTitle } from '../Shell/ShellScreenTitle';
import { CalendarScheduler } from './CalendarScheduler';

function Calendar({ title = 'Calendar' }: { title?: string }) {
  const isV2 =
    useFeatureFlagEnabled(FAMILY_SCREEN_V2_EARLY_ACCESS_FEATURE_FLAG) === true;
  const organizationConfiguration = useOrganizationConfiguration();
  const locationConfiguration = useLocationConfiguration();

  useScreenTitle(title);

  return (
    <Container disableGutters maxWidth={false} sx={{ minWidth: 0 }}>
      <Stack direction="column" sx={{ minWidth: 0 }}>
        {isV2 && (
          <Typography
            className="ph-unmask"
            {...v2Typography.pageTitle}
            component="h1"
            sx={{ mt: { xs: 1, sm: 2 }, mb: { xs: 1, sm: 2 }, flexShrink: 0 }}
          >
            {title}
          </Typography>
        )}
        <Stack direction="row" sx={{ justifyContent: 'space-between' }}>
          <Typography variant="h5" sx={{ marginTop: isV2 ? 0 : 3 }}>
            <strong>{locationConfiguration?.name}</strong> (
            {organizationConfiguration?.organizationName})
          </Typography>
        </Stack>
        <CalendarScheduler />
      </Stack>
    </Container>
  );
}

export { Calendar };
