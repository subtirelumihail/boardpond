import { create } from 'zustand';
import { createPortal } from 'react-dom';
import { cx } from '../../lib/format';

type Tone = 'info' | 'error';
interface ToastAction {
  label: string;
  onClick: () => void;
}
interface ToastItem {
  id: number;
  text: string;
  tone: Tone;
  action?: ToastAction;
}
const useToasts = create<{ items: ToastItem[] }>(() => ({ items: [] }));
let n = 0;

const dismiss = (id: number) => useToasts.setState((s) => ({ items: s.items.filter((t) => t.id !== id) }));

export function toast(text: string, tone: Tone = 'info', action?: ToastAction) {
  const id = ++n;
  useToasts.setState((s) => ({ items: [...s.items, { id, text, tone, action }] }));
  setTimeout(() => dismiss(id), action ? 6000 : 2800);
}

export function ToastHost() {
  const items = useToasts((s) => s.items);
  return createPortal(
    <div className="toasts">
      {items.map((t) => (
        <div key={t.id} className={cx('toast', t.tone)}>
          {t.text}
          {t.action && (
            <button
              className="toast-action"
              onClick={() => {
                t.action!.onClick();
                dismiss(t.id);
              }}
            >
              {t.action.label}
            </button>
          )}
        </div>
      ))}
    </div>,
    document.body,
  );
}
