import { useState } from 'react';
import {
  Check,
  FileText,
  Folder,
  LayoutGrid,
  Plus,
  Sparkles,
  Watch,
  X,
} from 'lucide-react';
import {
  APP_CATALOG,
  TOOL_CATALOG,
  getReadableOnAccent,
  type DesktopGroup,
  type DockAppItem,
  type GroupKind,
  type IconShape,
  type IconStyle,
  type StudioLang,
} from '../types/vyron';
import {
  AiToolIcon,
  SquircleAppIcon,
  type AiToolId,
  type AppIconId,
} from './AppIcons';

export type PickerModalState =
  | { type: 'closed' }
  | { type: 'new-group' }
  | { type: 'add-item'; groupId: string }
  | { type: 'edit-dock' };

interface ItemPickerModalProps {
  modal: PickerModalState;
  lang: StudioLang;
  accent: string;
  violet: string;
  iconStyle: IconStyle;
  iconShape: IconShape;
  iconBgColor: string;
  iconGlyphColor: string;
  iconOpacity: number;
  isLight: boolean;
  groups: DesktopGroup[];
  dockApps: DockAppItem[];
  onClose: () => void;
  onCreateGroup: (kind: GroupKind, title: string, includeDefaults: boolean) => void;
  onToggleGroupApp: (groupId: string, icon: AppIconId, label: string) => void;
  onAddCustomApp: (groupId: string, icon: AppIconId, label: string) => void;
  onAddFile: (groupId: string, name: string, folder: string, ext: string, size: string) => void;
  onAddFolder: (groupId: string, name: string, count: number, tint: 'accent' | 'violet' | 'silver') => void;
  onToggleGroupTool: (groupId: string, icon: AiToolId, name: string, desc: string) => void;
  onAddCustomTool: (groupId: string, icon: AiToolId, name: string, desc: string) => void;
  onToggleCompanionWidget: (groupId: string, widget: 'timer' | 'footprint' | 'notes') => void;
  onToggleDockApp: (icon: AppIconId, label: string) => void;
}

const GROUP_KINDS: {
  kind: GroupKind;
  titleEn: string;
  titleAr: string;
  descEn: string;
  descAr: string;
  Icon: typeof LayoutGrid;
}[] = [
  {
    kind: 'apps',
    titleEn: 'Applications',
    titleAr: 'تطبيقات',
    descEn: 'Pinned app icons grid',
    descAr: 'شبكة أيقونات البرامج',
    Icon: LayoutGrid,
  },
  {
    kind: 'files',
    titleEn: 'Files List',
    titleAr: 'قائمة ملفات',
    descEn: 'Docs, sheets, and designs',
    descAr: 'مستندات وتصاميم وملفات',
    Icon: FileText,
  },
  {
    kind: 'folders',
    titleEn: 'Smart Folders',
    titleAr: 'مجلدات ذكية',
    descEn: 'Organized project zones',
    descAr: 'مجلدات ومشاريع منظمة',
    Icon: Folder,
  },
  {
    kind: 'tools',
    titleEn: 'AI & Utility Tools',
    titleAr: 'أدوات AI ومساعدة',
    descEn: 'Quick action tool cards',
    descAr: 'أدوات إنتاجية وذكاء اصطناعي',
    Icon: Sparkles,
  },
  {
    kind: 'companion',
    titleEn: 'Focus & System',
    titleAr: 'التركيز والنظام',
    descEn: 'Timer, footprint & notes',
    descAr: 'مؤقت تركيز ومؤشرات وملاحظات',
    Icon: Watch,
  },
];

