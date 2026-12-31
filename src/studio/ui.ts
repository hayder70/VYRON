export const button = 'vyron-inner-surface vyron-inner-hover vyron-text-primary min-h-8 cursor-pointer rounded-full px-3 text-[11.5px] disabled:cursor-default disabled:opacity-40';
export const chip = (on: boolean) => `${button} ${on ? 'vyron-accent-soft vyron-accent-ring' : ''}`;
export const input = 'vyron-inner-surface vyron-text-primary h-8 w-full min-w-0 rounded-lg px-2.5 text-[11.5px] outline-none';
export const card = 'vyron-inner-surface flex flex-col gap-2 rounded-2xl p-3';
export const heading = 'text-[12px] font-semibold';
export const hint = 'text-[11px] opacity-70';

export type T = (en: string, ar: string) => string;
export interface StudioProps {
  t: T;
  locale: string;
  accent: string;
  onNotify: (message: string) => void;
}
