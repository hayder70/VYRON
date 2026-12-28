import { openTarget } from '../utils/desktop';
import { toArabic } from '../utils/i18n';
import { rank } from '../utils/search';
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  FolderOpen,
  LayoutGrid,
  Palette,
  Plus,
  Search,
  Sun,
  Terminal,
} from 'lucide-react';
import type { DesktopGroup } from '../types/vyron';

interface LauncherItem {
  id: string;
  label: string;
  category: string;
  hint: string;
  icon: typeof Search;
  action: () => void;
}

interface AppLauncherProps {
  /** Installed program: the real things the person added. */
  programs?: { name: string; target: string; category: string }[];
  /** Things VYRON itself can do: open the library, the clocks, the weather and so on. */
  commands: { id: string; label: string; run: () => void }[];
  lang: 'en' | 'ar';
  visible: boolean;
  accent: string;
  groups: DesktopGroup[];
  onClose: () => void;
  onAddGroup: () => void;
  onToggleGroupVisible: (groupId: string) => void;
  onApplyPreset: (presetId: string) => void;
  onArrangeGrid: () => void;
  onNotify: (msg: string) => void;
}

export function AppLauncher({
  programs,
  commands,
  lang,
  visible,
  accent,
  groups,
  onClose,
  onAddGroup,
  onToggleGroupVisible,
  onApplyPreset,
  onArrangeGrid,
  onNotify,
}: AppLauncherProps) {
  const [query, setQuery] = useState('');
  const [selectedIndex, setSelectedIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement | null>(null);

  const items = useMemo<LauncherItem[]>(
    () => [
      ...commands.map((c) => ({ id: c.id, label: c.label, category: 'VYRON', hint: 'Open', icon: LayoutGrid, action: c.run })),
      {
        id: 'new-group',
        label: 'Add New Desktop Group',
        category: 'Builder',
        hint: 'Create',
        icon: Plus,
        action: onAddGroup,
      },
      {
        id: 'arrange',
        label: 'Arrange Desktop Grid',
        category: 'Layout',
        hint: 'Snap',
        icon: LayoutGrid,
        action: onArrangeGrid,
      },
      ...groups.map((g) => ({
        id: `toggle-${g.id}`,
        label: `${g.visible ? 'Hide' : 'Show'} ${g.title}`,
        category: 'Groups',
        hint: g.kind,
        icon: LayoutGrid,
        action: () => onToggleGroupVisible(g.id),
      })),
      {
        id: 'eclipse',
        label: 'Apply Eclipse 2050 Theme',
        category: 'Themes',
        hint: 'Flagship',
        icon: Palette,
        action: () => onApplyPreset('eclipse'),
      },
      {
        id: 'apex',
        label: 'Apply Apex Platinum Theme',
        category: 'Themes',
        hint: 'Obsidian',
        icon: Palette,
        action: () => onApplyPreset('apex'),
      },
      {
        id: 'champagne',
        label: 'Apply Champagne Blades Theme',
        category: 'Themes',
        hint: 'Titanium',
        icon: Palette,
        action: () => onApplyPreset('champagne'),
      },
      {
        id: 'frost',
        label: 'Apply Porcelain Daylight Theme',
        category: 'Themes',
        hint: 'Light',
        icon: Sun,
        action: () => onApplyPreset('frost'),
      },
      // The web preview shows these two as examples; the installed program lists real items.
      ...(programs
        ? programs.map((p) => ({
            id: `run-${p.target}`,
            label: p.name,
            category: p.category,
            hint: 'Open',
            icon: FolderOpen,
            action: () => void openTarget(p.target, p.name, onNotify),
          }))
        : [
      {
        id: 'explorer',
        label: 'Windows File Explorer',
        category: 'System',
        hint: 'Native',
        icon: FolderOpen,
        action: () => onNotify('Native Windows File Explorer'),
      },
      {
        id: 'terminal',
        label: 'Windows Terminal',
        category: 'System',
        hint: 'Native',
        icon: Terminal,
        action: () => onNotify('Windows Terminal'),
      },
          ]),
    ],
    [groups, programs, commands, onAddGroup, onArrangeGrid, onToggleGroupVisible, onApplyPreset, onNotify],
  );

  // Your own things come first when nothing is typed. Arabic finds by the Arabic label too.
  const filtered = useMemo(() => {
    const q = query.trim();
    const mine = items.filter((i) => i.id.startsWith('run-'));
    const all = [...mine, ...items.filter((i) => !i.id.startsWith('run-'))];
    const texts = (i: LauncherItem) => (lang === 'ar' ? [i.label, toArabic(i.label), i.category, toArabic(i.category)] : [i.label, i.category]);
    return rank(all, q, texts).slice(0, 60);
  }, [items, query, lang]);

  useEffect(() => {
    if (visible) {
      setQuery('');
      setSelectedIndex(0);
      window.setTimeout(() => inputRef.current?.focus(), 20);
    }
  }, [visible]);

  useEffect(() => {
    setSelectedIndex(0);
  }, [query]);

  if (!visible) return null;

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setSelectedIndex((prev) =>
        filtered.length > 0 ? (prev + 1) % filtered.length : 0,
      );
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setSelectedIndex((prev) =>
        filtered.length > 0
          ? (prev - 1 + filtered.length) % filtered.length
          : 0,
      );
    } else if (e.key === 'Enter' && filtered[selectedIndex]) {
      e.preventDefault();
      filtered[selectedIndex].action();
      onClose();
    } else if (e.key === 'Escape') {
      onClose();
    }
  };

  return (
    <div
      className="fixed inset-0 z-55 flex items-start justify-center bg-black/20 pt-[14vh] backdrop-blur-[2px]"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div dir={lang === 'ar' ? 'rtl' : 'ltr'} className="vyron-glass vyron-glass-active relative w-[min(520px,calc(100vw-32px))] overflow-hidden">
        <div className="vyron-hairline flex items-center gap-3 border-b px-4 py-3.5">
          <Search className="h-4 w-4 shrink-0" style={{ color: accent }} />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder="Search your apps, files, folders and commands..."
            className="vyron-text-primary placeholder:vyron-text-subtle min-w-0 flex-1 bg-transparent text-[14px] outline-none"
          />
          <button
            type="button"
            onClick={onClose}
            className="vyron-text-subtle vyron-hairline cursor-pointer rounded border px-1.5 py-0.5 font-mono text-[10px] hover:bg-white/10"
          >
            Esc
          </button>
        </div>

        <div className="vyron-scroll flex max-h-[310px] flex-col gap-0.5 overflow-y-auto p-2">
          {filtered.length === 0 ? (
            <div className="vyron-text-subtle py-8 text-center text-[13px]">
              No matching commands found.
            </div>
          ) : (
            filtered.map((item, idx) => {
              const Icon = item.icon;
              const active = idx === selectedIndex;
              return (
                <button
                  key={item.id}
                  type="button"
                  onMouseEnter={() => setSelectedIndex(idx)}
                  onClick={() => {
                    item.action();
                    onClose();
                  }}
                  className={`flex cursor-pointer items-center justify-between gap-3 px-3 py-2.5 text-start transition-colors ${
                    active ? 'vyron-accent-soft' : 'hover:bg-white/5'
                  }`}
                  style={{
                    borderRadius: 'max(6px, calc(var(--vyron-radius) - 6px))',
                  }}
                >
                  <div className="flex min-w-0 items-center gap-3">
                    <Icon
                      className="h-4 w-4 shrink-0"
                      style={{ color: active ? accent : 'var(--vyron-muted)' }}
                    />
                    <div className="flex min-w-0 items-baseline gap-2">
                      <span className="vyron-text-primary truncate text-[13px] font-medium">
                        {item.label}
                      </span>
                      <span className="vyron-text-subtle hidden text-[11px] sm:inline">
                        {item.category}
                      </span>
                    </div>
                  </div>
                  <span className="vyron-text-subtle shrink-0 font-mono text-[10.5px]">
                    {item.hint}
                  </span>
                </button>
              );
            })
          )}
        </div>

        <div className="vyron-hairline vyron-text-subtle flex items-center justify-between border-t px-4 py-2 text-[11px]">
          <span>Arrows to navigate · Enter to run</span>
          <span className="font-mono">Alt + Space</span>
        </div>
      </div>
    </div>
  );
}
