import { FORMAT, VERSION, type Element, type WidgetDef } from './format';

const base = (id: string, name: string, width: number, height: number, permissions: string[], vars: WidgetDef['vars'], elements: Element[], description: string): WidgetDef => ({
  format: FORMAT, version: VERSION, id, name, author: 'VYRON', license: 'CC0-1.0', description, width, height, permissions, vars, elements,
});
const el = (id: string, type: Element['type'], x: number, y: number, w: number, h: number, more: Partial<Element> = {}): Element => ({ id, type, x, y, w, h, ...more });

/** Starting points for the builder and developer mode. They ship with the program. */
export const TEMPLATES: WidgetDef[] = [
  base('big-clock', 'Big clock', 280, 140, [], {}, [
    el('time', 'clock', 10, 10, 260, 80, { size: 56, hour24: true }),
    el('date', 'text', 10, 96, 260, 24, { text: '{weekday} {day}/{month}', align: 'center', size: 14 }),
  ], 'The time and the day.'),
  base('counter', 'Counter', 220, 150, [], { count: 0 }, [
    el('value', 'text', 0, 12, 220, 70, { text: '{var.count}', size: 52, align: 'center' }),
    el('less', 'button', 30, 100, 60, 34, { text: '−', size: 20, action: { do: 'add', var: 'count', by: -1 } }),
    el('zero', 'button', 98, 100, 24, 34, { text: '0', size: 12, action: { do: 'set', var: 'count', value: '0' } }),
    el('more', 'button', 130, 100, 60, 34, { text: '+', size: 20, action: { do: 'add', var: 'count', by: 1 } }),
  ], 'Count glasses of water, laps or anything.'),
  base('pulse', 'Computer pulse', 280, 180, ['system.cpu', 'system.ram'], {}, [
    el('t1', 'text', 14, 12, 160, 20, { text: 'CPU {cpu}%', size: 14, bold: true }),
    el('g', 'graph', 14, 36, 252, 70, { value: 'cpu', max: 100, color: '#8ec5ff' }),
    el('t2', 'text', 14, 118, 160, 20, { text: 'Memory {ram}%', size: 14, bold: true }),
    el('p', 'progress', 14, 144, 252, 12, { value: 'ram', max: 100, color: '#ffc4d8' }),
  ], 'Processor history and memory in use.'),
  base('water', 'Daily goal', 220, 220, [], { done: 0, goal: 8 }, [
    el('ring', 'progress', 35, 14, 150, 150, { value: 'var.done', max: 8, style: 'ring', color: '#8ec5ff' }),
    el('n', 'text', 35, 68, 150, 40, { text: '{var.done}/{var.goal}', size: 28, align: 'center' }),
    el('add', 'button', 60, 176, 100, 32, { text: 'Add one', size: 13, action: { do: 'set', var: 'done', value: 'min(var.done + 1, var.goal)' } }),
  ], 'A ring that fills as you go.'),
  base('player', 'Media buttons', 240, 110, ['media'], {}, [
    el('prev', 'icon', 30, 34, 40, 40, { icon: 'prev', action: { do: 'media', key: 'prev' } }),
    el('play', 'icon', 100, 34, 40, 40, { icon: 'play', action: { do: 'media', key: 'play' } }),
    el('next', 'icon', 170, 34, 40, 40, { icon: 'next', action: { do: 'media', key: 'next' } }),
  ], 'Three keys for whatever is playing.'),
];
