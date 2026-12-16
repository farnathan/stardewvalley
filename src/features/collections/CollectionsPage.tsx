import { itemName } from "../../components/ItemChip.tsx";
import { useState } from "react";
import { useSearchParams } from "react-router-dom";
import { GameIcon } from "../../components/GameIcon.tsx";
import { itemsById } from "../../data/index.ts";
import { collections as data } from "../../data/extra.ts";
import type { CollectionEntry } from "../../data/schema.ts";
import { toggleCollected } from "../../db/actions.ts";
import { useAppState } from "../../db/AppState.tsx";
import type { CollectionKind } from "../../db/db.ts";
import { isItemVisible } from "../../lib/spoilers.ts";

type Tab = "museu" | "enviados" | "cozinha" | "criacao";

const TABS: { id: Tab; label: string; kind: CollectionKind; scope: string; groups: { title?: string; list: CollectionEntry[] }[] }[] = [
  {
    id: "museu",
    label: "Museu",
    kind: "museum",
    scope: "da fazenda",
    groups: [
      { title: "Artefatos", list: data.museum.artifacts },
      { title: "Minerais", list: data.museum.minerals },
    ],
  },
  { id: "enviados", label: "Enviados", kind: "shipped", scope: "por jogador", groups: [{ list: data.shipped }] },
  { id: "cozinha", label: "Cozinha", kind: "cooked", scope: "por jogador", groups: [{ list: data.cooking }] },
  { id: "criacao", label: "Criação", kind: "crafted", scope: "por jogador", groups: [{ list: data.crafting }] },
];

export function CollectionsPage() {
  const [params, setParams] = useSearchParams();
  const tab = TABS.find((t) => t.id === params.get("aba")) ?? TABS[0];
  const { collected, activePlayer } = useAppState();
  const [missingOnly, setMissingOnly] = useState(false);
  const done = collected.get(tab.kind) ?? new Set<string>();
  const all = tab.groups.flatMap((g) => g.list);
  const count = all.filter((e) => done.has(e.key)).length;

  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-bold text-leaf-dark">Coleções</h1>
      <div role="tablist" aria-label="Coleção" className="grid grid-cols-4 gap-1 rounded-2xl bg-parchment p-1 ring-1 ring-soil/10">
        {TABS.map((t) => (
          <button
            key={t.id}
            type="button"
            role="tab"
            aria-selected={t.id === tab.id}
            onClick={() => setParams({ aba: t.id }, { replace: true })}
            className={`min-h-11 rounded-xl text-sm font-bold ${t.id === tab.id ? "bg-leaf text-cream shadow" : "text-soil"}`}
          >
            {t.label}
          </button>
        ))}
      </div>

      <div className="rounded-2xl bg-parchment p-4 ring-1 ring-soil/10">
        <div className="flex items-baseline justify-between gap-2">
          <p className="text-2xl font-extrabold text-bark">
            {count}/{all.length}
          </p>
          <p className="text-right text-xs text-soil-light">
            {tab.scope === "da fazenda" ? "Da fazenda (vale para todos)" : `De ${activePlayer?.name ?? "—"}`}
          </p>
        </div>
        <div className="mt-2 h-2 overflow-hidden rounded-full bg-soil/10" aria-hidden>
          <div className="h-full rounded-full bg-leaf" style={{ width: `${(count / all.length) * 100}%` }} />
        </div>
        <button
          type="button"
          aria-pressed={missingOnly}
          onClick={() => setMissingOnly(!missingOnly)}
          className={`mt-3 min-h-10 rounded-full px-4 text-sm font-semibold ring-1 ${missingOnly ? "bg-leaf text-cream ring-leaf" : "bg-cream text-soil ring-soil/15"}`}
        >
          Só o que falta
        </button>
      </div>

      {tab.groups.map((g) => (
        <section key={g.title ?? "lista"} aria-label={g.title ?? tab.label}>
          {g.title && <h2 className="mb-2 text-sm font-bold uppercase tracking-wide text-soil-light">{g.title}</h2>}
          <ul className="divide-y divide-soil/10 overflow-hidden rounded-2xl bg-parchment shadow-sm ring-1 ring-soil/10">
            {g.list
              .filter((e) => !missingOnly || !done.has(e.key))
              .map((e) => (
                <EntryRow key={e.key} entry={e} kind={tab.kind} done={done.has(e.key)} />
              ))}
          </ul>
        </section>
      ))}
    </div>
  );
}

function EntryRow({ entry, kind, done }: { entry: CollectionEntry; kind: CollectionKind; done: boolean }) {
  const { farm, activePlayer, spoilers } = useAppState();
  const item = entry.itemId ? itemsById.get(entry.itemId) : undefined;
  const locked = !done && item !== undefined && !isItemVisible(spoilers, item);
  return (
    <li>
      <button
        type="button"
        role="checkbox"
        aria-checked={done}
        onClick={() => void toggleCollected(farm.id, activePlayer?.id ?? null, kind, entry.key)}
        className="flex min-h-12 w-full items-center gap-3 px-4 py-2 text-left active:bg-cream"
      >
        <span
          aria-hidden
          className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border-2 font-bold ${done ? "border-leaf bg-leaf text-cream" : "border-soil/30 bg-cream"}`}
        >
          {done && "✓"}
        </span>
        {!locked && <GameIcon src={entry.image} size={28} className={done ? "opacity-50" : ""} />}
        <span className={`min-w-0 ${done ? "text-soil-light" : "text-bark"}`} title={entry.nameEn}>
          {locked ? "🔒 De uma área ainda não liberada" : itemName(entry)}
        </span>
      </button>
    </li>
  );
}
