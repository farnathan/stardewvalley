/** Controles repetidos nas telas: interruptor e caixa de marcar (um toque). */

/** Interruptor visual (o botão com role="switch" fica em quem usa). */
export function SwitchKnob({ on }: { on: boolean }) {
  return (
    <span className={`relative h-7 w-12 shrink-0 rounded-full transition ${on ? "bg-leaf" : "bg-soil/25"}`} aria-hidden>
      <span className={`absolute top-1 h-5 w-5 rounded-full bg-white shadow transition-all ${on ? "left-6" : "left-1"}`} />
    </span>
  );
}

/** Linha com texto à esquerda e interruptor à direita. */
export function SwitchRow({ on, onClick, label, hint }: { on: boolean; onClick: () => void; label: string; hint?: string }) {
  return (
    <button type="button" role="switch" aria-checked={on} onClick={onClick} className="flex min-h-12 w-full items-center justify-between gap-3 text-left">
      <span>
        <span className="block font-semibold text-bark">{label}</span>
        {hint && <span className="block text-xs text-soil-light">{hint}</span>}
      </span>
      <SwitchKnob on={on} />
    </button>
  );
}

/** Quadradinho de marcar (o botão com role="checkbox" fica em quem usa). */
export function CheckBox({ on, className = "" }: { on: boolean; className?: string }) {
  return (
    <span
      aria-hidden
      className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border-2 font-bold ${
        on ? "border-leaf bg-leaf text-cream" : "border-soil/30 bg-cream"
      } ${className}`}
    >
      {on && "✓"}
    </span>
  );
}
