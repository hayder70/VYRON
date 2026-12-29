import { useRef, useState } from 'react';
import type { PointerEvent } from 'react';
import { ChevronsDownUp, File, Folder, Image, Plus } from 'lucide-react';
import type { DesktopGroup } from '../types/vyron';
import { isPicture, openTarget } from '../utils/desktop';

interface Entry {
  id: string;
  name: string;
  target?: string;
  image?: string;
  kind: 'app' | 'folder' | 'file' | 'picture';
  ext?: string;
}

const entries = (g: DesktopGroup): Entry[] => [
  ...(g.apps ?? []).map((a) => ({ id: a.id, name: a.label, target: a.target, image: a.image, kind: 'app' as const })),
  ...(g.tools ?? []).map((t) => ({ id: t.id, name: t.name, target: t.target, image: t.image, kind: 'app' as const })),
  ...(g.folders ?? []).map((f) => ({ id: f.id, name: f.name, target: f.target, image: f.image, kind: 'folder' as const })),
  ...(g.files ?? []).map((f) => ({
    id: f.id,
    name: f.name,
    target: f.target,
    image: f.image,
    ext: f.ext,
    kind: /^(png|jpe?g|gif|webp|bmp|svg|heic|tiff?)$/i.test(f.ext) ? ('picture' as const) : ('file' as const),
  })),
];

const ICONS = { app: File, folder: Folder, file: File, picture: Image };

type Spot = { x: number; y: number };

/* Where an opened section first appears: the two sides, so the middle stays visible. */
const slot = (n: number): Spot => {
  const right = window.innerWidth - 324;
  const places = [
    { x: 24, y: 88 },
    { x: right, y: 88 },
    { x: 24, y: 340 },
    { x: right, y: 340 },
    { x: window.innerWidth / 2 - 150, y: 420 },
  ];
  const p = places[n % places.length];
  const step = Math.floor(n / places.length) * 28;
  return { x: Math.round(p.x + step), y: p.y + step };
};

interface Props {
  groups: DesktopGroup[];
  accent: string;
  locked: boolean;
  onMove: (groupId: string, at: Spot) => void;
  onClose: (groupId: string) => void;
  onResize: (groupId: string, size: { w: number; h: number }) => void;
  onAdd: (groupId: string) => void;
  onNotify: (message: string) => void;
}

