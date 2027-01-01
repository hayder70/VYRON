import { uiLocale } from '../i18n/runtime';
import { useEffect, useState } from 'react';
import { BatteryFull, Volume2, Wifi } from 'lucide-react';
import { VyronMark } from './AppIcons';

interface WindowsTaskbarProps {
  visible: boolean;
  isLightWallpaper: boolean;
  accent: string;
  violet: string;
  timeZone?: string;
  onNotify: (message: string) => void;
  onToggleWorkspace: () => void;
}

export function WindowsTaskbar({
  visible,
  isLightWallpaper,
  accent,
  violet,
  timeZone,
  onNotify,
  onToggleWorkspace,
}: WindowsTaskbarProps) {
  const [now, setNow] = useState(() => new Date());

  useEffect(() => {
    const id = window.setInterval(() => setNow(new Date()), 15000);
    return () => window.clearInterval(id);
  }, []);

  if (!visible) return null;

  const tzOpt = timeZone ? { timeZone } : {};
  let timeLabel: string;
  let dateLabel: string;
  try {
    timeLabel = now.toLocaleTimeString([], {
      hour: '2-digit',
      minute: '2-digit',
      hour12: true,
      ...tzOpt,
    });
    dateLabel = now.toLocaleDateString(uiLocale(), tzOpt);
  } catch {
    timeLabel = now.toLocaleTimeString([], {
      hour: '2-digit',
      minute: '2-digit',
      hour12: true,
    });
    dateLabel = now.toLocaleDateString();
  }

  return (
    <footer
      className={`fixed right-0 bottom-0 left-0 z-35 flex h-[42px] items-center justify-between px-4 backdrop-blur-2xl transition-colors duration-200 ${
        isLightWallpaper
          ? 'border-t border-black/10 bg-[#f2f5fa]/82 text-slate-800'
          : 'border-t border-white/[0.07] bg-[#07070a]/84 text-stone-200'
      }`}
    >
      <div className="hidden text-[11px] opacity-65 sm:block">
        Windows 11 Desktop · Native Taskbar
      </div>

      <div className="mx-auto flex items-center gap-1 sm:mx-0">
        <button
          type="button"
          title="Windows Start Menu (Untouched)"
          aria-label="Windows Start Menu"
          onClick={() => onNotify('Native Windows Start Menu remains untouched')}
          className="grid h-8 w-8 cursor-pointer place-items-center rounded-md transition-colors hover:bg-white/12"
        >
          <svg width="17" height="17" viewBox="0 0 24 24" aria-hidden="true">
            <rect x="2.5" y="2.5" width="8.8" height="8.8" rx="1" fill="#38bdf8" />
            <rect x="12.7" y="2.5" width="8.8" height="8.8" rx="1" fill="#38bdf8" fillOpacity="0.92" />
            <rect x="2.5" y="12.7" width="8.8" height="8.8" rx="1" fill="#0ea5e9" />
            <rect x="12.7" y="12.7" width="8.8" height="8.8" rx="1" fill="#0ea5e9" fillOpacity="0.92" />
          </svg>
        </button>

        <button
          type="button"
          title="Native File Explorer"
          aria-label="File Explorer"
          onClick={() => onNotify('Native Windows File Explorer')}
          className="grid h-8 w-8 cursor-pointer place-items-center rounded-md transition-colors hover:bg-white/12"
        >
          <svg width="17" height="17" viewBox="0 0 24 24" fill="none" aria-hidden="true">
            <path d="M2 6a2 2 0 012-2h5l2 2h9a2 2 0 012 2v10a2 2 0 01-2 2H4a2 2 0 01-2-2V6z" fill="#fbbf24" />
            <rect x="2" y="9" width="20" height="11" rx="2" fill="#f59e0b" fillOpacity="0.88" />
          </svg>
        </button>

        <button
          type="button"
          title="VYRON Desktop Organizer"
          aria-label="Toggle VYRON Containers"
          onClick={onToggleWorkspace}
          className="relative grid h-8 w-8 cursor-pointer place-items-center rounded-md bg-white/10 transition-colors hover:bg-white/18"
        >
          <VyronMark accent={accent} violet={violet} isLight={isLightWallpaper} size={18} />
          <span
            className="absolute bottom-[2px] h-[2.5px] w-3 rounded-full"
            style={{ backgroundColor: accent }}
          />
        </button>
      </div>

      <div className="flex items-center gap-3 text-[10.5px]">
        <div className="hidden items-center gap-2 opacity-75 md:flex">
          <span>ENG</span>
          <Wifi className="h-3.5 w-3.5" />
          <Volume2 className="h-3.5 w-3.5" />
          <BatteryFull className="h-4 w-4" />
        </div>
        <div className="text-right leading-tight tabular-nums">
          <div className="font-medium">{timeLabel}</div>
          <div className="text-[9.5px] opacity-60">{dateLabel}</div>
        </div>
      </div>
    </footer>
  );
}
