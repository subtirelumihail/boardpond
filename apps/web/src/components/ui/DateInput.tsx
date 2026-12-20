import { useRef } from 'react';
import { X } from 'lucide-react';
import { cx } from '../../lib/format';

/**
 * A date field that looks empty when it is empty. WebKit (the macOS desktop app) draws today's date
 * in an empty <input type="date">, which reads as if a due date were set; here an empty field shows
 * a muted placeholder instead, and clicking anywhere opens the picker.
 */
export function DateInput({
  value,
  onChange,
  placeholder = 'None',
  icon,
}: {
  value: string | null;
  onChange: (v: string | null) => void;
  placeholder?: string;
  icon?: React.ReactNode;
}) {
  const ref = useRef<HTMLInputElement>(null);
  const open = () => {
    try {
      ref.current?.showPicker?.();
    } catch {
      ref.current?.focus();
    }
  };
  return (
    <div className="date-field">
      {icon && <span className="muted date-icon">{icon}</span>}
      <span className={cx('date-input', !value && 'empty')} onClick={open}>
        <input
          ref={ref}
          type="date"
          className="field-btn"
          value={value ?? ''}
          onChange={(e) => onChange(e.target.value || null)}
          aria-label={placeholder}
        />
        {!value && <span className="date-placeholder">{placeholder}</span>}
      </span>
      {value && (
        <button className="icon-btn sm" onClick={() => onChange(null)} aria-label="Clear date">
          <X size={13} />
        </button>
      )}
    </div>
  );
}
