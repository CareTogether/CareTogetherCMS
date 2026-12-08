import { Business, LocationOn } from '@mui/icons-material';
import { ListSubheader } from '@mui/material';
import { useLocation } from 'react-router-dom';
import { ListItemLink } from '../Shell/ListItemLink';
import { useSelectedLocationContext } from '../Model/Data';
import { useGlobalPermissionsLoadable } from '../Model/SessionModel';
import { Permission } from '../GeneratedClient';
import {
  groupSettingsSectionsByCategory,
  isSettingsCategoryActive,
  isSettingsSectionActive,
  settingsCategoryPath,
  type SettingsCategory,
} from './settingsSections';
import { useSettingsNavigationSections } from './useSettingsNavigationSections';

const categoryIcons: Record<SettingsCategory, typeof Business> = {
  tenant: Business,
  location: LocationOn,
};

export function SettingsSidebarNavigation({
  collapsed,
}: {
  collapsed: boolean;
}) {
  const route = useLocation();
  const context = useSelectedLocationContext();
  const permissions = useGlobalPermissionsLoadable();
  const sections = useSettingsNavigationSections();
  if (!context || !permissions(Permission.AccessSettingsScreen)) return null;
  const base = `/org/${context.organizationId}/${context.locationId}/settings`;
  return (
    <>
      {!collapsed && (
        <ListSubheader
          className="ph-unmask"
          disableSticky
          sx={{
            backgroundColor: 'transparent',
            color: '#fff8',
            lineHeight: '32px',
            mt: 1,
          }}
        >
          Settings
        </ListSubheader>
      )}
      {groupSettingsSectionsByCategory(sections).map(
        ({ category, sections: categorySections }) => {
          const Icon = categoryIcons[category.id];
          const categoryPath = settingsCategoryPath(
            context.organizationId,
            context.locationId,
            category.id
          );
          const categoryActive = isSettingsCategoryActive(
            route.pathname,
            category.id
          );
          return (
            <ListItemLink
              key={category.id}
              className="ph-unmask"
              to={categoryPath}
              buttonProps={{
                role: 'link',
                'aria-current':
                  route.pathname.replace(/\/+$/, '') === categoryPath
                    ? 'page'
                    : undefined,
              }}
              primary={category.navigationLabel}
              icon={<Icon sx={{ color: '#fff8' }} />}
              collapsed={collapsed}
              defaultOpen={categoryActive}
              hideToggle
              isActive={categoryActive}
            >
              {categorySections.map((section) => {
                const active = isSettingsSectionActive(
                  route.pathname,
                  section.path
                );
                return (
                  <ListItemLink
                    key={section.id}
                    className="ph-unmask"
                    primary={section.cardLabel ?? section.label}
                    to={`${base}/${section.path}`}
                    buttonProps={{
                      role: 'link',
                      'aria-current': active ? 'page' : undefined,
                    }}
                    paddingLeft={3}
                    isActive={active}
                    wrapText
                  />
                );
              })}
            </ListItemLink>
          );
        }
      )}
    </>
  );
}
