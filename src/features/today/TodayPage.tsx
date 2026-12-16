import { SeasonChip } from "../../components/SeasonChip.tsx";
import { bundles, festivals, items, meta, villagers } from "../../data/index.ts";

/** Painel Hoje. Na Fase 0 só confirma que os dados do jogo carregaram. */
export function TodayPage() {
  return (
    <section className="space-y-4">
      <h1 className="text-2xl font-bold text-leaf-dark">Hoje</h1>
      <div className="flex flex-wrap gap-2">
        <SeasonChip season="spring" />
        <SeasonChip season="summer" />
        <SeasonChip season="fall" />
        <SeasonChip season="winter" />
      </div>
      <div className="rounded-2xl border-2 border-dashed border-soil-light/40 bg-parchment p-5 text-soil">
        <p className="font-semibold">O painel do dia chega na Fase 1.</p>
        <p className="mt-2 text-sm text-soil-light">
          Data do jogo, clima de amanhã, aniversário com presentes sugeridos, festival e notas.
        </p>
      </div>
      <div className="rounded-2xl bg-parchment p-5 shadow-sm">
        <h2 className="font-bold text-soil">Dados do jogo carregados</h2>
        <ul className="mt-2 grid grid-cols-2 gap-2 text-sm">
          <li>{villagers.length} aldeões</li>
          <li>{festivals.length} festivais</li>
          <li>{bundles.bundles.length} pacotes</li>
          <li>{items.length} itens</li>
        </ul>
        <p className="mt-2 text-xs text-soil-light">
          Versão {meta.gameVersion} · gerado em {new Date(meta.generatedAt).toLocaleDateString("pt-BR")}
        </p>
      </div>
    </section>
  );
}
