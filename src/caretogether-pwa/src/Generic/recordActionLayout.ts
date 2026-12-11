import { MOBILE_BOTTOM_NAV_HEIGHT } from '../Shell/shellLayoutConstants';

export const RECORD_ACTION_DOCK_HEIGHT = 65;
export const RECORD_HEADER_CONTROL_SIZE = 40;

export const recordActionDockBottom = `calc(${MOBILE_BOTTOM_NAV_HEIGHT}px + env(safe-area-inset-bottom))`;

export const recordActionBottomClearance = `calc(${RECORD_ACTION_DOCK_HEIGHT}px + ${recordActionDockBottom} + 16px)`;

export const recordActionSideNavDockBottom = 'env(safe-area-inset-bottom)';

export const recordActionSideNavBottomClearance = `calc(${RECORD_ACTION_DOCK_HEIGHT}px + ${recordActionSideNavDockBottom} + 16px)`;
