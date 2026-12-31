import { applyPendingSwitch } from './workspaces';

// Imported before the program, so it runs before any module reads a setting.
applyPendingSwitch();
