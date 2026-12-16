/** Contador com − e + (um toque por unidade). */
export function Stepper({
  value,
  max,
  onChange,
  label,
  step = 1,
}: {
  value: number;
  max: number;
  onChange: (v: number) => void;
  label: string;
  step?: number;
}) {
  const btn = "flex h-11 w-11 items-center justify-center rounded-xl bg-cream text-xl font-bold text-soil ring-1 ring-soil/20 active:scale-95 disabled:opacity-30";
  return (
    <div className="flex items-center gap-2" role="group" aria-label={label}>
      <button type="button" className={btn} aria-label={`Menos ${label}`} disabled={value <= 0} onClick={() => onChange(Math.max(0, value - step))}>
        −
      </button>
      <span className="min-w-14 text-center text-lg font-bold text-bark" aria-live="polite">
        {value}/{max}
      </span>
      <button type="button" className={btn} aria-label={`Mais ${label}`} disabled={value >= max} onClick={() => onChange(Math.min(max, value + step))}>
        +
      </button>
    </div>
  );
}
