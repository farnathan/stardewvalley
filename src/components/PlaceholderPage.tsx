/** Página ainda vazia: mostra o título e em que fase do projeto ela chega. */
export function PlaceholderPage({ title, phase, children }: { title: string; phase: number; children?: React.ReactNode }) {
  return (
    <section className="space-y-4">
      <h1 className="text-2xl font-bold text-leaf-dark">{title}</h1>
      <div className="rounded-2xl border-2 border-dashed border-soil-light/40 bg-parchment p-5 text-soil">
        <p className="font-semibold">Chega na Fase {phase}.</p>
        {children && <div className="mt-2 text-sm text-soil-light">{children}</div>}
      </div>
    </section>
  );
}
