"use client";

export function ModeSwitch({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: string;
  options: { id: string; label: string; badge?: string; testId?: string }[];
  onChange: (id: string) => void;
}) {
  return (
    <div className="mode-switch" role="tablist" aria-label={label}>
      {options.map((option) => {
        const selected = value === option.id;
        return (
          <button
            key={option.id}
            type="button"
            role="tab"
            aria-selected={selected}
            className={selected ? "is-on" : undefined}
            data-testid={option.testId}
            onClick={() => onChange(option.id)}
          >
            {option.label}
            {option.badge ? <em>{option.badge}</em> : null}
          </button>
        );
      })}
    </div>
  );
}
