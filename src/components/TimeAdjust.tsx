import { useState } from 'react';
import { ChevronDown, ChevronUp } from 'lucide-react';

export interface TimeField {
  label: string;
  value: number;
  min: number;
  max: number;
  onChange: (next: number) => void;
}

/** One number, changed with the arrows, the keyboard, the wheel or by typing over it. */
export function Column({ label, value, min, max, onChange }: TimeField) {
  const [draft, setDraft] = useState<string | null>(null);
  const step = (delta: number) => {
    const span = max - min + 1;
    setDraft(null);
    onChange(((value - min + delta + span) % span) + min);
  };
  const arrow = 'opacity-70 hover:opacity-100 grid h-7 w-full cursor-pointer place-items-center rounded-lg hover:bg-white/10';
  return (
    <div className="flex flex-col items-center gap-1" onWheel={(e) => step(e.deltaY > 0 ? -1 : 1)}>
      <span className="text-[10px] opacity-70">{label}</span>
      <button type="button" className={arrow} aria-label={`${label} +`} onClick={() => step(1)}>
        <ChevronUp className="h-4 w-4" />
      </button>
      <input
        inputMode="numeric"
        aria-label={label}
        value={draft ?? String(value).padStart(2, '0')}
        onFocus={(e) => e.target.select()}
        onClick={(e) => e.currentTarget.select()}
        onBlur={() => setDraft(null)}
        onKeyDown={(e) => {
          if (e.key !== 'ArrowUp' && e.key !== 'ArrowDown') return;
          e.preventDefault();
          step(e.key === 'ArrowUp' ? 1 : -1);
        }}
        onChange={(e) => {
          const text = e.target.value.replace(/\D/g, '').slice(-2);
          setDraft(text);
          const n = Number(text);
          if (text && n >= min && n <= max) onChange(n);
        }}
        className="w-14 rounded-xl bg-[rgba(127,127,127,0.18)] py-1.5 text-inherit text-center font-mono text-[22px] outline-none"
      />
      <button type="button" className={arrow} aria-label={`${label} −`} onClick={() => step(-1)}>
        <ChevronDown className="h-4 w-4" />
      </button>
    </div>
  );
}
