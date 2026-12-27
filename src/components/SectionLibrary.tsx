import { desktop, openTarget, type DesktopEntry } from '../utils/desktop';
import { useEffect, useRef, useState } from 'react';
import { AppWindow, Check, ChevronLeft, ChevronRight, Film, File as FileIcon, FolderPlus, Image as ImageIcon, Music2, Palette, Sparkles, Trash2, Upload, Wand2, X } from 'lucide-react';
import {
  allSections,
  classify,
  makeThumbnail,
  newId,
  type Library,
  type LibraryItem,
} from '../utils/library';
import { panelStyle, usePanelLook, type PanelLook } from '../utils/panelLook';
import { PanelLookControl } from './PanelLookControl';
import type { StudioLang } from '../types/vyron';

export const DRAG_TYPE = 'application/x-vyron-items';
/** A dock circle or section name being dragged to another place. */
export const DOCK_DRAG_TYPE = 'application/x-vyron-dock';

interface Props {
  library: Library;
  sectionId: string;
  lang: StudioLang;
  accent: string;
  onOpenSection: (id: string) => void;
  onChange: (next: Library) => void;
  onMove: (ids: string[], sectionId: string) => void;
  onClose: () => void;
  onSwapSections: (a: string, b: string) => void;
  onPickColor: (sectionId: string) => void;
  onToast: (message: string, onUndo?: () => void) => void;
}

/** Files added in this session, so they can be previewed. Never written anywhere. */
const sessionUrls = new Map<string, { url: string; kind: string }>();

const ICONS: Record<string, typeof FileIcon> = {
  images: ImageIcon,
  audio: Music2,
  videos: Film,
  windows: AppWindow,
  ai: Sparkles,
};

