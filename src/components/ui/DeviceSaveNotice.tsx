import { useEffect, useRef, useState } from 'react';
import { AlertTriangle, RefreshCw } from 'lucide-react';
import { retryDeviceWrites, type SaveProblem } from '../../save/browserStorage';

const details = {
  changed: ['Progress changed in another tab', 'This tab stopped saving to protect your newer progress. Reload to use the latest save. Unsaved changes in this tab will be lost.'],
  unavailable: ['Device storage unavailable', 'This session cannot save or sync. Allow site storage in your browser and reload to resume saving.'],
  corrupt: ['Could not read your save', 'Your original data is untouched. Saving and cloud sync are paused to avoid replacing it. Check your device storage or try another device with your cloud account.'],
  full: ['Could not save progress', 'Free up device storage and retry before closing. Do not clear this game’s site data.'],
} as const;

export default function DeviceSaveNotice({ issue, onRetry }: { issue: SaveProblem; onRetry: () => void }) {
  const [minimized, setMinimized] = useState(false);
  const [retryFailed, setRetryFailed] = useState(false);
  const dialog = useRef<HTMLDialogElement>(null);
  const fallback = useRef<HTMLDivElement>(null);
  const hasModal = typeof HTMLDialogElement !== 'undefined' && typeof HTMLDialogElement.prototype.showModal === 'function';
  const [title, description] = details[issue];
  useEffect(() => {
    if (minimized) return;
    if (!hasModal) {
      const previous = document.activeElement;
      const overflow = document.body.style.overflow;
      document.body.style.overflow = 'hidden';
      fallback.current?.querySelector('button')?.focus();
      return () => {
        document.body.style.overflow = overflow;
        if (previous instanceof HTMLElement && previous.isConnected) previous.focus();
      };
    }
    const node = dialog.current;
    node?.showModal();
    return () => node?.close();
  }, [minimized, issue, hasModal]);

  if (minimized) return (
    <button type="button" onClick={() => setMinimized(false)} aria-label="Not saving: reopen save warning"
      className="fixed bottom-2 left-1/2 z-[100002] flex min-h-11 -translate-x-1/2 items-center gap-2 rounded border border-amber-400/60 bg-slate-950 px-3 text-xs font-bold text-amber-200">
      <AlertTriangle size={16} /> Not saving
    </button>
  );

  const content = (
    <>
      <h2 id="device-save-title" className="flex items-center gap-2 text-lg font-bold">
        <AlertTriangle className="shrink-0 text-amber-300" size={20} /> {title}
      </h2>
      <p id="device-save-description" className="my-4 text-sm leading-relaxed text-slate-300">{description}</p>
      {retryFailed && <p role="alert" className="mb-3 text-sm text-amber-200">Still unable to save. Check available storage.</p>}
      <div className="flex flex-wrap justify-end gap-2 text-sm font-bold">
        <button type="button" onClick={() => setMinimized(true)} className="min-h-11 rounded border border-white/20 px-3">Continue unsaved</button>
        <button type="button" onClick={() => {
          if (issue !== 'full') { window.location.reload(); return; }
          if (retryDeviceWrites()) onRetry();
          else setRetryFailed(true);
        }} className="flex min-h-11 items-center gap-2 rounded bg-amber-400 px-4 text-slate-950">
          <RefreshCw size={16} /> {issue === 'full' ? 'Retry save' : 'Reload'}
        </button>
      </div>
    </>
  );
  const panel = "m-auto max-h-[90vh] w-full max-w-[420px] overflow-y-auto rounded-lg border border-amber-400/40 bg-[#090f1a] p-5 text-slate-100";
  if (!hasModal) return (
    <div className="fixed inset-0 z-[120000] flex bg-black/75 p-3">
      <div ref={fallback} role="dialog" aria-modal="true" aria-labelledby="device-save-title"
        aria-describedby="device-save-description" className={panel} onKeyDown={event => {
          if (event.key === 'Escape') setMinimized(true);
          if (event.key !== 'Tab') return;
          const [first, last] = event.currentTarget.querySelectorAll('button');
          if (event.target === (event.shiftKey ? first : last)) {
            event.preventDefault();
            (event.shiftKey ? last : first)?.focus();
          }
        }}>
        {content}
      </div>
    </div>
  );
  return (
    <dialog ref={dialog} aria-labelledby="device-save-title" aria-describedby="device-save-description"
      onCancel={event => { event.preventDefault(); setMinimized(true); }}
      className={`${panel} fixed inset-0 backdrop:bg-black/75`} style={{ width: 'min(92vw,420px)' }}>
      {content}
    </dialog>
  );
}
