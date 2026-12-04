"use client";

export function Tabs<T extends string | number>({
  label,
  options,
  value,
  onChange,
}: {
  label: string;
  options: { value: T; label: string }[];
  value: T;
  onChange: (value: T) => void;
}) {
  return (
    <div role="group" aria-label={label} className="flex flex-wrap gap-1">
      {options.map((option) => (
        <button
          key={option.value}
          type="button"
          aria-pressed={value === option.value}
          onClick={() => onChange(option.value)}
          className={`rounded-md px-3 py-1 text-xs font-medium ${
            value === option.value ? "bg-accent-solid text-on-accent" : "text-muted hover:bg-raised"
          }`}
        >
          {option.label}
        </button>
      ))}
    </div>
  );
}
