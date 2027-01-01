import { safeMode, started, damaged } from './system/boot';
import './utils/workspaceBoot';
import { applyTransparency, loadTransparency } from './utils/panelTransparency';
import {createRoot} from 'react-dom/client';
import App from './App.tsx';
import { SafeMode } from './system/SafeMode';
import { dailyBackup } from './system/store';
import './system/access';
import { ImportGuard } from './components/ImportGuard';
import './index.css';

applyTransparency(loadTransparency());

createRoot(document.getElementById('root')!).render(
  safeMode ? (
    <SafeMode />
  ) : (
    <ImportGuard>
      <App />
    </ImportGuard>
  ),
);

// Running for a while counts as a good start; that is also when the daily backup is made.
if (!safeMode)
  window.setTimeout(() => {
    started();
    // A setting that had to be set aside is a reason to keep the older backups as they are.
    if (!damaged.length) void dailyBackup();
  }, 10_000);
