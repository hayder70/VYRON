import { useRef, useState } from 'react';
import {
  AlarmClock,
  Check,
  CircleHelp,
  CloudSun,
  Download,
  FileDown,
  FileUp,
  Undo2,
  Eye,
  FolderInput,
  ImagePlus,
  LayoutGrid,
  LayoutList,
  Lock,
  Monitor,
  Pencil,
  Plus,
  RotateCcw,
  SlidersHorizontal,
  Sparkles,
  Unlock,
} from 'lucide-react';
import { BrandLogo, type BrandingMode } from './BrandLogo';
import { MoreMenu } from './MoreMenu';
import type { WindowPosition, WorkspaceZone } from '../types/vyron';

interface FloatingTopBarProps {
  onToggleWeather: () => void;
  onHelp: () => void;
  onLooks: () => void;
  onExportPreset: () => void;
  onImportPreset: () => void;
  onUndoImport?: () => void;
  openAll: boolean;
  onToggleOpenAll: () => void;
  onArrange: () => void;
  /** Installed program only: the person's desktop in sections, and the eye that moves VYRON away. */
  desktopFiles?: boolean;
  onToggleDesktopFiles?: () => void;
  onHide?: () => void;
  visible: boolean;
  zone: WorkspaceZone;
  accent: string;
  violet: string;
  isLight: boolean;
  studioOpen: boolean;
  editMode: boolean;
  layoutLocked: boolean;
  lang?: 'en' | 'ar';
  wallpaperHubOpen?: boolean;
  logoCustomPos?: WindowPosition;
  brandingMode: BrandingMode;
  onMoveLogoCustom: (pos: WindowPosition) => void;
  onToggleLock: () => void;
  onZoneChange: (zone: WorkspaceZone) => void;
  onOpenLauncher: () => void;
  onOpenWallpaperHub?: () => void;
  onAddGroup: () => void;
  onToggleEditMode: () => void;
  onToggleStudio: () => void;
  onDownloadProject: () => void;
  desktopView: boolean;
  onToggleDesktopView: () => void;
  onOpenLibrary: () => void;
  clocksOpen: boolean;
  clocksBusy: boolean;
  onToggleClocks: () => void;
}

/**
 * 2050 Whisper Corner Chrome:
 * Zero top bar slicing the horizon — URUK ARC-7 VYRON logo lockup (freely draggable when unlocked)
 * and ultra-quiet circular glass utility orbs dissolving into the right corner.
 */
