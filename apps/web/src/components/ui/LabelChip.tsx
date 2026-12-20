import type { Label } from '@boardpond/core';

export function LabelChip({ label, onRemove }: { label: Label; onRemove?: () => void }) {
  return (
    <span className="label-chip" style={{ ['--label' as string]: label.color }}>
      <span className="label-dot" />
      {label.name}
      {onRemove && (
        <button className="label-x" onClick={onRemove} aria-label={`Remove ${label.name}`}>
          ×
        </button>
      )}
    </span>
  );
}

export function ColorSwatches({ colors, value, onChange }: { colors: string[]; value: string; onChange: (c: string) => void }) {
  return (
    <div className="swatches">
      {colors.map((c) => (
        <button
          key={c}
          type="button"
          className={'swatch' + (c === value ? ' active' : '')}
          style={{ background: c }}
          onClick={() => onChange(c)}
          aria-label={c}
        />
      ))}
    </div>
  );
}
