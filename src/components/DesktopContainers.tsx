import { Pin } from 'lucide-react';
import { isPicture, openTarget } from '../utils/desktop';
import { useLayoutEffect, useRef, useState } from 'react';
import {
  FileText,
  Folder,
  LayoutGrid,
  Pencil,
  Plus,
  Sparkles,
  Trash2,
  Watch,
  X,
  Palette,
} from 'lucide-react';
import {
  getReadableOnAccent,
  type DesktopGroup,
  type GroupKind,
  type IconShape,
  type IconStyle,
  type WorkspaceZone,
} from '../types/vyron';
import { AiToolIcon, FileTypeBadge, SquircleAppIcon } from './AppIcons';
import { panelStyle, usePanelLook, type PanelLook } from '../utils/panelLook';
import { PanelLookControl } from './PanelLookControl';

interface DesktopContainersProps {
  groups: DesktopGroup[];
  activeGroupId: string | null;
  zone: WorkspaceZone;
  accent: string;
  clockSide: string;
  clockScale: number;
  violet: string;
  iconStyle: IconStyle;
  iconShape: IconShape;
  iconBgColor: string;
  iconGlyphColor: string;
  iconOpacity: number;
  isLight: boolean;
  editMode: boolean;
  layoutLocked: boolean;
  zOrderMap: Record<string, number>;
  secondsLeft: number;
  isRunning: boolean;
  noteText: string;
  onSetActiveGroup: (id: string | null) => void;
  onNoteChange: (val: string) => void;
  onToggleTimer: () => void;
  onResetTimer: () => void;
  onFocusGroup: (groupId: string) => void;
  onMoveGroup: (groupId: string, pos: { x: number; y: number }) => void;
  onRenameGroup: (groupId: string, newTitle: string) => void;
  onDeleteGroup: (groupId: string) => void;
  onOpenAddItem: (groupId: string) => void;
  onKeepOpen: (groupId: string) => void;
  onDeleteApp: (groupId: string, appId: string) => void;
  onDeleteFile: (groupId: string, fileId: string) => void;
  onDeleteFolder: (groupId: string, folderId: string) => void;
  onDeleteTool: (groupId: string, toolId: string) => void;
  onToggleCompanionWidget: (
    groupId: string,
    widget: 'timer' | 'footprint' | 'notes',
  ) => void;
  onNotify: (msg: string) => void;
}

const KIND_ICON: Record<GroupKind, typeof LayoutGrid> = {
  apps: LayoutGrid,
  folders: Folder,
  files: FileText,
  tools: Sparkles,
  companion: Watch,
};