export function FloatingTopBar({
  onToggleWeather,
  onHelp,
  onLooks,
  onExportPreset,
  onImportPreset,
  onUndoImport,
  openAll,
  onToggleOpenAll,
  onArrange,
  desktopFiles,
  onToggleDesktopFiles,
  onHide,
  visible,
  accent,
  violet,
  isLight,
  studioOpen,
  editMode,
  layoutLocked,
  lang = 'en',
  wallpaperHubOpen = false,
  logoCustomPos,
  brandingMode,
  onMoveLogoCustom,
  onToggleLock,
  onOpenWallpaperHub,
  onAddGroup,
  onToggleEditMode,
  onToggleStudio,
  onDownloadProject,
  desktopView,
  onToggleDesktopView,
  onOpenLibrary,
  clocksOpen,
  clocksBusy,
  onToggleClocks,
}: FloatingTopBarProps) {
  const [dragPos, setDragPos] = useState<WindowPosition | null>(null);
  const dragRef = useRef<{
    startX: number;
    startY: number;
    origX: number;
    origY: number;
  } | null>(null);

  if (!visible) return null;
  const ar = lang === 'ar';

  const handleLogoDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (layoutLocked || e.button !== 0) return;
    e.stopPropagation();
    const rect = e.currentTarget.getBoundingClientRect();
    e.currentTarget.setPointerCapture(e.pointerId);
    dragRef.current = {
      startX: e.clientX,
      startY: e.clientY,
      origX: rect.left,
      origY: rect.top,
    };
  };

  const handleLogoMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const st = dragRef.current;
    if (!st) return;
    setDragPos({
      x: Math.max(12, Math.min(window.innerWidth - 180, st.origX + (e.clientX - st.startX))),
      y: Math.max(10, Math.min(window.innerHeight - 60, st.origY + (e.clientY - st.startY))),
    });
  };

  const handleLogoUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragRef.current) return;
    e.currentTarget.releasePointerCapture(e.pointerId);
    dragRef.current = null;
    if (dragPos) {
      onMoveLogoCustom(dragPos);
      setDragPos(null);
    }
  };

  const activeLogoPos = dragPos ?? logoCustomPos;

  return (
    <header className="pointer-events-none fixed inset-x-0 top-0 z-40 has-[[role=menu]]:z-[60] flex items-center justify-end px-7 py-5">
      {/* URUK ARC-7 VYRON emblem & wordmark lockup — freely draggable when unlocked */}
      <div
        onPointerDown={handleLogoDown}
        onPointerMove={handleLogoMove}
        onPointerUp={handleLogoUp}
        data-help="brand"
        style={
          activeLogoPos
            ? {
                left: `${activeLogoPos.x}px`,
                top: `${activeLogoPos.y}px`,
              }
            : { left: '28px', top: '20px' }
        }
        className={`pointer-events-auto fixed flex shrink-0 items-center gap-3 opacity-92 transition-opacity hover:opacity-100 ${
          layoutLocked ? 'cursor-default' : 'cursor-grab active:cursor-grabbing'
        }`}
      >
        <BrandLogo mode={brandingMode} isLight={isLight} />
      </div>

      {/* Right: Quiet translucent corner action orbs */}
      <div className="pointer-events-auto flex max-w-[calc(100vw-250px)] flex-wrap items-center justify-end gap-1.5 opacity-92 transition-opacity hover:opacity-100 has-[[role=menu]]:opacity-100">
        {onHide && (
          <button
            type="button"
            onClick={onHide}
            data-help="show-desktop"
            aria-label={lang === 'ar' ? 'إظهار سطح المكتب الحقيقي' : 'Show the real desktop'}
            className="vyron-fluid-node vyron-text-primary grid h-8 w-8 cursor-pointer place-items-center rounded-full hover:bg-white/10"
          >
            <Eye className="h-4 w-4" style={{ color: accent }} />
          </button>
        )}

        {desktopFiles !== undefined && (
          <button
            type="button"
            onClick={onToggleDesktopFiles}
            aria-pressed={desktopFiles}
            data-help="my-files"
            className={`vyron-fluid-node flex h-8 cursor-pointer items-center gap-1.5 rounded-full px-3 text-[11px] font-medium ${
              desktopFiles ? 'vyron-accent-ring vyron-accent-soft' : 'vyron-text-primary hover:bg-white/10'
            }`}
          >
            <FolderInput className="h-3.5 w-3.5 shrink-0" style={{ color: accent }} />
            <span className="whitespace-nowrap">{lang === 'ar' ? 'ملفاتي' : 'My files'}</span>
          </button>
        )}

        <button
          type="button"
          onClick={onToggleWeather}
          data-help="weather"
          className="vyron-fluid-node vyron-text-primary flex h-8 cursor-pointer items-center gap-1.5 rounded-full px-3 text-[11px] font-medium hover:bg-white/10"
        >
          <CloudSun className="h-3.5 w-3.5 shrink-0" style={{ color: accent }} />
          <span className="whitespace-nowrap">{lang === 'ar' ? 'الطقس' : 'Weather'}</span>
        </button>

        <button
          type="button"
          onClick={onOpenLibrary}
          data-help="library"
          className="vyron-fluid-node vyron-text-primary flex h-8 cursor-pointer items-center gap-1.5 rounded-full px-3 text-[11px] font-medium hover:bg-white/10"
        >
          <LayoutGrid className="h-3.5 w-3.5 shrink-0" style={{ color: accent }} />
          <span className="whitespace-nowrap">{lang === 'ar' ? 'المكتبة' : 'Library'}</span>
        </button>

        <MoreMenu
          lang={lang}
          accent={accent}
          dot={editMode || desktopView || clocksBusy}
          items={[
            { id: 'looks', label: ar ? 'المظاهر' : 'Looks', icon: Sparkles, run: onLooks },
            { id: 'all', label: ar ? 'إظهار الكل' : 'Show all', icon: LayoutList, on: openAll, run: onToggleOpenAll },
            { id: 'arrange', label: ar ? 'ترتيب' : 'Arrange', icon: RotateCcw, run: onArrange },
            { id: 'desktop', label: ar ? 'وضع سطح المكتب' : 'Desktop view', icon: Monitor, on: desktopView, run: onToggleDesktopView },
            { id: 'clocks', label: ar ? 'الساعات' : 'Clocks', icon: AlarmClock, on: clocksOpen, busy: clocksBusy, run: onToggleClocks },
            ...(onOpenWallpaperHub ? [{ id: 'web', label: ar ? 'صور وويب' : 'Images & Web', icon: ImagePlus, on: wallpaperHubOpen, run: onOpenWallpaperHub }] : []),
            { id: 'add', label: ar ? 'إضافة قسم' : 'Add', icon: Plus, run: onAddGroup },
            { id: 'lock', label: ar ? 'تثبيت الأماكن' : 'Lock layout', icon: layoutLocked ? Lock : Unlock, on: layoutLocked, run: onToggleLock },
            { id: 'edit', label: ar ? 'تعديل' : 'Edit', icon: editMode ? Check : Pencil, on: editMode, run: onToggleEditMode },
            { id: 'export', label: ar ? 'حفظ الترتيب في ملف' : 'Export preset', icon: FileDown, run: onExportPreset },
            { id: 'import', label: ar ? 'فتح ملف ترتيب' : 'Import preset', icon: FileUp, run: onImportPreset },
            ...(onUndoImport ? [{ id: 'undo-import', label: ar ? 'التراجع عن الاستيراد' : 'Undo import', icon: Undo2, run: onUndoImport }] : []),
            { id: 'help', label: ar ? 'ماذا يفعل هذا؟' : 'What does this do?', icon: CircleHelp, run: onHelp },
            { id: 'download', label: ar ? 'تنزيل' : 'Download', icon: Download, run: onDownloadProject },
            { id: 'settings', label: ar ? 'الإعدادات' : 'Settings', icon: SlidersHorizontal, on: studioOpen, run: onToggleStudio },
          ]}
        />
      </div>
    </header>
  );
}
