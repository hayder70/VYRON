/**
 * The official collection, shipped inside the program so it works with no network. Everything
 * here is made by VYRON from its own parts and colours, and is free to reuse (CC0-1.0).
 * A new program release is how these get new versions.
 */
import { FORMAT, VERSION, type Element, type WidgetDef } from '../studio/format';
import type { Package, PackageKind } from '../studio/packageFile';
import { TEMPLATES } from '../studio/templates';
import type { ThemeLook } from '../studio/themeStore';
import { DEFAULT_STYLE, type Widget, type WidgetType } from '../widgets/store';

export const CATEGORIES = [
  ['widgets', 'Widgets', 'الأدوات'],
  ['themes', 'Themes', 'الثيمات'],
  ['clocks', 'Clock designs', 'تصاميم الساعة'],
  ['docks', 'Dock designs', 'تصاميم الشريط'],
  ['icons', 'Icon packs', 'أنماط الأيقونات'],
  ['backgrounds', 'Backgrounds', 'الخلفيات'],
  ['layouts', 'Workspace layouts', 'تخطيطات المساحة'],
  ['developer', 'Developer extensions', 'إضافات المطوّر'],
  ['desktops', 'Complete desktops', 'أسطح مكتب كاملة'],
] as const;
export type Category = (typeof CATEGORIES)[number][0];

export interface Listing {
  pkg: Package & { id: string; version_name: string; category: Category };
  ar: string;
  descriptionAr: string;
  added: string;
  updated: string;
  featured?: boolean;
  changes?: string;
}

const el = (id: string, type: Element['type'], x: number, y: number, w: number, h: number, more: Partial<Element> = {}): Element => ({ id, type, x, y, w, h, ...more });
const def = (id: string, name: string, width: number, height: number, elements: Element[], more: Partial<WidgetDef> = {}): WidgetDef => ({
  format: FORMAT, version: VERSION, id, name, author: 'VYRON', license: 'CC0-1.0', description: '', width, height, permissions: [], vars: {}, elements, ...more,
});
/** The Studio's starting points, under ids of their own so they never meet a person's work. */
const from = (template: string, id: string) => ({ ...TEMPLATES.find((t) => t.id === template)!, id });

const item = (
  category: Category, id: string, kind: PackageKind, name: string, ar: string, description: string, descriptionAr: string,
  content: Omit<Partial<Package>, 'category'> = {}, more: Partial<Pick<Listing, 'featured' | 'changes'>> = {},
): Listing => ({
  pkg: { format: 'vyron.package', version: 1, kind, id, version_name: '1.0.0', category, name, author: 'VYRON', license: 'CC0-1.0', description, components: [], ...content },
  ar, descriptionAr, added: '2026-12-31', updated: '2026-12-31', ...more,
});

const theme = (name: string, look: ThemeLook) => ({ theme: { name, theme: look, panel: {} } });

const widget = (id: string, type: WidgetType, x: number, y: number, w: number, h: number, data: Widget['data'] = {}): Widget => ({ id, type, x, y, w, h, hidden: false, enabled: true, style: DEFAULT_STYLE, data });

