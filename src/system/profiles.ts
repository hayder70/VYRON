/**
 * Whole desktop experiences in one press. A profile changes looks, movement and which widgets
 * show. It never deletes anything with something written in it, and one Undo puts it all back.
 */
import type { VyronTheme } from '../types/vyron';
import { PROFILES, setProfile, type Profile as Speed } from '../utils/performance';
import { loadScene, setScene, type Scene } from '../utils/scene';
import { cleanLook, type ThemeLook } from '../studio/themeStore';
import { DEFAULT_STYLE, change, cleanWidgets, loadWidgets, type Widget, type WidgetType } from '../widgets/store';

export interface Experience {
  id: string;
  en: string;
  ar: string;
  about: [string, string];
  look: ThemeLook;
  effect: Scene['effect'];
  speed: Speed;
  widgets: Widget[];
}

const put = (id: string, type: WidgetType, x: number, y: number, w: number, h: number): Widget => ({ id: `profile-${id}`, type, x, y, w, h, hidden: false, enabled: true, style: DEFAULT_STYLE, data: {} });

export const EXPERIENCES: Experience[] = [
  { id: 'minimal', en: 'Minimal', ar: 'بسيط', about: ['A clear desktop: no widgets, no effects.', 'سطح مكتب صافٍ بلا أدوات ولا تأثيرات.'], look: { brandingMode: 'hidden', dockScale: 85 }, effect: 'none', speed: 'low', widgets: [] },
  { id: 'professional', en: 'Professional', ar: 'احترافي', about: ['Calm blue, a clock, a calendar and tasks.', 'أزرق هادئ مع ساعة وتقويم ومهام.'], look: { appearance: 'dark', accent: '#93c5fd', violet: '#64748b', brandingMode: 'auto', dockScale: 100, dockArrangement: 'straight' }, effect: 'none', speed: 'balanced', widgets: [put('clock', 'clock', 24, 72, 240, 150), put('calendar', 'calendar', 24, 240, 260, 260), put('todo', 'todo', 24, 516, 260, 170)] },
  { id: 'gaming', en: 'Gaming', ar: 'ألعاب', about: ['Neon colours and computer figures, drawn lightly.', 'ألوان نيون وقياسات الجهاز برسم خفيف.'], look: { appearance: 'dark', accent: '#22d3ee', violet: '#d946ef', brandingMode: 'auto', dockArrangement: 'straight' }, effect: 'none', speed: 'low', widgets: [put('cpu', 'cpu', 24, 72, 180, 130), put('gpu', 'gpu', 24, 218, 180, 130), put('ram', 'ram', 24, 364, 180, 130), put('net', 'network', 24, 510, 220, 120)] },
  { id: 'creative', en: 'Creative', ar: 'إبداعي', about: ['Warm colours, fireflies, notes and music keys.', 'ألوان دافئة ويراعات وملاحظات وأزرار موسيقى.'], look: { appearance: 'dark', accent: '#fbbf24', violet: '#fb7185', dockArrangement: 'smile' }, effect: 'fireflies', speed: 'high', widgets: [put('clock', 'clock', 24, 72, 240, 150), put('notes', 'notes', 24, 240, 260, 220), put('music', 'music', 24, 476, 260, 120)] },
  { id: 'productivity', en: 'Productivity', ar: 'إنتاجية', about: ['Tasks, notes and the day in front of you.', 'المهام والملاحظات ويومك أمامك.'], look: { appearance: 'dark', accent: '#5eead4', violet: '#34d399', dockArrangement: 'straight' }, effect: 'none', speed: 'balanced', widgets: [put('clock', 'clock', 24, 72, 240, 150), put('todo', 'todo', 24, 240, 260, 260), put('notes', 'notes', 24, 516, 260, 170)] },
];

interface State {
  look: ThemeLook;
  effect: Scene['effect'];
  speed: Speed;
  widgets: Widget[];
}

const BEFORE = 'vyron.profile.before';
const CUSTOM = 'vyron.profile.custom';

function read(key: string): State | null {
  try {
    const raw = JSON.parse(localStorage.getItem(key) ?? 'null');
    if (!raw || !Array.isArray(raw.widgets)) return null;
    return { look: cleanLook(raw.look), effect: ['none', 'stars', 'snow', 'rain', 'fireflies'].includes(raw.effect) ? raw.effect : 'none', speed: Object.hasOwn(PROFILES, raw.speed) ? raw.speed : 'balanced', widgets: cleanWidgets(raw.widgets) };
  } catch {
    return null;
  }
}

const speedNow = (): Speed => (document.documentElement.dataset.perf as Speed) ?? 'balanced';
const now = (theme: VyronTheme): State => ({ look: cleanLook({ appearance: 'dark', brandingMode: 'auto', ...theme }), effect: loadScene().effect, speed: speedNow(), widgets: loadWidgets() });
const written = (w: Widget) => !!(w.data.text || w.data.todos?.length || (w.data.days && Object.keys(w.data.days).length) || w.data.items?.length || w.data.vars);

export const hasCustom = () => !!read(CUSTOM);
export const hasUndo = () => !!read(BEFORE);
export const saveCustom = (theme: VyronTheme) => localStorage.setItem(CUSTOM, JSON.stringify(now(theme)));

function set(state: State, update: (patch: Partial<VyronTheme>) => void) {
  update(state.look);
  setScene({ ...loadScene(), effect: state.effect });
  setProfile(state.speed);
}

export function apply(id: string, theme: VyronTheme, update: (patch: Partial<VyronTheme>) => void): boolean {
  const wanted = id === 'custom' ? read(CUSTOM) : EXPERIENCES.find((e) => e.id === id);
  if (!wanted) return false;
  localStorage.setItem(BEFORE, JSON.stringify(now(theme)));
  set(wanted, update);
  change((list) => {
    if (id === 'custom') {
      const ids = new Set(wanted.widgets.map((w) => w.id));
      // Saved places come back; what was written since is kept, and the rest is put out of sight.
      return [...list.filter((w) => !ids.has(w.id)).map((w) => ({ ...w, hidden: true })), ...wanted.widgets.map((w) => ({ ...w, data: list.find((o) => o.id === w.id)?.data ?? w.data }))].slice(-40);
    }
    const kept = list.filter((w) => !w.id.startsWith('profile-') || written(w));
    const added = wanted.widgets.map((w) => {
      const old = kept.find((o) => o.id === w.id);
      return old ? { ...w, data: old.data } : w;
    });
    return [...kept.filter((o) => !added.some((a) => a.id === o.id)).map((w) => ({ ...w, hidden: true })), ...added].slice(-40);
  });
  return true;
}

export function undo(update: (patch: Partial<VyronTheme>) => void): boolean {
  const before = read(BEFORE);
  if (!before) return false;
  set(before, update);
  // Anything written since is kept: a widget made by the profile goes only if it is still empty.
  change((list) => {
    const old = new Map(before.widgets.map((w) => [w.id, w]));
    const restored = before.widgets.map((w) => ({ ...w, data: list.find((o) => o.id === w.id)?.data ?? w.data }));
    return [...restored, ...list.filter((w) => !old.has(w.id) && written(w)).map((w) => ({ ...w, hidden: true }))].slice(0, 40);
  });
  localStorage.removeItem(BEFORE);
  return true;
}
