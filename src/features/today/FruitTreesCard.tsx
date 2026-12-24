import { useLiveQuery } from "dexie-react-hooks";
import { useState } from "react";
import { Card } from "../../components/Card.tsx";
import { ConfirmDialog } from "../../components/ConfirmDialog.tsx";
import { GameIcon } from "../../components/GameIcon.tsx";
import { itemName } from "../../components/ItemChip.tsx";
import { fruitTreeById, fruitTreesData } from "../../data/fruitTrees.ts";
import { itemsById } from "../../data/index.ts";
import { useAppState } from "../../db/AppState.tsx";
import { addFruitTree, deleteFruitTree } from "../../db/actions.ts";
import { db, type FruitTreePlanting } from "../../db/db.ts";
import { formatDay, fromIndex, relativeDays, SEASON_LABEL, toIndex } from "../../lib/calendar.ts";
import { daysToGrow, QUALITY_LABEL, treeStatus, type SaplingQuality } from "../../lib/fruitTrees.ts";
import { isAreaVisible } from "../../lib/spoilers.ts";

const QUALITIES: SaplingQuality[] = [0, 1, 2, 4];
const chip = (on: boolean) =>
  `min-h-10 rounded-full px-3 text-sm font-semibold ring-1 ${on ? "bg-leaf text-cream ring-leaf" : "bg-cream text-soil ring-soil/15"}`;

const treeName = (treeId: string) => {
  const t = fruitTreeById.get(treeId);
  const fruit = t ? itemsById.get(t.fruitItemId) : undefined;
  return { t, fruit, name: fruit ? itemName(fruit) : treeId };
};

/** Árvores frutíferas plantadas: quanto falta para crescer e quais dão fruta hoje. */
export function FruitTreesCard() {
  const { farm } = useAppState();
  const today = toIndex(farm.date);
  const list = useLiveQuery(() => db.fruitTrees.where("farmId").equals(farm.id).sortBy("plantedDay"), [farm.id]) ?? [];
  const [adding, setAdding] = useState(false);
  const [pendingDelete, setPendingDelete] = useState<FruitTreePlanting | null>(null);

  return (
    <Card title="Árvores frutíferas">
      {list.length > 0 && (
        <ul className="mb-2 space-y-1.5" data-testid="fruit-trees">
          {list.map((p) => {
            const { t, fruit, name } = treeName(p.treeId);
            if (!t) return null;
            const s = treeStatus(fruitTreesData, t, p, today);
            return (
              <li key={p.id} className="flex items-center gap-2">
                <GameIcon src={fruit?.image} size={24} />
                <span className="min-w-0 flex-1 leading-tight">
                  <span className="font-semibold text-bark">
                    {p.count > 1 ? `${p.count}× ` : ""}
                    {name}
                  </span>
                  <span
                    className={`block text-sm ${s.kind === "fruiting" ? "font-bold text-leaf-dark" : s.kind === "growing" && s.daysLeft <= 1 ? "font-bold text-berry" : "text-soil"}`}
                  >
                    {s.kind === "growing"
                      ? `cresce ${relativeDays(s.daysLeft)} (${formatDay(fromIndex(s.readyDay))})`
                      : s.kind === "fruiting"
                        ? "dando fruta"
                        : `cresceu; fruta no ${SEASON_LABEL[s.season].toLowerCase()}`}
                  </span>
                  <span className="block text-xs text-soil-light">
                    {p.greenhouse ? "na estufa" : "fora da estufa"} · muda {QUALITY_LABEL[p.quality]}
                  </span>
                </span>
                <button
                  type="button"
                  aria-label={`Apagar ${name}`}
                  onClick={() => setPendingDelete(p)}
                  className="flex h-10 w-8 shrink-0 items-center justify-center text-soil-light"
                >
                  ✕
                </button>
              </li>
            );
          })}
        </ul>
      )}
      {adding ? (
        <AddTree onDone={() => setAdding(false)} />
      ) : (
        <button type="button" onClick={() => setAdding(true)} className="min-h-11 text-sm font-semibold text-leaf underline">
          {list.length ? "Plantei outra muda hoje" : "Plantei uma muda hoje"}
        </button>
      )}
      <ConfirmDialog
        open={pendingDelete !== null}
        title={`Apagar ${pendingDelete ? treeName(pendingDelete.treeId).name : ""}?`}
        confirmLabel="Apagar"
        tone="danger"
        onCancel={() => setPendingDelete(null)}
        onConfirm={() => {
          if (pendingDelete) void deleteFruitTree(pendingDelete.id);
          setPendingDelete(null);
        }}
      />
    </Card>
  );
}

function AddTree({ onDone }: { onDone: () => void }) {
  const { farm, spoilers } = useAppState();
  const trees = fruitTreesData.trees.filter((t) => !t.area || isAreaVisible(spoilers, t.area));
  const [treeId, setTreeId] = useState(trees[0]?.id ?? "");
  const [quality, setQuality] = useState<SaplingQuality>(0);
  const [count, setCount] = useState(1);
  const [greenhouse, setGreenhouse] = useState(false);
  return (
    <div className="space-y-2 rounded-xl bg-cream/60 p-2 ring-1 ring-soil/10" role="group" aria-label="Registrar muda">
      <label className="flex items-center gap-2 text-sm font-semibold text-soil">
        Muda
        <select aria-label="Muda" className="min-h-11 flex-1 rounded-xl bg-cream px-2 ring-1 ring-soil/20" value={treeId} onChange={(e) => setTreeId(e.target.value)}>
          {trees.map((t) => {
            const sapling = itemsById.get(t.saplingItemId);
            return (
              <option key={t.id} value={t.id}>
                {sapling ? itemName(sapling) : t.id} ({SEASON_LABEL[t.season]})
              </option>
            );
          })}
        </select>
      </label>
      <div role="radiogroup" aria-label="Qualidade da muda" className="flex flex-wrap gap-1.5">
        {QUALITIES.map((q) => (
          <button key={q} type="button" role="radio" aria-checked={quality === q} onClick={() => setQuality(q)} className={chip(quality === q)}>
            {QUALITY_LABEL[q]} · {daysToGrow(fruitTreesData, q)} dias
          </button>
        ))}
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <div className="flex items-center gap-1" role="group" aria-label="Quantas mudas">
          <button type="button" aria-label="Menos mudas" disabled={count <= 1} onClick={() => setCount(count - 1)} className={chip(false)}>
            −
          </button>
          <span className="min-w-8 text-center font-bold text-bark">{count}</span>
          <button type="button" aria-label="Mais mudas" onClick={() => setCount(Math.min(99, count + 1))} className={chip(false)}>
            +
          </button>
        </div>
        <button type="button" role="switch" aria-checked={greenhouse} onClick={() => setGreenhouse(!greenhouse)} className={chip(greenhouse)}>
          {greenhouse ? "✓ " : ""}Na estufa
        </button>
      </div>
      <div className="flex gap-2">
        <button
          type="button"
          className="min-h-11 flex-1 rounded-xl bg-leaf font-bold text-cream active:scale-95"
          onClick={() => void addFruitTree(farm.id, { treeId, quality, count, greenhouse }).then(onDone)}
        >
          Registrar
        </button>
        <button type="button" onClick={onDone} className="min-h-11 rounded-xl px-3 font-semibold text-soil ring-1 ring-soil/20">
          Cancelar
        </button>
      </div>
      <p className="text-xs text-soil-light">
        Precisa de 3×3 livre em volta enquanto cresce. Na estufa dá fruta o ano todo; fora, só na estação.
      </p>
    </div>
  );
}