/** The sections the person keeps open: every item in view, each card movable. */
export function OpenSections({ groups, accent, locked, onMove, onClose, onResize, onAdd, onNotify }: Props) {
  const [drag, setDrag] = useState<{ id: string; at: Spot } | null>(null);
  const [front, setFront] = useState<string | null>(null);
  const start = useRef<{ dx: number; dy: number } | null>(null);
  const [sizing, setSizing] = useState<{ id: string; w: number; h: number } | null>(null);
  const corner = useRef<{ x: number; y: number; w: number; h: number } | null>(null);
  const sections = groups.filter((g) => g.visible && g.kind !== 'companion');

  const clamp = (x: number, y: number) => ({
    x: Math.max(8, Math.min(window.innerWidth - 308, x)),
    y: Math.max(64, Math.min(window.innerHeight - 120, y)),
  });
  const sized = (e: PointerEvent) => ({
    w: Math.round(Math.max(220, Math.min(window.innerWidth - 16, corner.current!.w + e.clientX - corner.current!.x))),
    h: Math.round(Math.max(70, Math.min(window.innerHeight - 160, corner.current!.h + e.clientY - corner.current!.y))),
  });
  const move = (e: PointerEvent) => clamp(e.clientX - start.current!.dx, e.clientY - start.current!.dy);

  return (
    <>
      {sections.map((group, index) => {
        if (!group.open) return null;
        const list = entries(group);
        const saved = group.openAt ?? slot(index);
        const at = drag?.id === group.id ? drag.at : clamp(saved.x, saved.y);
        const size = sizing?.id === group.id ? sizing : (group.openSize ?? { w: 300, h: 170 });
        return (
          <section
            key={group.id}
            aria-label={group.title}
            onPointerDown={() => setFront(group.id)}
            className={`fixed rounded-2xl border border-white/10 bg-[#0c0e12]/90 p-3 text-white shadow-2xl backdrop-blur-md ${front === group.id ? 'z-[31]' : 'z-30'}`}
            style={{ left: at.x, top: at.y, width: size.w }}
          >
            <div
              onPointerDown={(e) => {
                if (locked || (e.target as HTMLElement).closest('button')) return;
                start.current = { dx: e.clientX - at.x, dy: e.clientY - at.y };
                e.currentTarget.setPointerCapture(e.pointerId);
              }}
              onPointerMove={(e) => start.current && setDrag({ id: group.id, at: move(e) })}
              onPointerUp={(e) => {
                if (!start.current) return;
                if (drag) onMove(group.id, move(e));
                start.current = null;
                setDrag(null);
              }}
              className={`mb-2 flex items-center gap-2 px-1 ${locked ? '' : 'cursor-grab active:cursor-grabbing'}`}
            >
              <h2 className="flex-1 truncate text-[12px] font-semibold" style={{ color: accent }}>
                {group.title} <span className="font-mono text-[10px] text-white/45">{list.length}</span>
              </h2>
              <button type="button" onClick={() => onAdd(group.id)} title="Add items" aria-label={`Add items to ${group.title}`} className="grid h-6 w-6 cursor-pointer place-items-center rounded-full hover:bg-white/10">
                <Plus className="h-3.5 w-3.5" />
              </button>
              <button type="button" onClick={() => onClose(group.id)} title="Back to a circle" aria-label={`Close ${group.title}`} className="grid h-6 w-6 cursor-pointer place-items-center rounded-full hover:bg-white/10">
                <ChevronsDownUp className="h-3.5 w-3.5" />
              </button>
            </div>
            {list.length === 0 ? (
              <div className="flex flex-col items-center justify-center gap-2 text-[11px] text-white/70" style={{ height: size.h }}>
                <span>Empty</span>
                <button type="button" onClick={() => onAdd(group.id)} className="flex cursor-pointer items-center gap-1 rounded-full bg-white/10 px-3.5 py-1.5 font-medium text-white hover:bg-white/20">
                  <Plus className="h-3 w-3" />
                  <span>Add items</span>
                </button>
              </div>
            ) : (
              <div className="grid content-start gap-1 overflow-y-auto" style={{ height: size.h, gridTemplateColumns: 'repeat(auto-fill, minmax(64px, 1fr))', scrollbarWidth: 'thin', scrollbarColor: '#4a4d55 transparent' }}>
                {list.map((item) => {
                  const Icon = ICONS[item.kind] ?? ICONS.file;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      title={item.name}
                      data-target={item.target}
                      data-name={item.name}
                      onClick={() => void openTarget(item.target, item.name, onNotify)}
                      className="flex cursor-pointer flex-col items-center gap-1 rounded-lg p-1.5 hover:bg-white/10"
                    >
                      {item.target?.startsWith('web:') ? (
                        <span className="grid h-9 w-9 place-items-center rounded-full bg-white/15 text-[14px] font-bold">{item.name.slice(0, 1).toUpperCase()}</span>
                      ) : isPicture(item.image) ? (
                        <img src={item.image} alt="" draggable={false} className="h-9 w-9 object-contain" />
                      ) : (
                        <Icon className="h-9 w-9 p-1.5 text-white/75" />
                      )}
                      {item.ext && <span className="rounded bg-white/15 px-1 font-mono text-[8px] uppercase leading-3 text-white/85">{item.ext.slice(0, 5)}</span>}
                      <span className="w-full truncate text-center text-[10px] text-white/85">{item.name}</span>
                    </button>
                  );
                })}
              </div>
            )}
            {!locked && (
              <div
                title="Drag to resize"
                aria-label={`Resize ${group.title}`}
                onPointerDown={(e) => {
                  corner.current = { x: e.clientX, y: e.clientY, w: size.w, h: size.h };
                  e.currentTarget.setPointerCapture(e.pointerId);
                }}
                onPointerMove={(e) => corner.current && setSizing({ id: group.id, ...sized(e) })}
                onPointerUp={(e) => {
                  if (!corner.current) return;
                  onResize(group.id, sized(e));
                  corner.current = null;
                  setSizing(null);
                }}
                className="absolute bottom-0 right-0 h-5 w-5 cursor-nwse-resize rounded-br-2xl border-b-2 border-r-2 border-white/35"
              />
            )}
          </section>
        );
      })}
    </>
  );
}