export const CATALOG: Listing[] = [
  item('widgets', 'vy-counter', 'widget', 'Counter', 'عدّاد', 'Count glasses of water, laps or anything.', 'عدّ أكواب الماء أو الجولات أو أي شيء.', { components: [from('counter', 'vy-counter')] }),
  item('widgets', 'vy-pulse', 'widget', 'Computer pulse', 'نبض الحاسوب', 'Processor history and memory in use.', 'تاريخ المعالج واستخدام الذاكرة.', { components: [from('pulse', 'vy-pulse')] }, { featured: true }),
  item('widgets', 'vy-goal', 'widget', 'Daily goal', 'هدف اليوم', 'A ring that fills as you go.', 'حلقة تمتلئ مع تقدمك.', { components: [from('water', 'vy-goal')] }),
  item('widgets', 'vy-player', 'widget', 'Media buttons', 'أزرار الوسائط', 'Previous, play and next for whatever is playing.', 'السابق والتشغيل والتالي لما يعمل الآن.', { components: [from('player', 'vy-player')] }),

  item('themes', 'vy-theme-mint', 'theme', 'Mint Night', 'ليل النعناع', 'Dark panels with a fresh green highlight.', 'لوحات داكنة مع تمييز أخضر منعش.', theme('Mint Night', { appearance: 'dark', accent: '#5eead4', violet: '#34d399', iconBgColor: '#0f2a27', iconGlyphColor: '#ecfdf5', opacity: 46, blur: 34, radius: 22 }), { featured: true }),
  item('themes', 'vy-theme-amber', 'theme', 'Warm Amber', 'كهرمان دافئ', 'Soft amber for evening work.', 'كهرماني هادئ لعمل المساء.', theme('Warm Amber', { appearance: 'dark', accent: '#fbbf24', violet: '#fb923c', iconBgColor: '#2a1c0c', iconGlyphColor: '#fff7ed', opacity: 50, blur: 30, radius: 18 })),
  item('themes', 'vy-theme-paper', 'theme', 'Paper Day', 'ورق النهار', 'Light panels for a bright room.', 'لوحات فاتحة لغرفة مضيئة.', theme('Paper Day', { appearance: 'light', accent: '#2563eb', violet: '#7c3aed', iconBgColor: '#f1f5f9', iconGlyphColor: '#0f172a', opacity: 72, blur: 28 })),

  item('clocks', 'vy-clock-big', 'widget', 'Big clock', 'ساعة كبيرة', 'Large digits with the day under them.', 'أرقام كبيرة وتحتها اليوم.', { components: [from('big-clock', 'vy-clock-big')] }),
  item('clocks', 'vy-clock-orbit', 'widget', 'Orbit clock', 'ساعة المدار', 'Hands inside a ring that fills each minute.', 'عقارب داخل حلقة تمتلئ كل دقيقة.', {
    components: [def('vy-clock-orbit', 'Orbit clock', 200, 200, [
      el('ring', 'progress', 5, 5, 190, 190, { value: 'second', max: 60, style: 'ring', color: '#c4b5fd' }),
      el('face', 'clock', 30, 30, 140, 140, { face: 'analog', seconds: true, color: '#ffffff' }),
    ])],
  }, { featured: true }),

  item('docks', 'vy-dock-arc', 'theme', 'Arch dock', 'شريط مقوّس', 'The circles rise in a gentle arch.', 'الدوائر ترتفع في قوس لطيف.', theme('Arch dock', { dockArrangement: 'arch', dockPosition: 'bottom', dockScale: 105, dockGap: 14 })),
  item('docks', 'vy-dock-rail', 'theme', 'Side rail', 'شريط جانبي', 'A straight, compact rail on the left.', 'شريط مستقيم مدمج على اليسار.', theme('Side rail', { dockArrangement: 'straight', dockPosition: 'left', dockScale: 90, dockGap: 6 })),

  item('icons', 'vy-icons-hex', 'theme', 'Hexagon icons', 'أيقونات سداسية', 'Six-sided icons in deep blue.', 'أيقونات سداسية بالأزرق العميق.', theme('Hexagon icons', { iconShape: 'hexagon', iconStyle: 'mono', iconBgColor: '#0b1f3a', iconGlyphColor: '#e0f2fe' })),
  item('icons', 'vy-icons-color', 'theme', 'Colour squares', 'مربعات ملونة', 'Rounded squares with each icon in its own colour.', 'مربعات ناعمة وكل أيقونة بلونها.', theme('Colour squares', { iconShape: 'square', iconStyle: 'color' })),

  item('backgrounds', 'vy-bg-ocean', 'theme', 'Deep ocean', 'المحيط العميق', 'A calm blue gradient. Draws no pictures, so it is very light.', 'تدرج أزرق هادئ. بلا صور فهو خفيف جداً.', theme('Deep ocean', { bgMode: 'gradient', bgColor: '#04111f', bgColor2: '#0e4a6e', showBackground: true })),
  item('backgrounds', 'vy-bg-dusk', 'theme', 'Plum dusk', 'غسق البرقوق', 'A warm purple gradient.', 'تدرج بنفسجي دافئ.', theme('Plum dusk', { bgMode: 'gradient', bgColor: '#1a0b24', bgColor2: '#7a3b69', showBackground: true })),

  item('layouts', 'vy-layout-focus', 'layout', 'Focus', 'تركيز', 'A clock, a to-do list and a note on the left.', 'ساعة وقائمة مهام وملاحظة على اليسار.', {
    layout: [widget('vy-l1', 'clock', 24, 72, 240, 150), widget('vy-l2', 'todo', 24, 240, 260, 240), widget('vy-l3', 'notes', 24, 496, 260, 180)],
  }),
  item('layouts', 'vy-layout-monitor', 'layout', 'Monitor', 'مراقبة', 'Computer pulse with memory, storage and network.', 'نبض الحاسوب مع الذاكرة والتخزين والشبكة.', {
    layout: [widget('vy-m1', 'custom', 24, 72, 280, 180, { def: 'vy-pulse' }), widget('vy-m2', 'ram', 24, 268, 180, 130), widget('vy-m3', 'storage', 24, 414, 240, 160), widget('vy-m4', 'network', 24, 590, 220, 120)],
    requires: [{ id: 'vy-pulse', version: '1.0.0' }],
  }),

  item('developer', 'vy-dev-parts', 'collection', 'Gauge parts', 'أجزاء المقاييس', 'Small components to build into your own widgets with “My component”.', 'مكوّنات صغيرة تُركّبها داخل أدواتك عبر «مكوّن من صنعي».', {
    components: [
      def('vy-part-cpu', 'CPU gauge', 120, 120, [el('r', 'progress', 10, 10, 100, 100, { value: 'cpu', max: 100, style: 'ring', color: '#8ec5ff' }), el('t', 'text', 10, 48, 100, 24, { text: '{cpu}%', align: 'center', size: 16 })], { permissions: ['system.cpu'] }),
      def('vy-part-ram', 'Memory gauge', 120, 120, [el('r', 'progress', 10, 10, 100, 100, { value: 'ram', max: 100, style: 'ring', color: '#ffc4d8' }), el('t', 'text', 10, 48, 100, 24, { text: '{ram}%', align: 'center', size: 16 })], { permissions: ['system.ram'] }),
    ],
  }),

  item('desktops', 'vy-desk-calm', 'desktop', 'Calm desk', 'مكتب هادئ', 'Mint colours, a clock, a calendar and a note.', 'ألوان النعناع مع ساعة وتقويم وملاحظة.', {
    ...theme('Calm desk', { appearance: 'dark', accent: '#5eead4', violet: '#34d399', dockArrangement: 'smile', dockPosition: 'bottom', opacity: 46, blur: 34 }),
    layout: [widget('vy-d1', 'clock', 24, 72, 240, 150), widget('vy-d2', 'calendar', 24, 240, 260, 260), widget('vy-d3', 'notes', 24, 516, 260, 170)],
  }, { featured: true }),
];
