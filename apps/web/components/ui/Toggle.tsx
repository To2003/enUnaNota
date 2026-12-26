'use client';

export function Toggle({
  label,
  checked,
  onChange,
}: {
  label: string;
  checked: boolean;
  onChange: (v: boolean) => void;
}) {
  return (
    <label className="flex min-h-14 cursor-pointer items-center justify-between gap-4 px-4 py-3">
      <span>{label}</span>
      <input
        type="checkbox"
        role="switch"
        checked={checked}
        onChange={(e) => onChange(e.target.checked)}
        className="peer sr-only"
      />
      <span
        aria-hidden
        className={`relative h-7 w-12 shrink-0 rounded-full transition-colors duration-200 peer-focus-visible:outline-3 peer-focus-visible:outline-lima ${
          checked ? 'bg-lima' : 'bg-noche-3 shadow-[inset_0_1px_3px_rgb(0_0_0/0.4)]'
        }`}
      >
        <span
          className={`absolute left-1 top-1 size-5 rounded-full bg-white shadow transition-transform duration-200 ease-[var(--ease-out)] ${checked ? 'translate-x-5' : ''}`}
        />
      </span>
    </label>
  );
}
