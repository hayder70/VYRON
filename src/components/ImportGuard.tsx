import { Component, type ReactNode } from 'react';
import { askSafeMode, failed } from '../system/boot';
import { hasBackup, importPending, restoreBackup } from '../utils/preset';

/** A preset that leaves the desktop unable to draw is taken back at once; a later failure offers the way back. */
export class ImportGuard extends Component<{ children: ReactNode }> {
  state = { broken: false };
  static getDerivedStateFromError() {
    return { broken: true };
  }
  componentDidCatch() {
    failed();
    if (!importPending()) return;
    restoreBackup();
    location.reload();
  }
  render() {
    if (!this.state.broken) return this.props.children;
    const button = 'cursor-pointer rounded-full bg-white px-4 py-2 text-[13px] font-semibold text-slate-900';
    return (
      <div role="alert" className="fixed inset-0 flex flex-col items-center justify-center gap-3 bg-[#07080b] text-white">
        <p className="text-[14px]">VYRON could not draw this screen. / تعذّر عرض هذه الشاشة.</p>
        <button type="button" className={button} onClick={() => location.reload()}>
          Try again / أعد المحاولة
        </button>
        <button type="button" className={button} onClick={askSafeMode}>
          Safe Mode / الوضع الآمن
        </button>
        {hasBackup() && (
          <button type="button" className={button} onClick={() => { restoreBackup(); location.reload(); }}>
            Undo last import / تراجع عن الاستيراد
          </button>
        )}
      </div>
    );
  }
}
