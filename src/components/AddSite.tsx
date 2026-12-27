import { useState } from 'react';
import { webAddress } from '../utils/web';

export function AddSite({ accent, onAdd, onClose }: { accent: string; onAdd: (name: string, url: string) => void; onClose: () => void }) {
  const [name, setName] = useState('');
  const [address, setAddress] = useState('');
  const url = webAddress(address);
  const field = 'mt-2 w-full rounded-lg border border-white/15 bg-black/40 px-2.5 py-1.5 text-[13px] outline-none';
  return (
    <div className="fixed inset-0 z-[60] grid place-items-center bg-black/60" onPointerDown={(e) => e.target === e.currentTarget && onClose()}>
      <form
        role="dialog"
        aria-label="Add website"
        className="w-[320px] rounded-2xl border border-white/12 bg-[#0c0e12] p-4 text-white"
        onSubmit={(e) => {
          e.preventDefault();
          if (url) onAdd(name.trim() || new URL(url).hostname.replace(/^www\./, ''), url);
        }}
      >
        <h2 className="text-[13px] font-semibold" style={{ color: accent }}>
          Add website
        </h2>
        <input autoFocus value={address} onChange={(e) => setAddress(e.target.value)} maxLength={300} placeholder="google.com" aria-label="Website address" className={field} />
        <input value={name} onChange={(e) => setName(e.target.value)} maxLength={40} placeholder="Name (optional)" aria-label="Website name" className={field} />
        <div className="mt-3 flex justify-end gap-2 text-[12px]">
          <button type="button" onClick={onClose} className="cursor-pointer rounded-lg px-3 py-1.5 hover:bg-white/10">
            Cancel
          </button>
          <button type="submit" disabled={!url} className="cursor-pointer rounded-lg border border-white/25 px-3 py-1.5 hover:bg-white/10 disabled:opacity-40">
            Add
          </button>
        </div>
      </form>
    </div>
  );
}
