import { useState } from 'react';
import { ChevronDown, ChevronUp, X } from 'lucide-react';

export interface TimeField {
  label: string;
  value: number;
  min: number;
  max: number;
  onChange: (next: number) => void;
}

/** One number, changed with the arrows, the keyboard, the wheel or by typing over it. */
function Column({ label, value, min, max, onChange }: TimeField) {
  const [draft, setDraft] = useState<string | null>(null);
  const step = (delta: number) => {
    const span = max - min + 1;
    setDraft(null);
    onChange(((value - min + delta + span) % span) + min);
  };
  const arrow = 'vyron-text-muted hover:vyron-text-primary grid h-7 w-full cursor-pointer place-items-center rounded-lg hover:bg-white/10';
  return (
    <div className="flex flex-col items-center gap-1" onWheel={(e) => step(e.deltaY > 0 ? -1 : 1)}>
      <span className="vyron-text-muted text-[10px]">{label}</span>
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
        className="vyron-inner-surface vyron-text-primary w-14 rounded-xl py-1.5 text-center font-mono text-[22px] outline-none"
      />
      <button type="button" className={arrow} aria-label={`${label} −`} onClick={() => step(-1)}>
        <ChevronDown className="h-4 w-4" />
      </button>
    </div>
  );
}

export function TimeAdjust({
  title,
  fields,
  accent,
  period,
  onTogglePeriod,
  onClose,
}: {
  title: string;
  fields: TimeField[];
  accent: string;
  period?: string;
  onTogglePeriod?: () => void;
  onClose: () => void;
}) {
  return (
    <div role="group" aria-label={title} className="vyron-inner-surface flex flex-col gap-2 rounded-2xl p-3" style={{ boxShadow: `inset 0 0 0 1px ${accent}55` }}>
      <div className="flex items-center justify-between">
        <span className="vyron-text-primary text-[11.5px] font-semibold">{title}</span>
        <button type="button" onClick={onClose} aria-label="Close" className="vyron-text-muted hover:vyron-text-primary grid h-6 w-6 cursor-pointer place-items-center rounded-full hover:bg-white/10">
          <X className="h-3.5 w-3.5" />
        </button>
      </div>
      <div dir="ltr" className="flex items-center justify-center gap-2">
        {fields.map((f) => (
          <Column key={f.label} {...f} />
        ))}
        {period && (
          <button type="button" onClick={onTogglePeriod} className="vyron-inner-surface vyron-inner-hover vyron-text-primary mt-4 h-10 cursor-pointer rounded-xl px-3 text-[12px] font-semibold">
            {period}
          </button>
        )}
      </div>
    </div>
  );
}