export function DesktopContainers({
  clockSide,
  clockScale,
  groups,
  activeGroupId,
  zone,
  accent,
  violet,
  iconStyle,
  iconShape,
  iconBgColor,
  iconGlyphColor,
  iconOpacity,
  isLight,
  editMode,
  layoutLocked,
  zOrderMap,
  secondsLeft,
  isRunning,
  noteText,
  onSetActiveGroup,
  onNoteChange,
  onToggleTimer,
  onResetTimer,
  onFocusGroup,
  onMoveGroup,
  onRenameGroup,
  onDeleteGroup,
  onOpenAddItem,
  onKeepOpen,
  onDeleteApp,
  onDeleteFile,
  onDeleteFolder,
  onDeleteTool,
  onToggleCompanionWidget,
  onNotify,
}: DesktopContainersProps) {
  const [selectedFolder, setSelectedFolder] = useState<string | null>(null);

  return (
    <>
      {groups.map((group) => {
        if (!group.visible) return null;
        const isExpanded = activeGroupId === group.id;
        const isRecessed = activeGroupId !== null && !isExpanded;
        return (
          <SpatialOrbNode
            key={group.id}
            clockSide={clockSide}
            clockScale={clockScale}
            group={group}
            isExpanded={isExpanded}
            isRecessed={isRecessed}
            zone={zone}
            accent={accent}
            violet={violet}
            iconStyle={iconStyle}
            iconShape={iconShape}
            iconBgColor={iconBgColor}
            iconGlyphColor={iconGlyphColor}
            iconOpacity={iconOpacity}
            isLight={isLight}
            editMode={editMode}
            layoutLocked={layoutLocked}
            zIndex={isExpanded ? 48 : (zOrderMap[group.id] ?? 24)}
            secondsLeft={secondsLeft}
            isRunning={isRunning}
            selectedFolder={selectedFolder}
            noteText={noteText}
            onToggleExpand={() => {
              onFocusGroup(group.id);
              onSetActiveGroup(isExpanded ? null : group.id);
            }}
            onClose={() => onSetActiveGroup(null)}
            onNoteChange={onNoteChange}
            onToggleTimer={onToggleTimer}
            onResetTimer={onResetTimer}
            onSelectFolder={(name) => {
              const next = selectedFolder === name ? null : name;
              setSelectedFolder(next);
              onNotify(
                next ? `Filtered: ${next}` : 'Showing all recent files',
              );
            }}
            onMove={(pos) => onMoveGroup(group.id, pos)}
            onRename={(title) => onRenameGroup(group.id, title)}
            onDeleteGroup={() => {
              if (isExpanded) onSetActiveGroup(null);
              onDeleteGroup(group.id);
            }}
            onOpenAddItem={() => onOpenAddItem(group.id)}
            onKeepOpen={() => onKeepOpen(group.id)}
            onDeleteApp={(appId) => onDeleteApp(group.id, appId)}
            onDeleteFile={(fileId) => onDeleteFile(group.id, fileId)}
            onDeleteFolder={(folderId) => onDeleteFolder(group.id, folderId)}
            onDeleteTool={(toolId) => onDeleteTool(group.id, toolId)}
            onToggleCompanionWidget={(w) => onToggleCompanionWidget(group.id, w)}
            onNotify={onNotify}
          />
        );
      })}
    </>
  );
}

interface SpatialOrbNodeProps {
  group: DesktopGroup;
  isExpanded: boolean;
  isRecessed: boolean;
  zone: WorkspaceZone;
  accent: string;
  clockSide: string;
  clockScale: number;
  violet: string;
  iconStyle: IconStyle;
  iconShape: IconShape;
  iconBgColor: string;
  iconGlyphColor: string;
  iconOpacity: number;
  isLight: boolean;
  editMode: boolean;
  layoutLocked: boolean;
  zIndex: number;
  secondsLeft: number;
  isRunning: boolean;
  selectedFolder: string | null;
  noteText: string;
  onToggleExpand: () => void;
  onClose: () => void;
  onNoteChange: (val: string) => void;
  onToggleTimer: () => void;
  onResetTimer: () => void;
  onSelectFolder: (name: string) => void;
  onMove: (pos: { x: number; y: number }) => void;
  onRename: (title: string) => void;
  onDeleteGroup: () => void;
  onOpenAddItem: () => void;
  onKeepOpen: () => void;
  onDeleteApp: (appId: string) => void;
  onDeleteFile: (fileId: string) => void;
  onDeleteFolder: (folderId: string) => void;
  onDeleteTool: (toolId: string) => void;
  onToggleCompanionWidget: (widget: 'timer' | 'footprint' | 'notes') => void;
  onNotify: (msg: string) => void;
}

function clearOfClock(at: { x: number; y: number }, side: string, scale: number) {
  if (side !== 'left' && side !== 'right') return at;
  const cx = window.innerWidth * (side === 'left' ? 0.21 : 0.79);
  const cy = window.innerHeight * 0.44;
  const clear = (188 * scale) / 100 + 62;
  const dx = at.x + 65 - cx;
  const dy = at.y + 24 - cy;
  const far = Math.hypot(dx, dy) || 1;
  if (far >= clear) return at;
  return {
    x: Math.max(16, Math.min(window.innerWidth - 160, cx + (dx / far) * clear - 65)),
    y: Math.max(62, Math.min(window.innerHeight - 160, cy + (dy / far) * clear - 24)),
  };
}