export function ItemPickerModal({
  modal,
  lang,
  accent,
  violet,
  iconStyle,
  iconShape,
  iconBgColor,
  iconGlyphColor,
  iconOpacity,
  isLight,
  groups,
  dockApps,
  onClose,
  onCreateGroup,
  onToggleGroupApp,
  onAddCustomApp,
  onAddFile,
  onAddFolder,
  onToggleGroupTool,
  onAddCustomTool,
  onToggleCompanionWidget,
  onToggleDockApp,
}: ItemPickerModalProps) {
  const isAr = lang === 'ar';
  const onAccent = getReadableOnAccent(accent);

  const [selectedKind, setSelectedKind] = useState<GroupKind>('apps');
  const [groupTitle, setGroupTitle] = useState('');
  const [includeDefaults, setIncludeDefaults] = useState(true);

  const [customAppName, setCustomAppName] = useState('');
  const [customAppIcon, setCustomAppIcon] = useState<AppIconId>('vscode');

  const [fileName, setFileName] = useState('');
  const [fileFolder, setFileFolder] = useState('Active Projects');
  const [fileExt, setFileExt] = useState('pdf');

  const [folderName, setFolderName] = useState('');
  const [folderCount, setFolderCount] = useState(12);
  const [folderTint, setFolderTint] = useState<'accent' | 'violet' | 'silver'>('accent');

  const [customToolName, setCustomToolName] = useState('');
  const [customToolDesc, setCustomToolDesc] = useState('');

  if (modal.type === 'closed') return null;

  const targetGroup =
    modal.type === 'add-item'
      ? groups.find((g) => g.id === modal.groupId)
      : undefined;

  return (
    <div
      className="fixed inset-0 z-60 flex items-center justify-center bg-black/38 p-4 backdrop-blur-[4px]"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        dir={isAr ? 'rtl' : 'ltr'}
        className="vyron-glass vyron-glass-active relative flex max-h-[82vh] w-[min(490px,100%)] flex-col overflow-hidden"
      >
        {/* Header */}
        <div className="vyron-hairline flex items-center justify-between gap-3 border-b px-5 py-3.5">
          <h3 className="vyron-text-primary text-[14px] font-semibold">
            {modal.type === 'new-group'
              ? isAr
                ? 'إضافة مجموعة جديدة'
                : 'Add New Group'
              : modal.type === 'edit-dock'
                ? isAr
                  ? 'تخصيص أيقونات الشريط السفلي'
                  : 'Choose Dock Applications'
                : isAr
                  ? `تعديل عناصر: ${targetGroup?.title ?? ''}`
                  : `Manage: ${targetGroup?.title ?? ''}`}
          </h3>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="vyron-inner-surface vyron-text-muted hover:vyron-text-primary grid h-7 w-7 cursor-pointer place-items-center hover:bg-white/10"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>

        {/* Body */}
        <div className="vyron-scroll flex flex-col gap-4 overflow-y-auto p-5">
          {/* MODE 1: CREATE NEW GROUP */}
          {modal.type === 'new-group' && (
            <>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                {GROUP_KINDS.map((item) => {
                  const Icon = item.Icon;
                  const active = selectedKind === item.kind;
                  return (
                    <button
                      key={item.kind}
                      type="button"
                      onClick={() => setSelectedKind(item.kind)}
                      className={`vyron-inner-surface vyron-inner-hover flex cursor-pointer items-center gap-3 p-3 text-left ${
                        active ? 'vyron-accent-soft vyron-accent-ring' : ''
                      }`}
                    >
                      <Icon
                        className="h-4 w-4 shrink-0"
                        style={{ color: active ? accent : 'var(--vyron-muted)' }}
                      />
                      <div className="min-w-0">
                        <div className="vyron-text-primary text-[12.5px] font-semibold">
                          {isAr ? item.titleAr : item.titleEn}
                        </div>
                        <div className="vyron-text-subtle truncate text-[11px]">
                          {isAr ? item.descAr : item.descEn}
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>

              <div className="flex flex-col gap-1.5">
                <label className="vyron-text-muted text-[12px] font-medium">
                  {isAr ? 'اسم المجموعة' : 'Group Name'}
                </label>
                <input
                  type="text"
                  value={groupTitle}
                  onChange={(e) => setGroupTitle(e.target.value)}
                  placeholder={
                    isAr
                      ? 'مثال: برامج التصميم، عملاء جدد...'
                      : 'e.g., Design Suite, Daily Work...'
                  }
                  className="vyron-inner-surface vyron-text-primary placeholder:vyron-text-subtle h-9 px-3 text-[13px] outline-none focus:ring-1"
                  style={{ ['--tw-ring-color' as string]: accent }}
                />
              </div>

              <label className="flex cursor-pointer items-center gap-2.5 text-[12px]">
                <input
                  type="checkbox"
                  checked={includeDefaults}
                  onChange={(e) => setIncludeDefaults(e.target.checked)}
                  className="h-4 w-4 accent-sky-400"
                />
                <span className="vyron-text-muted">
                  {isAr
                    ? 'تضمين عناصر مقترحة كبداية (يمكنك حذفها أو تعديلها لاحقاً)'
                    : 'Start with suggested items (freely add or delete later)'}
                </span>
              </label>

              <button
                type="button"
                onClick={() => {
                  const fallback = GROUP_KINDS.find((k) => k.kind === selectedKind);
                  const finalTitle =
                    groupTitle.trim() ||
                    (isAr ? fallback?.titleAr : fallback?.titleEn) ||
                    'New Group';
                  onCreateGroup(selectedKind, finalTitle, includeDefaults);
                  setGroupTitle('');
                  onClose();
                }}
                className="flex h-10 cursor-pointer items-center justify-center gap-2 text-[13px] font-semibold transition-transform active:scale-[0.98]"
                style={{
                  background: `linear-gradient(135deg, ${accent}, ${violet})`,
                  color: onAccent,
                  borderRadius: 'max(8px, calc(var(--vyron-radius) - 5px))',
                }}
              >
                <Plus className="h-4 w-4" />
                <span>{isAr ? 'إنشاء المجموعة' : 'Create Group'}</span>
              </button>
            </>
          )}

          {/* MODE 2: EDIT DOCK APPS */}
          {modal.type === 'edit-dock' && (
            <div className="flex flex-col gap-3">
              <p className="vyron-text-muted text-[12px]">
                {isAr
                  ? 'اضغط على أي برنامج لإضافته أو حذفه من الشريط السفلي فوراً.'
                  : 'Click any app to pin or remove it from your bottom dock.'}
              </p>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                {APP_CATALOG.map((app) => {
                  const pinned = dockApps.some((d) => d.icon === app.icon);
                  return (
                    <button
                      key={app.icon}
                      type="button"
                      onClick={() => onToggleDockApp(app.icon, app.label)}
                      className={`vyron-inner-surface vyron-inner-hover flex cursor-pointer items-center gap-2.5 px-2.5 py-2 text-left ${
                        pinned ? 'vyron-accent-ring vyron-accent-soft' : ''
                      }`}
                    >
                      <SquircleAppIcon
                        id={app.icon}
                        size={30}
                        style={iconStyle}
                        shape={iconShape}
                        bgColor={iconBgColor}
                        glyphColor={iconGlyphColor}
                        opacity={iconOpacity}
                        isLight={isLight}
                      />
                      <div className="min-w-0 flex-1">
                        <div className="vyron-text-primary truncate text-[11.5px] font-medium">
                          {app.label}
                        </div>
                        <div className="vyron-text-subtle text-[10px]">
                          {pinned ? (isAr ? 'مثبّت' : 'Pinned') : isAr ? 'إضافة' : 'Add'}
                        </div>
                      </div>
                      {pinned && (
                        <Check className="h-3.5 w-3.5 shrink-0" style={{ color: accent }} />
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* MODE 3: ADD/TOGGLE ITEMS INSIDE AN EXISTING GROUP */}
          {modal.type === 'add-item' && targetGroup?.kind === 'apps' && (
            <>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                {APP_CATALOG.map((app) => {
                  const exists = (targetGroup.apps ?? []).some(
                    (a) => a.label.toLowerCase() === app.label.toLowerCase(),
                  );
                  return (
                    <button
                      key={app.icon}
                      type="button"
                      onClick={() =>
                        onToggleGroupApp(targetGroup.id, app.icon, app.label)
                      }
                      className={`vyron-inner-surface vyron-inner-hover flex cursor-pointer items-center gap-2 px-2.5 py-2 text-left ${
                        exists ? 'vyron-accent-ring vyron-accent-soft' : ''
                      }`}
                    >
                      <SquircleAppIcon
                        id={app.icon}
                        size={28}
                        style={iconStyle}
                        shape={iconShape}
                        bgColor={iconBgColor}
                        glyphColor={iconGlyphColor}
                        opacity={iconOpacity}
                        isLight={isLight}
                      />
                      <span className="vyron-text-primary min-w-0 flex-1 truncate text-[11.5px] font-medium">
                        {app.label}
                      </span>
                      {exists && (
                        <Check className="h-3.5 w-3.5 shrink-0" style={{ color: accent }} />
                      )}
                    </button>
                  );
                })}
              </div>

              <div className="vyron-hairline flex flex-col gap-2 border-t pt-3.5">
                <span className="vyron-text-muted text-[12px] font-medium">
                  {isAr ? 'أو أضف برنامجاً مخصصاً:' : 'Or add a custom app:'}
                </span>
                <div className="flex items-center gap-2">
                  <select
                    value={customAppIcon}
                    onChange={(e) => setCustomAppIcon(e.target.value as AppIconId)}
                    className="vyron-inner-surface vyron-text-primary h-9 px-2 text-[12px] outline-none"
                  >
                    {APP_CATALOG.map((a) => (
                      <option key={a.icon} value={a.icon} className="bg-slate-900 text-white">
                        {a.label}
                      </option>
                    ))}
                  </select>
                  <input
                    type="text"
                    value={customAppName}
                    onChange={(e) => setCustomAppName(e.target.value)}
                    placeholder={isAr ? 'اسم البرنامج' : 'App name'}
                    className="vyron-inner-surface vyron-text-primary placeholder:vyron-text-subtle h-9 min-w-0 flex-1 px-3 text-[12px] outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      if (!customAppName.trim()) return;
                      onAddCustomApp(targetGroup.id, customAppIcon, customAppName.trim());
                      setCustomAppName('');
                    }}
                    className="h-9 shrink-0 cursor-pointer px-3 text-[12px] font-semibold"
                    style={{
                      backgroundColor: accent,
                      color: onAccent,
                      borderRadius: 'max(6px, calc(var(--vyron-radius) - 6px))',
                    }}
                  >
                    {isAr ? 'إضافة' : 'Add'}
                  </button>
                </div>
              </div>
            </>
          )}

          {modal.type === 'add-item' && targetGroup?.kind === 'files' && (
            <div className="flex flex-col gap-3">
              <div className="flex flex-col gap-1.5">
                <label className="vyron-text-muted text-[12px]">
                  {isAr ? 'اسم الملف' : 'File name'}
                </label>
                <input
                  type="text"
                  value={fileName}
                  onChange={(e) => setFileName(e.target.value)}
                  placeholder="e.g., Proposal_2026"
                  className="vyron-inner-surface vyron-text-primary placeholder:vyron-text-subtle h-9 px-3 text-[12.5px] outline-none"
                />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div className="flex flex-col gap-1.5">
                  <label className="vyron-text-muted text-[12px]">
                    {isAr ? 'المجلد' : 'Folder'}
                  </label>
                  <input
                    type="text"
                    value={fileFolder}
                    onChange={(e) => setFileFolder(e.target.value)}
                    className="vyron-inner-surface vyron-text-primary h-9 px-3 text-[12.5px] outline-none"
                  />
                </div>
                <div className="flex flex-col gap-1.5">
                  <label className="vyron-text-muted text-[12px]">
                    {isAr ? 'النوع' : 'Type'}
                  </label>
                  <select
                    value={fileExt}
                    onChange={(e) => setFileExt(e.target.value)}
                    className="vyron-inner-surface vyron-text-primary h-9 px-3 text-[12.5px] outline-none"
                  >
                    {['pdf', 'fig', 'tsx', 'xlsx', 'psd', 'md'].map((ext) => (
                      <option key={ext} value={ext} className="bg-slate-900 text-white">
                        .{ext.toUpperCase()}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  const base = fileName.trim();
                  if (!base) return;
                  const finalName = base.includes('.') ? base : `${base}.${fileExt}`;
                  onAddFile(
                    targetGroup.id,
                    finalName,
                    fileFolder.trim() || 'Documents',
                    fileExt,
                    '1.2 MB',
                  );
                  setFileName('');
                  onClose();
                }}
                className="h-9 cursor-pointer text-[12.5px] font-semibold"
                style={{
                  backgroundColor: accent,
                  color: onAccent,
                  borderRadius: 'max(6px, calc(var(--vyron-radius) - 6px))',
                }}
              >
                {isAr ? 'إضافة الملف' : 'Add File'}
              </button>
            </div>
          )}

          {modal.type === 'add-item' && targetGroup?.kind === 'folders' && (
            <div className="flex flex-col gap-3">
              <div className="flex flex-col gap-1.5">
                <label className="vyron-text-muted text-[12px]">
                  {isAr ? 'اسم المجلد' : 'Folder name'}
                </label>
                <input
                  type="text"
                  value={folderName}
                  onChange={(e) => setFolderName(e.target.value)}
                  placeholder={isAr ? 'مثال: مشاريع 2027' : 'e.g., Client Vault'}
                  className="vyron-inner-surface vyron-text-primary placeholder:vyron-text-subtle h-9 px-3 text-[12.5px] outline-none"
                />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div className="flex flex-col gap-1.5">
                  <label className="vyron-text-muted text-[12px]">
                    {isAr ? 'عدد العناصر' : 'Item count'}
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={folderCount}
                    onChange={(e) => setFolderCount(Number(e.target.value))}
                    className="vyron-inner-surface vyron-text-primary h-9 px-3 text-[12.5px] outline-none"
                  />
                </div>
                <div className="flex flex-col gap-1.5">
                  <label className="vyron-text-muted text-[12px]">
                    {isAr ? 'اللون' : 'Tint'}
                  </label>
                  <select
                    value={folderTint}
                    onChange={(e) =>
                      setFolderTint(e.target.value as 'accent' | 'violet' | 'silver')
                    }
                    className="vyron-inner-surface vyron-text-primary h-9 px-3 text-[12.5px] outline-none"
                  >
                    <option value="accent" className="bg-slate-900 text-white">Cyan Accent</option>
                    <option value="violet" className="bg-slate-900 text-white">Subtle Violet</option>
                    <option value="silver" className="bg-slate-900 text-white">Silver</option>
                  </select>
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  if (!folderName.trim()) return;
                  onAddFolder(targetGroup.id, folderName.trim(), folderCount, folderTint);
                  setFolderName('');
                  onClose();
                }}
                className="h-9 cursor-pointer text-[12.5px] font-semibold"
                style={{
                  backgroundColor: accent,
                  color: onAccent,
                  borderRadius: 'max(6px, calc(var(--vyron-radius) - 6px))',
                }}
              >
                {isAr ? 'إنشاء المجلد' : 'Add Folder'}
              </button>
            </div>
          )}

          {modal.type === 'add-item' && targetGroup?.kind === 'tools' && (
            <>
              <div className="grid grid-cols-2 gap-2">
                {TOOL_CATALOG.map((tool) => {
                  const exists = (targetGroup.tools ?? []).some(
                    (t) => t.name.toLowerCase() === tool.name.toLowerCase(),
                  );
                  return (
                    <button
                      key={tool.icon}
                      type="button"
                      onClick={() =>
                        onToggleGroupTool(targetGroup.id, tool.icon, tool.name, tool.desc)
                      }
                      className={`vyron-inner-surface vyron-inner-hover flex cursor-pointer items-center gap-2.5 p-2.5 text-left ${
                        exists ? 'vyron-accent-ring vyron-accent-soft' : ''
                      }`}
                    >
                      <AiToolIcon id={tool.icon} style={iconStyle} isLight={isLight} />
                      <div className="min-w-0 flex-1">
                        <div className="vyron-text-primary truncate text-[12px] font-semibold">
                          {tool.name}
                        </div>
                        <div className="vyron-text-subtle truncate text-[10.5px]">
                          {tool.desc}
                        </div>
                      </div>
                      {exists && (
                        <Check className="h-3.5 w-3.5 shrink-0" style={{ color: accent }} />
                      )}
                    </button>
                  );
                })}
              </div>

              <div className="vyron-hairline flex flex-col gap-2 border-t pt-3.5">
                <span className="vyron-text-muted text-[12px] font-medium">
                  {isAr ? 'أو أضف أداة مخصصة:' : 'Or add a custom tool:'}
                </span>
                <div className="grid grid-cols-2 gap-2">
                  <input
                    type="text"
                    value={customToolName}
                    onChange={(e) => setCustomToolName(e.target.value)}
                    placeholder={isAr ? 'اسم الأداة' : 'Tool name'}
                    className="vyron-inner-surface vyron-text-primary placeholder:vyron-text-subtle h-9 px-3 text-[12px] outline-none"
                  />
                  <input
                    type="text"
                    value={customToolDesc}
                    onChange={(e) => setCustomToolDesc(e.target.value)}
                    placeholder={isAr ? 'وصف قصير' : 'Short description'}
                    className="vyron-inner-surface vyron-text-primary placeholder:vyron-text-subtle h-9 px-3 text-[12px] outline-none"
                  />
                </div>
                <button
                  type="button"
                  onClick={() => {
                    if (!customToolName.trim()) return;
                    onAddCustomTool(
                      targetGroup.id,
                      'draft',
                      customToolName.trim(),
                      customToolDesc.trim() || 'Custom shortcut',
                    );
                    setCustomToolName('');
                    setCustomToolDesc('');
                  }}
                  className="h-9 cursor-pointer text-[12px] font-semibold"
                  style={{
                    backgroundColor: accent,
                    color: onAccent,
                    borderRadius: 'max(6px, calc(var(--vyron-radius) - 6px))',
                  }}
                >
                  {isAr ? 'إضافة الأداة' : 'Add Tool'}
                </button>
              </div>
            </>
          )}

          {modal.type === 'add-item' && targetGroup?.kind === 'companion' && (
            <div className="flex flex-col gap-2.5">
              <p className="vyron-text-muted text-[12px]">
                {isAr
                  ? 'اختر الأجزاء التي تريد إظهارها داخل لوحة المرافق:'
                  : 'Choose which widgets stay visible inside this companion panel:'}
              </p>
              {(
                [
                  ['timer', isAr ? 'مؤقت التركيز والصوت' : 'Focus Timer & Audio'],
                  ['footprint', isAr ? 'مؤشر استهلاك الموارد' : 'System Footprint'],
                  ['notes', isAr ? 'الملاحظات السريعة' : 'Quick Notes'],
                ] as ['timer' | 'footprint' | 'notes', string][]
              ).map(([wKey, label]) => {
                const enabled = targetGroup.widgets?.[wKey] ?? true;
                return (
                  <button
                    key={wKey}
                    type="button"
                    onClick={() => onToggleCompanionWidget(targetGroup.id, wKey)}
                    className={`vyron-inner-surface vyron-inner-hover flex cursor-pointer items-center justify-between px-3.5 py-2.5 text-[12.5px] font-medium ${
                      enabled ? 'vyron-accent-ring vyron-accent-soft' : ''
                    }`}
                  >
                    <span>{label}</span>
                    {enabled && <Check className="h-4 w-4" style={{ color: accent }} />}
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