export function SectionLibrary({ library, sectionId, lang, accent: themeAccent, onOpenSection, onChange, onMove, onSwapSections, onPickColor, onClose, onToast }: Props) {
  const ar = lang === 'ar';
  const t = (en: string, arabic: string) => (ar ? arabic : en);
  const sections = allSections(library);
  const section = sections.find((s) => s.id === sectionId) ?? sections[0];
  const items = library.items.filter((i) => i.section === section.id);
  const isCustom = library.custom.some((c) => c.id === section.id);
  const saved = usePanelLook();
  const [hovered, setHovered] = useState<PanelLook | null>(null);
  const [styling, setStyling] = useState(false);
  const look = { ...saved, ...hovered };
  const accent = look.accent ?? themeAccent;
  const SectionIcon = ICONS[section.id] ?? FileIcon;

  const [selected, setSelected] = useState<string[]>([]);
  const [preview, setPreview] = useState<LibraryItem | null>(null);
  const [over, setOver] = useState<string | null>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  // Thumbnails arrive asynchronously, so additions must build on the newest state.
  const latest = useRef(library);
  latest.current = library;

  useEffect(() => setSelected([]), [section.id]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      if (preview) setPreview(null);
      else onClose();
    };
    // A file dropped beside the panel must not navigate away from the app.
    const block = (e: DragEvent) => e.preventDefault();
    window.addEventListener('keydown', onKey);
    window.addEventListener('dragover', block);
    window.addEventListener('drop', block);
    return () => {
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('dragover', block);
      window.removeEventListener('drop', block);
    };
  }, [preview, onClose]);

  const addFiles = async (files: File[]) => {
    const added: LibraryItem[] = [];
    for (const file of files.slice(0, 200)) {
      const id = newId();
      const target = classify(file.name, 'file');
      const item: LibraryItem = { id, name: file.name.slice(0, 200), origin: 'file', section: target, bytes: file.size };
      if (target === 'images' || target === 'audio' || target === 'videos') {
        const url = URL.createObjectURL(file);
        sessionUrls.set(id, { url, kind: target });
        if (target === 'images') item.thumb = await makeThumbnail(url);
      }
      added.push(item);
    }
    if (!added.length) return;
    const lib = latest.current;
    onChange({ ...lib, items: [...lib.items, ...added].slice(0, 1000) });
    onToast(t(`Added ${added.length} and sorted by type`, `تمت إضافة ${added.length} وفرزها حسب النوع`));
  };

  const dragIds = (id: string) => (selected.includes(id) ? selected : [id]);

  const move = (ids: string[], target: string) => {
    onMove(ids, target);
    setSelected([]);
  };

  const removeSelected = () => {
    const before = library;
    onChange({ ...library, items: library.items.filter((i) => !selected.includes(i.id)) });
    onToast(t('Removed from VYRON (your files are untouched)', 'أُزيلت من VYRON (ملفاتك لم تُمس)'), () => onChange(before));
    setSelected([]);
  };

  const autoArrange = () => {
    const before = library;
    const builtin = (i: LibraryItem) => !library.custom.some((c) => c.id === i.section);
    onChange({
      ...library,
      items: library.items.map((i) => (builtin(i) ? { ...i, section: classify(i.name, i.origin) } : i)),
    });
    onToast(t('Sorted by type', 'تم الفرز حسب النوع'), () => onChange(before));
  };

  const addSection = () => {
    const id = `sec-${newId()}`;
    const title = `${t('Section', 'قسم')} ${library.custom.length + 1}`;
    onChange({ ...library, custom: [...library.custom, { id, title }].slice(0, 12) });
    onOpenSection(id);
  };

  const renameSection = (title: string) =>
    onChange({
      ...library,
      custom: library.custom.map((c) => (c.id === section.id ? { ...c, title: title.slice(0, 24) } : c)),
    });

  const deleteSection = () => {
    const before = library;
    onChange({
      ...library,
      custom: library.custom.filter((c) => c.id !== section.id),
      items: library.items.map((i) => (i.section === section.id ? { ...i, section: 'files' } : i)),
    });
    onOpenSection('files');
    onToast(t('Section deleted; its items are in Files', 'حُذف القسم ونُقلت عناصره إلى الملفات'), () => onChange(before));
  };

  /** Installed program: items come from the system dialog or a drop, and can be opened. */
  const addEntries = (entries: DesktopEntry[]) => {
    const lib = latest.current;
    const known = new Set(lib.items.map((i) => i.target));
    const added: LibraryItem[] = entries
      .filter((e) => !known.has(e.id))
      .map((e) => {
        // A program is listed by its own name, not by the name of its shortcut file.
        const program = !e.isFolder && ['exe', 'lnk', 'url', 'desktop', 'appimage'].includes(e.ext);
        const name = program ? e.name : e.fileName;
        const origin = program ? ('app' as const) : ('file' as const);
        return { id: newId(), name, origin, section: e.isFolder ? 'files' : classify(name, origin), bytes: e.bytes, thumb: e.image, target: e.id };
      });
    if (!added.length) return;
    onChange({ ...lib, items: [...lib.items, ...added].slice(0, 1000) });
    onToast(t(`Added ${added.length} and sorted by type`, `تمت إضافة ${added.length} وفرزها حسب النوع`));
  };

  const open = (item: LibraryItem) => {
    if (desktop && item.target) {
      void openTarget(item.target, item.name, (message) => onToast(message));
      return;
    }
    if (sessionUrls.has(item.id)) setPreview(item);
    else
      onToast(
        item.origin === 'file'
          ? t('Add the file again to preview it', 'أضف الملف مرة أخرى لمعاينته')
          : t('Launching programs needs the desktop version', 'تشغيل البرامج يحتاج نسخة سطح المكتب'),
      );
  };

  const toolButton =
    'vyron-inner-surface vyron-inner-hover vyron-text-primary flex h-8 cursor-pointer items-center gap-1.5 rounded-full px-3 text-[11.5px]';

  return (
    <section
      role="dialog"
      aria-label={t('Library', 'المكتبة')}
      dir={ar ? 'rtl' : 'ltr'}
      onDragOver={(e) => e.preventDefault()}
      onDrop={(e) => {
        e.preventDefault();
        if (!e.dataTransfer.files.length) return;
        if (desktop) void desktop.add([...e.dataTransfer.files]).then(addEntries);
        else void addFiles([...e.dataTransfer.files]);
      }}
      style={panelStyle(look)}
      className="vyron-glass fixed top-1/2 left-1/2 z-38 flex max-h-[84vh] w-[min(720px,94vw)] -translate-x-1/2 -translate-y-1/2 flex-col gap-3 rounded-[28px] p-5"
    >
      <header className="flex items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-3">
          <span className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl" style={{ background: `${accent}26`, color: accent, boxShadow: `inset 0 0 0 1px ${accent}55` }}>
            <SectionIcon className="h-5 w-5" />
          </span>
          <div className="min-w-0">
            <h2 className="vyron-text-primary truncate text-[16px] font-semibold">{ar ? section.titleAr : section.title}</h2>
            <p className="vyron-text-muted text-[11px]">
              {t('Library', 'المكتبة')} · {items.length} {t('items', 'عنصر')}
            </p>
          </div>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          <button type="button" aria-expanded={styling} onClick={() => setStyling(!styling)} className={`${toolButton} ${styling ? 'vyron-accent-ring vyron-accent-soft' : ''}`}>
            <Palette className="h-3.5 w-3.5" style={{ color: accent }} />
            {t('Look', 'المظهر')}
          </button>
          <button type="button" onClick={onClose} aria-label={t('Close', 'إغلاق')} className={`${toolButton} !w-8 justify-center !px-0`}>
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      </header>

      {styling && <PanelLookControl look={saved} onPreview={setHovered} lang={lang} />}

      <nav className="flex flex-wrap gap-1.5">
        {sections.map((s) => (
          <button
            key={s.id}
            type="button"
            onClick={() => onOpenSection(s.id)}
            draggable
            onDragStart={(e) => e.dataTransfer.setData(DOCK_DRAG_TYPE, s.id)}
            onDragOver={(e) => {
              if (![DRAG_TYPE, DOCK_DRAG_TYPE].some((k) => e.dataTransfer.types.includes(k))) return;
              e.preventDefault();
              setOver(s.id);
            }}
            onDragLeave={() => setOver(null)}
            onDrop={(e) => {
              const from = e.dataTransfer.getData(DOCK_DRAG_TYPE);
              const data = e.dataTransfer.getData(DRAG_TYPE);
              if (!data && !from) return;
              e.preventDefault();
              e.stopPropagation();
              setOver(null);
              if (from) onSwapSections(from, s.id);
              else move(data.split(','), s.id);
            }}
            className={`${toolButton} ${s.id === section.id || over === s.id ? 'vyron-accent-ring vyron-accent-soft' : ''}`}
          >
            {(() => {
              const TabIcon = ICONS[s.id] ?? FileIcon;
              return <TabIcon className="h-3.5 w-3.5" style={{ color: accent }} />;
            })()}
            {ar ? s.titleAr : s.title}
            <span className="vyron-text-muted">{library.items.filter((i) => i.section === s.id).length}</span>
          </button>
        ))}
      </nav>

      <div className="flex flex-wrap items-center gap-1.5">
        <button
          type="button"
          onClick={() => (desktop ? void desktop.pick(section.id === 'windows' || section.id === 'ai' ? 'program' : 'file').then(addEntries) : fileInput.current?.click())}
          className={toolButton}
        >
          <Upload className="h-3.5 w-3.5" style={{ color: accent }} />
          {desktop && (section.id === 'windows' || section.id === 'ai') ? t('Add programs', 'إضافة برامج') : t('Add files', 'إضافة ملفات')}
        </button>
        {desktop && (
          <button type="button" onClick={() => void desktop?.pick('folder').then(addEntries)} className={toolButton}>
            <Upload className="h-3.5 w-3.5" style={{ color: accent }} />
            {t('Add folder', 'إضافة مجلد')}
          </button>
        )}
        <input
          ref={fileInput}
          type="file"
          multiple
          hidden
          onChange={(e) => {
            void addFiles([...(e.target.files ?? [])]);
            e.target.value = '';
          }}
        />
        <button type="button" onClick={autoArrange} className={toolButton}>
          <Wand2 className="h-3.5 w-3.5" style={{ color: accent }} />
          {t('Auto-sort', 'فرز تلقائي')}
        </button>
        <button type="button" onClick={addSection} className={toolButton}>
          <FolderPlus className="h-3.5 w-3.5" style={{ color: accent }} />
          {t('New section', 'قسم جديد')}
        </button>
        {items.length > 0 && (
          <button
            type="button"
            onClick={() => setSelected(selected.length === items.length ? [] : items.map((i) => i.id))}
            className={toolButton}
          >
            <Check className="h-3.5 w-3.5" style={{ color: accent }} />
            {t('Select all', 'تحديد الكل')}
          </button>
        )}
        {isCustom && (
          <>
            <input
              value={section.title}
              onChange={(e) => renameSection(e.target.value)}
              aria-label={t('Section name', 'اسم القسم')}
              className="vyron-inner-surface vyron-text-primary h-8 w-32 rounded-full px-3 text-[11.5px] outline-none"
            />
            <button type="button" onClick={deleteSection} className={toolButton}>
              <Trash2 className="h-3.5 w-3.5" />
              {t('Delete section', 'حذف القسم')}
            </button>
          </>
        )}
      </div>

      <div className="grid min-h-[90px] flex-1 grid-cols-[repeat(auto-fill,minmax(108px,1fr))] content-start gap-2.5 overflow-y-auto p-0.5">
        {items.map((item) => {
          const Icon = ICONS[item.section] ?? FileIcon;
          const picked = selected.includes(item.id);
          return (
            <div
              key={item.id}
              draggable
              onDragStart={(e) => e.dataTransfer.setData(DRAG_TYPE, dragIds(item.id).join(','))}
              onDrop={(e) => {
                const ids = e.dataTransfer.getData(DRAG_TYPE).split(',');
                if (!ids[0] || ids.includes(item.id)) return;
                e.preventDefault();
                e.stopPropagation();
                // Take the other's place: before it when coming from later, after it when coming from earlier.
                const all = library.items;
                const moving = all.filter((i) => ids.includes(i.id));
                const rest = all.filter((i) => !ids.includes(i.id));
                const forward = all.findIndex((i) => i.id === ids[0]) < all.findIndex((i) => i.id === item.id);
                const at = rest.findIndex((i) => i.id === item.id) + (forward ? 1 : 0);
                onChange({ ...library, items: [...rest.slice(0, at), ...moving, ...rest.slice(at)] });
              }}
              className={`vyron-inner-surface vyron-inner-hover relative rounded-2xl transition-transform hover:-translate-y-0.5 ${picked ? 'vyron-accent-ring vyron-accent-soft' : ''}`}
            >
              <button
                type="button"
                title={item.name}
                onClick={() => open(item)}
                className="vyron-text-primary flex w-full cursor-pointer flex-col items-center gap-1.5 px-2 py-3"
              >
                {item.thumb ? (
                  <img src={item.thumb} alt="" draggable={false} className="h-10 w-10 rounded-lg object-cover" />
                ) : (
                  <Icon className="h-10 w-10 p-2" style={{ color: accent }} />
                )}
                <span className="line-clamp-2 text-center text-[11px] leading-tight break-all">{item.name}</span>
              </button>
              <button
                type="button"
                role="checkbox"
                aria-checked={picked}
                aria-label={`${t('Select', 'تحديد')} ${item.name}`}
                onClick={() => setSelected(picked ? selected.filter((id) => id !== item.id) : [...selected, item.id])}
                className="vyron-inner-surface absolute top-1 right-1 grid h-5 w-5 cursor-pointer place-items-center rounded-full"
              >
                {picked && <Check className="h-3 w-3" style={{ color: accent }} />}
              </button>
            </div>
          );
        })}
        {items.length === 0 && (
          <p className="vyron-text-muted col-span-full py-8 text-center text-[12px]">
            {t('Empty. Drop files here or drag items onto this section.', 'القسم فارغ. أفلت ملفات هنا أو اسحب عناصر إليه.')}
          </p>
        )}
      </div>

      <footer className="flex flex-wrap items-center gap-2">
        {selected.length > 0 ? (
          <>
            <span className="vyron-text-primary text-[11.5px]">
              {selected.length} {t('selected', 'محدد')}
            </span>
            <select
              value=""
              onChange={(e) => e.target.value && move(selected, e.target.value)}
              aria-label={t('Move to', 'نقل إلى')}
              className="vyron-inner-surface vyron-text-primary h-8 cursor-pointer rounded-full px-3 text-[11.5px]"
            >
              <option value="" className="bg-slate-900 text-white">
                {t('Move to…', 'نقل إلى…')}
              </option>
              {sections
                .filter((s) => s.id !== section.id)
                .map((s) => (
                  <option key={s.id} value={s.id} className="bg-slate-900 text-white">
                    {ar ? s.titleAr : s.title}
                  </option>
                ))}
            </select>
            <button type="button" onClick={removeSelected} className={toolButton}>
              <Trash2 className="h-3.5 w-3.5" />
              {t('Remove', 'إزالة')}
            </button>
          </>
        ) : (
          <span className="vyron-text-muted text-[11px]">
            {t('Drag an item to reorder it or onto a circle to move it. Drag circles or section names to swap them.', 'اسحب العنصر لترتيبه أو إلى دائرة لنقله. اسحب الدوائر أو أسماء الأقسام لتبديل أماكنها.')}
          </span>
        )}
      </footer>

      <div className="vyron-hairline flex flex-wrap items-center gap-1.5 border-t pt-3">
        <span className="vyron-text-muted text-[11px]">{t('Place of this section', 'مكان هذا القسم')}</span>
        {([-1, 1] as const).map((step) => {
          const other = sections[sections.indexOf(section) + step];
          const Arrow = (step < 0) !== ar ? ChevronLeft : ChevronRight;
          return (
            <button
              key={step}
              type="button"
              disabled={!other}
              onClick={() => other && onSwapSections(section.id, other.id)}
              aria-label={step < 0 ? t('Move earlier', 'تقديم') : t('Move later', 'تأخير')}
              className={`${toolButton} !px-2 disabled:cursor-default disabled:opacity-35`}
            >
              <Arrow className="h-3.5 w-3.5" />
            </button>
          );
        })}
        <button type="button" onClick={() => onPickColor(section.id)} className={toolButton}>
          <span className="h-3.5 w-3.5 rounded-full" style={{ background: library.iconColors[section.id] ?? accent }} />
          {t('Icon colour', 'لون الأيقونة')}
        </button>
        <button type="button" onClick={() => onChange({ ...library, order: [] })} className={toolButton}>
          {t('Original order', 'الترتيب الأصلي')}
        </button>
        <label className="vyron-text-primary flex cursor-pointer items-center gap-1.5 text-[11.5px]">
          <input type="checkbox" checked={library.showLabels} onChange={() => onChange({ ...library, showLabels: !library.showLabels })} />
          {t('Names under icons', 'الأسماء تحت الأيقونات')}
        </label>
        <span className="ms-auto flex items-center gap-1.5">
        <span className="vyron-text-muted text-[11px]">{t('Dock circles show', 'دوائر الشريط تعرض')}</span>
        {(['sections', 'apps'] as const).map((mode) => (
          <button
            key={mode}
            type="button"
            aria-pressed={library.dockMode === mode}
            onClick={() => onChange({ ...library, dockMode: mode })}
            className={`${toolButton} ${library.dockMode === mode ? 'vyron-accent-ring vyron-accent-soft' : ''}`}
          >
            {mode === 'sections' ? t('Sections', 'الأقسام') : t('Pinned apps', 'البرامج المثبتة')}
          </button>
        ))}
        </span>
      </div>

      {preview && sessionUrls.has(preview.id) && (
        <div className="vyron-glass absolute inset-0 flex flex-col items-center justify-center gap-3 rounded-3xl p-4">
          <button type="button" onClick={() => setPreview(null)} aria-label={t('Close preview', 'إغلاق المعاينة')} className={`${toolButton} self-end`}>
            <X className="h-3.5 w-3.5" />
          </button>
          {sessionUrls.get(preview.id)!.kind === 'images' && (
            <img src={sessionUrls.get(preview.id)!.url} alt={preview.name} className="min-h-0 max-h-full max-w-full object-contain" />
          )}
          {sessionUrls.get(preview.id)!.kind === 'audio' && <audio src={sessionUrls.get(preview.id)!.url} controls autoPlay />}
          {sessionUrls.get(preview.id)!.kind === 'videos' && (
            <video src={sessionUrls.get(preview.id)!.url} controls autoPlay className="min-h-0 max-h-full max-w-full" />
          )}
          <span className="vyron-text-primary text-[12px] break-all">{preview.name}</span>
        </div>
      )}
    </section>
  );
}