function SpatialOrbNode({
  clockSide,
  clockScale,
  group,
  isExpanded,
  isRecessed,
  zone,
  accent: themeAccent,
  violet,
  iconStyle,
  iconShape,
  iconBgColor,
  iconGlyphColor,
  iconOpacity,
  isLight,
  editMode,
  layoutLocked,
  zIndex,
  secondsLeft,
  selectedFolder,
  noteText,
  onToggleExpand,
  onClose,
  onNoteChange,
  onSelectFolder,
  onMove,
  onRename,
  onDeleteGroup,
  onOpenAddItem,
  onKeepOpen,
  onDeleteApp,
  onDeleteFile,
  onDeleteFolder,
  onDeleteTool,
  onToggleCompanionWidget,
  onNotify,
}: SpatialOrbNodeProps) {
  const saved = usePanelLook();
  const [hovered, setHovered] = useState<PanelLook | null>(null);
  const [styling, setStyling] = useState(false);
  const look = { ...saved, ...hovered };
  // The desktop node keeps the theme's colour; the chosen one belongs to the open window.
  const accent = (isExpanded && look.accent) || themeAccent;
  const [editingTitle, setEditingTitle] = useState(false);
  const [draftTitle, setDraftTitle] = useState(group.title);
  const [activeAppId, setActiveAppId] = useState<string | null>(null);
  const [dragPos, setDragPos] = useState<{ x: number; y: number } | null>(null);
  const dragStateRef = useRef<{
    startX: number;
    startY: number;
    origX: number;
    origY: number;
    moved: boolean;
  } | null>(null);

  // A clock moved to one side pushes the nodes it would cover out of its way (on screen only).
  const pos = dragPos ?? clearOfClock(group.position, clockSide, clockScale);
  // A place saved on a bigger screen is pulled back inside this one (on screen only).
  const node = useRef<HTMLDivElement>(null);
  const [nodeWidth, setNodeWidth] = useState(170);
  useLayoutEffect(() => {
    const width = node.current?.offsetWidth;
    if (width && width !== nodeWidth) setNodeWidth(width);
  });
  const Icon = KIND_ICON[group.kind] ?? Watch;
  const onAccent = getReadableOnAccent(accent);

  const itemCount =
    group.kind === 'apps'
      ? (group.apps?.length ?? 0)
      : group.kind === 'files'
        ? (group.files?.length ?? 0)
        : group.kind === 'folders'
          ? (group.folders?.length ?? 0)
          : group.kind === 'tools'
            ? (group.tools?.length ?? 0)
            : Object.values(group.widgets ?? {}).filter(Boolean).length;

  const focusMins = String(Math.floor(secondsLeft / 60)).padStart(2, '0');
  const focusSecs = String(secondsLeft % 60).padStart(2, '0');

  const commitRename = () => {
    const cleaned = draftTitle.trim();
    if (cleaned && cleaned !== group.title) onRename(cleaned);
    else setDraftTitle(group.title);
    setEditingTitle(false);
  };

  // Drag vs click smart detection on orbital node
  const handleOrbPointerDown = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (e.button !== 0) return;
    e.stopPropagation();
    const target = e.currentTarget;
    target.setPointerCapture(e.pointerId);
    dragStateRef.current = {
      startX: e.clientX,
      startY: e.clientY,
      origX: pos.x,
      origY: pos.y,
      moved: false,
    };
  };

  const handleOrbPointerMove = (e: React.PointerEvent<HTMLButtonElement>) => {
    const st = dragStateRef.current;
    if (!st || layoutLocked) return;
    const dx = e.clientX - st.startX;
    const dy = e.clientY - st.startY;
    if (!st.moved && Math.hypot(dx, dy) > 6) {
      st.moved = true;
    }
    if (st.moved) {
      const vw = window.innerWidth;
      const vh = window.innerHeight;
      setDragPos({
        x: Math.max(16, Math.min(vw - 160, st.origX + dx)),
        y: Math.max(58, Math.min(vh - 108, st.origY + dy)),
      });
    }
  };

  const handleOrbPointerUp = (e: React.PointerEvent<HTMLButtonElement>) => {
    const st = dragStateRef.current;
    if (!st) return;
    e.currentTarget.releasePointerCapture(e.pointerId);
    dragStateRef.current = null;
    if (st.moved && dragPos) {
      onMove(dragPos);
      setDragPos(null);
    } else {
      onToggleExpand();
    }
  };

  // Compute safe bloom panel screen coordinates oriented away from the central Horizon Core
  const vw = typeof window !== 'undefined' ? window.innerWidth : 1440;
  const vh = typeof window !== 'undefined' ? window.innerHeight : 820;
  const panelW = Math.min(group.width, vw - 32);
  const estH =
    group.kind === 'apps'
      ? 236
      : group.kind === 'files'
        ? 272
        : group.kind === 'folders'
          ? 188
          : group.kind === 'tools'
            ? 176
            : 230;
  const isLeftHalf = pos.x < vw / 2 - 40;
  const desiredPanelX = isLeftHalf
    ? Math.min(pos.x, vw - panelW - 24)
    : Math.max(24, pos.x - (panelW - 140));
  const panelX = Math.max(20, Math.min(vw - panelW - 20, desiredPanelX));
  const panelY =
    pos.y > vh * 0.56
      ? Math.max(66, pos.y - estH - 12)
      : Math.min(vh - estH - 96, pos.y + 56);

  const filteredFiles =
    group.kind === 'files' && selectedFolder
      ? (group.files ?? []).filter((f) =>
          f.folder.toLowerCase().includes(selectedFolder.toLowerCase()),
        )
      : (group.files ?? []);

  return (
    <>
      {/* Resting / Active Floating Orbital Node */}
      <div
        ref={node}
        onClick={(e) => e.stopPropagation()}
        style={{
          left: `max(8px, min(${pos.x}px, calc(100vw - ${nodeWidth + 8}px)))`,
          top: `min(${pos.y}px, calc(100vh - 56px))`,
          zIndex: isExpanded ? 49 : zIndex,
        }}
        className={`group/orb fixed flex items-center gap-1 transition-all duration-300 ${
          isRecessed ? 'scale-[0.94] opacity-42 hover:opacity-90' : 'scale-100 opacity-100'
        }`}
      >
        <button
          type="button"
          onPointerDown={handleOrbPointerDown}
          onPointerMove={handleOrbPointerMove}
          onPointerUp={handleOrbPointerUp}
          data-help={group.kind === 'companion' ? 'focus-timer' : undefined}
          className={`vyron-orbit-node flex h-[48px] items-center gap-2.5 rounded-full pr-4 pl-2 ${
            layoutLocked ? 'cursor-pointer' : 'cursor-grab active:cursor-grabbing'
          } ${isExpanded ? 'vyron-orbit-node-active scale-[1.04]' : ''}`}
        >
          <span
            className="grid h-8 w-8 shrink-0 place-items-center rounded-full"
            style={{
              background: isExpanded
                ? accent
                : isLight
                  ? 'rgba(15,23,42,0.08)'
                  : 'rgba(255,252,245,0.1)',
              color: isExpanded
                ? onAccent
                : isLight
                  ? '#0f172a'
                  : '#f7f4ee',
              boxShadow: isExpanded ? `0 0 18px -2px ${accent}` : undefined,
            }}
          >
            <Icon className="h-[15px] w-[15px]" strokeWidth={1.65} />
          </span>

          <div className="flex flex-col items-start leading-tight">
            <span className="vyron-text-primary text-[12px] font-medium whitespace-nowrap">
              {group.title}
            </span>
            <span className="vyron-text-muted font-mono text-[11px] tabular-nums">
              {group.kind === 'companion'
                ? `${focusMins}:${focusSecs}`
                : itemCount === 0
                  ? '+ Add items'
                  : `${String(itemCount).padStart(2, '0')} items`}
            </span>
          </div>
        </button>

        {/* Edit Mode quick delete badge directly on node */}
        {editMode && (
          <button
            type="button"
            title={`Delete ${group.title}`}
            aria-label={`Delete ${group.title}`}
            onClick={(e) => {
              e.stopPropagation();
              onDeleteGroup();
            }}
            className="grid h-6 w-6 cursor-pointer place-items-center rounded-full bg-black/85 text-rose-300 transition-transform hover:scale-110 hover:bg-rose-500 hover:text-white"
          >
            <Trash2 className="h-3 w-3" />
          </button>
        )}
      </div>

      {/* Bloomed Optical Cluster Panel (Opens on Demand — Zero Clutter at Rest!) */}
      {isExpanded && (
        <section
          onClick={(e) => e.stopPropagation()}
          style={{
            left: `${panelX}px`,
            top: `${panelY}px`,
            width: `${panelW}px`,
            zIndex: 47,
            maxHeight: `calc(100vh - ${Math.max(0, panelY) + 12}px)`,
            overflowY: 'auto',
            ...panelStyle(look),
          }}
          className="vyron-bloom-panel fixed overflow-x-hidden"
        >
          {/* Minimal header inside bloomed panel */}
          <div className="vyron-hairline flex items-center justify-between gap-2 border-b px-4 py-3">
            {editingTitle ? (
              <input
                type="text"
                autoFocus
                value={draftTitle}
                onChange={(e) => setDraftTitle(e.target.value)}
                onBlur={commitRename}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') commitRename();
                  if (e.key === 'Escape') {
                    setDraftTitle(group.title);
                    setEditingTitle(false);
                  }
                }}
                className="vyron-fluid-node vyron-text-primary h-6 w-40 rounded-full px-3 text-[12px] font-medium outline-none"
              />
            ) : (
              <div
                onDoubleClick={() => {
                  setDraftTitle(group.title);
                  setEditingTitle(true);
                }}
                className="flex min-w-0 items-baseline gap-2"
              >
                <h2 className="vyron-text-primary truncate text-[12.5px] font-medium tracking-[0.02em]">
                  {group.title}
                </h2>
                <span className="vyron-text-subtle font-mono text-[10px] tabular-nums">
                  {String(itemCount).padStart(2, '0')}
                </span>
              </div>
            )}

            <div className="flex shrink-0 items-center gap-1">
              <button
                type="button"
                title="Colours and transparency"
                aria-label={`Look of ${group.title}`}
                aria-expanded={styling}
                onClick={() => setStyling(!styling)}
                className="vyron-fluid-node vyron-text-muted hover:vyron-text-primary grid h-6.5 w-6.5 cursor-pointer place-items-center rounded-full"
              >
                <Palette className="h-3 w-3" style={{ color: accent }} />
              </button>
              <button
                type="button"
                title="Add or choose items"
                aria-label={`Add items to ${group.title}`}
                onClick={onOpenAddItem}
                className="vyron-fluid-node vyron-text-muted hover:vyron-text-primary grid h-6.5 w-6.5 cursor-pointer place-items-center rounded-full"
              >
                <Plus className="h-3.5 w-3.5" style={{ color: accent }} />
              </button>
              <button
                type="button"
                title="Rename group"
                aria-label={`Rename ${group.title}`}
                onClick={() => {
                  setDraftTitle(group.title);
                  setEditingTitle(true);
                }}
                className="vyron-fluid-node vyron-text-muted hover:vyron-text-primary grid h-6.5 w-6.5 cursor-pointer place-items-center rounded-full"
              >
                <Pencil className="h-2.5 w-2.5" />
              </button>
              <button
                type="button"
                title="Delete group"
                aria-label={`Delete ${group.title}`}
                onClick={onDeleteGroup}
                className="vyron-fluid-node vyron-text-muted grid h-6.5 w-6.5 cursor-pointer place-items-center rounded-full hover:text-rose-300"
              >
                <Trash2 className="h-2.5 w-2.5" />
              </button>
              {group.kind !== 'companion' && (
                <button
                  type="button"
                  title="Keep open"
                  aria-label={`Keep ${group.title} open`}
                  onClick={onKeepOpen}
                  className="vyron-fluid-node vyron-text-muted hover:vyron-text-primary grid h-6.5 w-6.5 cursor-pointer place-items-center rounded-full"
                >
                  <Pin className="h-3 w-3" />
                </button>
              )}
              <button
                type="button"
                title="Collapse"
                aria-label="Collapse panel"
                onClick={onClose}
                className="vyron-fluid-node vyron-text-muted hover:vyron-text-primary ml-0.5 grid h-6.5 w-6.5 cursor-pointer place-items-center rounded-full"
              >
                <X className="h-3 w-3" />
              </button>
            </div>
          </div>

          {styling && (
            <div className="px-3 pt-3">
              <PanelLookControl look={saved} onPreview={setHovered} lang="en" />
            </div>
          )}

          {/* 1. APPLICATIONS: Circular Optical Lenses */}
          {group.kind === 'apps' && (
            <div className="p-4 max-h-[46vh] overflow-y-auto">
              {(group.apps?.length ?? 0) === 0 ? (
                <EmptyState
                  text="No apps yet"
                  actionLabel="Choose Apps"
                  onClick={onOpenAddItem}
                />
              ) : (
                <div className="grid grid-cols-4 gap-x-2 gap-y-4">
                  {(group.apps ?? []).map((app, idx) => {
                    const highlighted = app.zone.includes(zone);
                    const isActive = activeAppId === app.id;
                    return (
                      <div key={app.id} className="group/item relative flex flex-col items-center">
                        <button data-target={app.target} data-name={app.label}
                          type="button"
                          onClick={() => {
                            setActiveAppId(app.id);
                            void openTarget(app.target, app.label, onNotify);
                          }}
                          className={`flex w-full cursor-pointer flex-col items-center gap-1.5 transition-all ${
                            highlighted ? 'opacity-100' : 'opacity-40 hover:opacity-95'
                          }`}
                        >
                          <div className="transition-transform duration-150 group-hover/item:-translate-y-1 group-hover/item:scale-108">
                            {isPicture(app.image) ? (
                              <img src={app.image} alt="" draggable={false} className="h-[46px] w-[46px] object-contain p-1" />
                            ) : (
                            <SquircleAppIcon
                              id={app.icon}
                              size={46}
                              style={iconStyle}
                              shape={iconShape}
                              triangleInverted={idx % 2 === 0}
                              bgColor={iconBgColor}
                              glyphColor={iconGlyphColor}
                              opacity={iconOpacity}
                              isLight={isLight}
                            />
                            )}
                            {isActive && (
                              <span
                                className="mx-auto mt-1 block h-[2px] w-2.5 rounded-full"
                                style={{
                                  backgroundColor: accent,
                                  boxShadow: `0 0 8px ${accent}`,
                                }}
                              />
                            )}
                          </div>
                          <span className="vyron-text-muted group-hover/item:vyron-text-primary w-full truncate text-center text-[10.5px] font-medium">
                            {app.label}
                          </span>
                        </button>
                        <button
                          type="button"
                          aria-label={`Remove ${app.label}`}
                          onClick={(e) => {
                            e.stopPropagation();
                            onDeleteApp(app.id);
                          }}
                          className={`absolute -top-1 right-1 grid h-4.5 w-4.5 cursor-pointer place-items-center rounded-full bg-black/85 text-slate-200 transition-opacity hover:bg-rose-500 hover:text-white ${
                            editMode
                              ? 'opacity-100'
                              : 'opacity-0 group-hover/item:opacity-100'
                          }`}
                        >
                          <X className="h-2.5 w-2.5" />
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* 2. FOLDERS: Liquid Capsules */}
          {group.kind === 'folders' && (
            <div className="flex flex-wrap gap-2 p-4 max-h-[46vh] overflow-y-auto">
              {(group.folders?.length ?? 0) === 0 ? (
                <EmptyState
                  text="No folders yet"
                  actionLabel="Add Folder"
                  onClick={onOpenAddItem}
                />
              ) : (
                (group.folders ?? []).map((folder) => {
                  const isSelected = selectedFolder === folder.name;
                  const folderColor =
                    iconStyle === 'mono'
                      ? isLight
                        ? '#1e293b'
                        : isSelected
                          ? accent
                          : '#f2ede4'
                      : folder.tint === 'accent'
                        ? accent
                        : folder.tint === 'violet'
                          ? violet
                          : '#e2e8f0';
                  return (
                    <div key={folder.id} className="group/item relative">
                      <button
                        type="button"
                        onClick={() => (folder.target ? void openTarget(folder.target, folder.name, onNotify) : onSelectFolder(folder.name))}
                        data-target={folder.target}
                        data-name={folder.name}
                        className={`vyron-fluid-node flex cursor-pointer items-center gap-2 rounded-full py-2 pr-3.5 pl-2.5 ${
                          isSelected ? 'vyron-accent-ring vyron-accent-soft' : ''
                        }`}
                      >
                        {isPicture(folder.image) ? (
                          <img src={folder.image} alt="" draggable={false} className="h-6 w-6 shrink-0 object-contain" />
                        ) : (
                          <Folder className="h-3.5 w-3.5 shrink-0" strokeWidth={1.65} style={{ color: folderColor }} />
                        )}
                        <span className="vyron-text-primary text-[11.5px] font-medium whitespace-nowrap">
                          {folder.name}
                        </span>
                        <span className="vyron-text-subtle font-mono text-[10px] tabular-nums">
                          {folder.target ? '' : folder.count}
                        </span>
                      </button>
                      <button
                        type="button"
                        aria-label={`Remove ${folder.name}`}
                        onClick={(e) => {
                          e.stopPropagation();
                          onDeleteFolder(folder.id);
                        }}
                        className={`absolute -top-1 -right-1 grid h-4 w-4 cursor-pointer place-items-center rounded-full bg-black/85 text-slate-200 transition-opacity hover:bg-rose-500 hover:text-white ${
                          editMode
                            ? 'opacity-100'
                            : 'opacity-0 group-hover/item:opacity-100'
                        }`}
                      >
                        <X className="h-2.5 w-2.5" />
                      </button>
                    </div>
                  );
                })
              )}
            </div>
          )}

          {/* 3. AI TOOLS: Floating Capsule Grid */}
          {group.kind === 'tools' && (
            <div className="p-4 max-h-[46vh] overflow-y-auto">
              {(group.tools?.length ?? 0) === 0 ? (
                <EmptyState
                  text="No tools selected"
                  actionLabel="Choose Tools"
                  onClick={onOpenAddItem}
                />
              ) : (
                <div className="grid grid-cols-2 gap-2">
                  {(group.tools ?? []).map((tool) => (
                    <div key={tool.id} className="group/item relative">
                      <button data-target={tool.target} data-name={tool.name}
                        type="button"
                        onClick={() => void openTarget(tool.target, tool.name, onNotify)}
                        className="vyron-fluid-node flex w-full cursor-pointer items-center gap-2 rounded-full py-1.5 pr-3 pl-1.5 text-left"
                      >
                        {tool.target?.startsWith('web:') ? (
                          <span className="grid h-6 w-6 place-items-center rounded-full bg-white/15 text-[11px] font-bold">{tool.name.slice(0, 1).toUpperCase()}</span>
                        ) : isPicture(tool.image) ? (
                          <img src={tool.image} alt="" draggable={false} className="h-6 w-6 object-contain" />
                        ) : (
                          <AiToolIcon id={tool.icon} style={iconStyle} isLight={isLight} />
                        )}
                        <span className="vyron-text-primary truncate text-[11.5px] font-medium">
                          {tool.name}
                        </span>
                      </button>
                      <button
                        type="button"
                        aria-label={`Remove ${tool.name}`}
                        onClick={(e) => {
                          e.stopPropagation();
                          onDeleteTool(tool.id);
                        }}
                        className={`absolute -top-1 -right-1 grid h-4 w-4 cursor-pointer place-items-center rounded-full bg-black/85 text-slate-200 transition-opacity hover:bg-rose-500 hover:text-white ${
                          editMode
                            ? 'opacity-100'
                            : 'opacity-0 group-hover/item:opacity-100'
                        }`}
                      >
                        <X className="h-2.5 w-2.5" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* 4. FILES: Fading-Hairline Editorial Stream */}
          {group.kind === 'files' && (
            <div className="flex flex-col px-3 py-2 max-h-[46vh] overflow-y-auto">
              {filteredFiles.length === 0 ? (
                <EmptyState
                  text={
                    selectedFolder
                      ? `No files inside ${selectedFolder}`
                      : 'No files yet'
                  }
                  actionLabel={selectedFolder ? 'Show All Files' : 'Add File'}
                  onClick={() =>
                    selectedFolder
                      ? onSelectFolder(selectedFolder)
                      : onOpenAddItem()
                  }
                />
              ) : (
                filteredFiles.map((file, idx) => (
                  <div key={file.id} className="group/item flex flex-col">
                    {idx > 0 && <div className="vyron-fading-hairline" />}
                    <div className="flex items-center gap-2 rounded-full px-1.5 py-2 transition-colors hover:bg-white/[0.05]">
                      <button
                        type="button"
                        onClick={() => void openTarget(file.target, file.name, onNotify)}
                        data-target={file.target}
                        data-name={file.name}
                        className="flex min-w-0 flex-1 cursor-pointer items-center gap-2.5 text-left"
                      >
                        {isPicture(file.image) ? (
                          <img src={file.image} alt="" draggable={false} className="h-8 w-8 shrink-0 object-contain" />
                        ) : null}
                        <FileTypeBadge
                          ext={file.ext}
                          style={iconStyle}
                          isLight={isLight}
                        />
                        <div className="min-w-0 flex-1">
                          <div className="vyron-text-primary truncate text-[12px] font-medium">
                            {file.name}
                          </div>
                          <div className="vyron-text-subtle flex items-center gap-1.5 text-[10px]">
                            <span className="truncate">{file.folder}</span>
                            <span>·</span>
                            <span className="font-mono tabular-nums">
                              {file.size}
                            </span>
                          </div>
                        </div>
                        <span className="vyron-text-subtle shrink-0 font-mono text-[10px] tabular-nums">
                          {file.date}
                        </span>
                      </button>
                      <button
                        type="button"
                        aria-label={`Remove ${file.name}`}
                        onClick={() => onDeleteFile(file.id)}
                        className={`grid h-5 w-5 shrink-0 cursor-pointer place-items-center rounded-full text-slate-400 transition-opacity hover:bg-rose-500/20 hover:text-rose-300 ${
                          editMode
                            ? 'opacity-100'
                            : 'opacity-0 group-hover/item:opacity-100'
                        }`}
                      >
                        <X className="h-3 w-3" />
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>
          )}

          {/* 5. FOCUS COMPANION: System Footprint & Quick Notes */}
          {group.kind === 'companion' && (
            <div className="flex flex-col gap-3 p-4">
              {group.widgets?.footprint && (
                <div className="vyron-hairline flex items-center justify-between border-t pt-2.5 text-[10.5px] font-mono tabular-nums">
                  <span className="vyron-text-muted">42 MB</span>
                  <span className="vyron-text-subtle">·</span>
                  <span className="vyron-text-muted">0.9% CPU</span>
                  <span className="vyron-text-subtle">·</span>
                  <span className="vyron-text-muted">1.1% GPU</span>
                  <button
                    type="button"
                    aria-label="Hide System Footprint"
                    onClick={() => onToggleCompanionWidget('footprint')}
                    className="vyron-text-subtle hover:text-rose-300"
                  >
                    <X className="h-3 w-3 cursor-pointer" />
                  </button>
                </div>
              )}

              {group.widgets?.notes && (
                <div className="vyron-hairline flex flex-col gap-1 border-t pt-2.5">
                  <div className="flex items-center justify-between text-[10.5px]">
                    <span className="vyron-text-muted">Notes</span>
                    <button
                      type="button"
                      aria-label="Hide Quick Notes"
                      onClick={() => onToggleCompanionWidget('notes')}
                      className="vyron-text-subtle hover:text-rose-300"
                    >
                      <X className="h-3 w-3 cursor-pointer" />
                    </button>
                  </div>
                  <textarea
                    value={noteText}
                    onChange={(e) => onNoteChange(e.target.value)}
                    rows={2}
                    placeholder="Write quiet desktop notes..."
                    className="vyron-text-primary placeholder:vyron-text-subtle vyron-scroll w-full resize-none bg-transparent text-[11px] leading-relaxed outline-none"
                  />
                </div>
              )}
            </div>
          )}
        </section>
      )}
    </>
  );
}

function EmptyState({
  text,
  actionLabel,
  onClick,
}: {
  text: string;
  actionLabel: string;
  onClick: () => void;
}) {
  return (
    <div className="vyron-text-subtle flex flex-col items-center gap-2 py-4 text-center text-[11.5px]">
      <span>{text}</span>
      <button
        type="button"
        onClick={onClick}
        className="vyron-fluid-node vyron-text-primary flex cursor-pointer items-center gap-1 rounded-full px-3.5 py-1.5 text-[11px] font-medium"
      >
        <Plus className="h-3 w-3" />
        <span>{actionLabel}</span>
      </button>
    </div>
  );
}
