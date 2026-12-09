import { useFeatureFlagEnabled } from 'posthog-js/react';
import { Permission } from '../GeneratedClient';
import {
  useGlobalPermissionsLoadable,
  useUserIsOrganizationAdministratorLoadable,
} from '../Model/SessionModel';
import {
  ORGANIZATION_CATEGORIES_FEATURE_FLAG,
  SELF_SERVICE_POLICY_FEATURE_FLAG,
} from '../featureFlags';
import { getSettingsNavigationSections } from './settingsSections';

/** The Settings sections the current user can open, in navigation order. */
export function useSettingsNavigationSections() {
  const permissions = useGlobalPermissionsLoadable();
  const policyEnabled =
    useFeatureFlagEnabled(SELF_SERVICE_POLICY_FEATURE_FLAG) === true;
  const isOrganizationAdministrator =
    useUserIsOrganizationAdministratorLoadable() === true;
  const organizationCategoriesEnabled =
    useFeatureFlagEnabled(ORGANIZATION_CATEGORIES_FEATURE_FLAG) === true;
  return getSettingsNavigationSections({
    canAccessSettings: permissions(Permission.AccessSettingsScreen),
    policyEnabled,
    isOrganizationAdministrator,
    organizationCategoriesEnabled,
  });
}
