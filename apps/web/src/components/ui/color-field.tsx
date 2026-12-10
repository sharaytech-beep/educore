import { useId } from 'react';
import { cn } from '@/lib/utils';

const HEX = /^#[0-9a-f]{6}$/i;

/** Couleur au format #rrggbb : nuancier natif + saisie du code. Vide = aucune couleur. */
export function ColorField({
  label,
  hint,
  error,
  value,
  placeholder,
  disabled,
  onChange,
}: {
  label: string;
  hint?: string;
  error?: string;
  value: string;
  placeholder: string;
  disabled?: boolean;
  onChange: (value: string) => void;
}) {
  const id = useId();
  const describedBy = error ? `${id}-error` : hint ? `${id}-hint` : undefined;
  const swatch = HEX.test(value) ? value : placeholder;
  return (
    <div className="space-y-1.5">
      <label htmlFor={id} className="block text-sm font-medium text-navy">
        {label}
      </label>
      <div className="flex gap-2">
        <input
          type="color"
          aria-label={`${label} : nuancier`}
          value={swatch.toLowerCase()}
          disabled={disabled}
          onChange={(e) => onChange(e.target.value)}
          className="h-10 w-12 shrink-0 cursor-pointer rounded-lg border border-line bg-white p-1 shadow-sm disabled:cursor-not-allowed"
        />
        <input
          id={id}
          value={value}
          placeholder={placeholder}
          maxLength={7}
          disabled={disabled}
          spellCheck={false}
          aria-invalid={error ? true : undefined}
          aria-describedby={describedBy}
          onChange={(e) => onChange(e.target.value.trim())}
          className={cn(
            'h-10 w-full rounded-lg border border-line bg-white px-3 font-mono text-sm uppercase text-navy shadow-sm outline-none placeholder:text-muted disabled:bg-surface disabled:text-muted',
            'focus:border-primary focus:ring-2 focus:ring-primary/20',
            error && 'border-danger focus:border-danger focus:ring-danger/20',
          )}
        />
      </div>
      {error ? (
        <p id={`${id}-error`} className="text-sm text-danger">
          {error}
        </p>
      ) : hint ? (
        <p id={`${id}-hint`} className="text-sm text-muted">
          {hint}
        </p>
      ) : null}
    </div>
  );
}
