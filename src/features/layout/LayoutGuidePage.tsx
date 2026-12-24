import { useLiveQuery } from "dexie-react-hooks";
import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { ConfirmDialog } from "../../components/ConfirmDialog.tsx";
import { GameIcon } from "../../components/GameIcon.tsx";
import { itemName } from "../../components/ItemChip.tsx";
import { SwitchRow } from "../../components/Controls.tsx";
import { crops, itemsById } from "../../data/index.ts";
import { layouts } from "../../data/layouts.ts";
import type { Crop, Layouts, Shape } from "../../data/schema.ts";
import { useAppState } from "../../db/AppState.tsx";
import { deleteLayoutArea, saveLayoutArea } from "../../db/actions.ts";
import { db, type LayoutArea } from "../../db/db.ts";
import { greenhouseProfit, NO_BOOST } from "../../lib/crops.ts";
import { isCropVisible, isNozzleVisible } from "../../lib/spoilers.ts";
import type { SprinklerWorkerRequest, SprinklerWorkerResponse } from "../../lib/sprinklerWorker.ts";
import {
  buildGreenhouseGrid,
  buildGrid,
  greenhouseTrees,
  sprinklersBlockingTrees,
  covers,
  optimize,
  placeScarecrows,
  scarecrowTiles,
  tilesWatered,
  type Area,
  type Cell,
  type SprinklerLayout,
} from "../../lib/sprinklers.ts";

type Sprinkler = Layouts["sprinklers"][number];
type Tab = "tiers" | "greenhouse" | "area";

const chip = (on: boolean) =>
  `flex min-h-11 items-center justify-center gap-1.5 rounded-xl px-2 text-sm font-bold ring-1 ${on ? "bg-leaf text-cream ring-leaf" : "bg-parchment text-soil ring-soil/15"}`;
const card = "space-y-3 rounded-2xl bg-parchment p-4 ring-1 ring-soil/10";
const sprinklersLabel = (n: number) => `${n} aspersor${n === 1 ? "" : "es"}`;
const name = (s: { namePt: string | null; nameEn: string }) => s.namePt ?? s.nameEn;
const shapeOf = (s: Sprinkler, nozzle: boolean): Shape => (nozzle ? s.nozzleShape : s.shape);
const shapeLabel = (shape: Shape) =>
  shape.kind === "plus" ? "em cruz" : `${2 * shape.radius + 1}×${2 * shape.radius + 1}`;

/** Nível de Cultivo do jogador ativo (0 quando não marcado em Perfeição). */
function useFarmingLevel(): number {
  const { quantities } = useAppState();
  return quantities.get("playerStat|skill:farming") ?? 0;
}

const canCraft = (s: Sprinkler, level: number) => s.farmingLevel === null || level >= s.farmingLevel;

export function LayoutGuidePage() {
  const { spoilers } = useAppState();
  const level = useFarmingLevel();
  const [tab, setTab] = useState<Tab>("greenhouse");
  // começa no melhor aspersor que o jogador ativo já sabe fazer
  const [tier, setTier] = useState<Sprinkler["id"]>(
    () => (level > 0 ? [...layouts.sprinklers].reverse().find((s) => canCraft(s, level))?.id : undefined) ?? "quality",
  );
  const nozzleVisible = isNozzleVisible(spoilers);
  const [nozzleOn, setNozzle] = useState(false);
  const nozzle = nozzleVisible && nozzleOn;
  const sprinkler = layouts.sprinklers.find((s) => s.id === tier)!;

  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-bold text-leaf-dark">Guia de layout</h1>

      <div role="tablist" aria-label="Seção do guia" className="grid grid-cols-3 gap-1 rounded-2xl bg-parchment p-1 ring-1 ring-soil/10">
        {(
          [
            ["tiers", "Aspersores"],
            ["greenhouse", "Estufa"],
            ["area", "Minha área"],
          ] as const
        ).map(([id, label]) => (
          <button
            key={id}
            type="button"
            role="tab"
            aria-selected={tab === id}
            onClick={() => setTab(id)}
            className={`min-h-11 rounded-xl text-sm font-bold ${tab === id ? "bg-leaf text-cream shadow" : "text-soil"}`}
          >
            {label}
          </button>
        ))}
      </div>

      {tab !== "tiers" && (
        <section className={card} aria-label="Aspersor">
          <div className="grid grid-cols-3 gap-1.5" role="radiogroup" aria-label="Tipo de aspersor">
            {layouts.sprinklers.map((s) => (
              <button key={s.id} type="button" role="radio" aria-checked={tier === s.id} className={chip(tier === s.id)} onClick={() => setTier(s.id)}>
                <GameIcon src={s.image} size={20} />
                <span className="leading-tight">
                  {name(s)}
                  {level > 0 && !canCraft(s, level) && <span className="block text-[0.7rem] font-semibold opacity-90">Cultivo {s.farmingLevel}</span>}
                </span>
              </button>
            ))}
          </div>
          {nozzleVisible && (
            <SwitchRow
              on={nozzleOn}
              onClick={() => setNozzle(!nozzleOn)}
              label={`Com ${layouts.nozzle.namePt ?? "bico de pressão"}`}
              hint={`Alcance ${shapeLabel(sprinkler.shape)} → ${shapeLabel(sprinkler.nozzleShape)}`}
            />
          )}
        </section>
      )}

      {tab === "tiers" && <TiersTab nozzleVisible={nozzleVisible} />}
      {tab === "greenhouse" && <GreenhouseTab sprinkler={sprinkler} nozzle={nozzle} />}
      {tab === "area" && (
        <AreaTab
          sprinkler={sprinkler}
          nozzle={nozzle}
          onLoad={(a) => {
            setTier(a.sprinklerId);
            setNozzle(a.nozzle);
          }}
        />
      )}
    </div>
  );
}

const layoutCache = new Map<string, SprinklerLayout>();
let worker: Worker | null = null;
let nextRequestId = 1;
const pendingRequests = new Map<number, (layout: SprinklerLayout) => void>();

function getWorker(): Worker | null {
  if (typeof Worker === "undefined") return null;
  if (!worker) {
    try {
      worker = new Worker(new URL("../../lib/sprinklerWorker.ts", import.meta.url), { type: "module" });
      worker.onmessage = (e: MessageEvent<SprinklerWorkerResponse>) => {
        const resolve = pendingRequests.get(e.data.id);
        pendingRequests.delete(e.data.id);
        resolve?.(e.data.layout);
      };
      worker.onerror = () => {
        // se falhar ao iniciar o worker, cai para o cálculo síncrono nas próximas chamadas
        worker?.terminate();
        worker = null;
      };
    } catch {
      return null;
    }
  }
  return worker;
}

/** Calcula fora da thread principal (Web Worker) e guarda em cache para trocas instantâneas. */
function useLayout(shape: Shape, area: Area): SprinklerLayout | null {
  const key = `${shape.kind}${shape.radius}|${area.width}x${area.height}|${area.border}`;
  const [result, setResult] = useState<{ key: string; layout: SprinklerLayout } | null>(() => {
    const cached = layoutCache.get(key);
    return cached ? { key, layout: cached } : null;
  });
  useEffect(() => {
    const cached = layoutCache.get(key);
    if (cached) {
      setResult({ key, layout: cached });
      return;
    }
    let cancelled = false;
    let reqId: number | null = null;
    const t = setTimeout(() => {
      const w = getWorker();
      if (w) {
        reqId = nextRequestId++;
        pendingRequests.set(reqId, (layout) => {
          layoutCache.set(key, layout);
          if (!cancelled) setResult({ key, layout });
        });
        w.postMessage({ id: reqId, shape, area } satisfies SprinklerWorkerRequest);
      } else {
        const layout = optimize(shape, area);
        layoutCache.set(key, layout);
        if (!cancelled) setResult({ key, layout });
      }
    }, 30);
    return () => {
      cancelled = true;
      clearTimeout(t);
      if (reqId !== null) pendingRequests.delete(reqId);
    };
    // a chave resume shape e area
  }, [key]);
  return result?.key === key ? result.layout : null;
}

// ---- aba Aspersores

function TiersTab({ nozzleVisible }: { nozzleVisible: boolean }) {
  const level = useFarmingLevel();
  return (
    <div className="space-y-3">
      {level === 0 && (
        <p className="text-sm text-soil-light">
          Marque o nível de Cultivo em{" "}
          <Link to="/perfeicao" className="font-semibold text-leaf underline">
            Perfeição
          </Link>{" "}
          para ver quais aspersores você já sabe fazer.
        </p>
      )}
      {layouts.sprinklers.map((s) => (
        <SprinklerCard key={s.id} s={s} nozzleVisible={nozzleVisible} />
      ))}
      <section className={card} aria-label="Espantalhos">
        <h2 className="font-bold text-bark">Espantalhos</h2>
        <ul className="space-y-2">
          {layouts.scarecrows.map((c) => (
            <li key={c.id} className="flex items-center gap-2 text-sm text-soil">
              <GameIcon src={c.image} size={28} />
              <span>
                <strong className="text-bark">{name(c)}</strong>: alcance {c.radius} tiles, protege {scarecrowTiles(c.radius)} tiles
              </span>
            </li>
          ))}
        </ul>
        <p className="text-xs text-soil-light">Na estufa não precisa de espantalho.</p>
      </section>
    </div>
  );
}

function SprinklerCard({ s, nozzleVisible }: { s: Sprinkler; nozzleVisible: boolean }) {
  const { activePlayer } = useAppState();
  const level = useFarmingLevel();
  const base = tilesWatered(s.shape);
  const withNozzle = tilesWatered(s.nozzleShape);
  const bars = s.ingredients.reduce((n, i) => n + i.quantity, 0);
  return (
    <section className={card} aria-label={name(s)}>
      <div className="flex items-start gap-3">
        <GameIcon src={s.image} size={36} />
        <div className="min-w-0 flex-1">
          <h2 className="font-bold text-bark">{name(s)}</h2>
          <p className="text-sm text-soil">
            Molha <strong>{base}</strong> tiles ({shapeLabel(s.shape)})
            {nozzleVisible && (
              <>
                {" "}
                · com bico: <strong>{withNozzle}</strong> ({shapeLabel(s.nozzleShape)})
              </>
            )}
          </p>
          {s.farmingLevel !== null && (
            <p className="text-xs text-soil-light">
              Receita: Cultivo nível {s.farmingLevel}
              {level > 0 &&
                (canCraft(s, level) ? (
                  <span className="ml-1 font-semibold text-leaf">· {activePlayer?.name ?? "você"} já pode fazer</span>
                ) : (
                  <span className="ml-1 font-semibold text-berry">· {s.farmingLevel - level === 1 ? "falta 1 nível" : `faltam ${s.farmingLevel - level} níveis`}</span>
                ))}
            </p>
          )}
        </div>
        <CoverageMini shape={s.shape} />
      </div>
      <ul className="flex flex-wrap gap-1.5" aria-label="Ingredientes">
        {s.ingredients.map((i) => {
          const item = itemsById.get(i.itemId);
          return (
            <li key={i.itemId} className="inline-flex items-center gap-1 rounded-full border border-soil/15 bg-cream px-2.5 py-1 text-sm text-soil">
              <GameIcon src={item?.image} size={18} />
              {i.quantity}× {item ? itemName(item) : i.itemId}
            </li>
          );
        })}
      </ul>
      <p className="text-xs text-soil-light">
        {(base / bars).toFixed(1)} tiles molhados por ingrediente gasto
      </p>
    </section>
  );
}

/** Desenho pequeno do alcance (o aspersor no meio). */
function CoverageMini({ shape }: { shape: Shape }) {
  const r = Math.max(shape.radius, 1) + 1;
  const n = 2 * r + 1;
  return (
    <div className="grid shrink-0 gap-px rounded bg-soil/10 p-px" style={{ gridTemplateColumns: `repeat(${n}, 6px)` }} aria-hidden>
      {Array.from({ length: n * n }, (_, k) => {
        const dx = (k % n) - r;
        const dy = Math.floor(k / n) - r;
        const cls = dx === 0 && dy === 0 ? "bg-winter" : covers(shape, dx, dy) ? "bg-leaf-light" : "bg-cream";
        return <span key={k} className={`h-1.5 w-1.5 ${cls}`} />;
      })}
    </div>
  );
}

// ---- aba Estufa

function GreenhouseTab({ sprinkler, nozzle }: { sprinkler: Sprinkler; nozzle: boolean }) {
  const { spoilers, settings } = useAppState();
  const gh = layouts.greenhouse;
  const [withTrees, setWithTrees] = useState(true);
  const trees = useMemo(() => greenhouseTrees(gh, gh.trees), [gh]);
  const area: Area = { width: gh.width, height: gh.height, border: true };
  const shape = shapeOf(sprinkler, nozzle);
  const layout = useLayout(shape, area);
  const ref = gh.reference.find((r) => r.sprinklerId === sprinkler.id && r.nozzle === nozzle);
  const onBorder = layout ? layout.sprinklers.filter((p) => p.x < 0 || p.y < 0 || p.x >= area.width || p.y >= area.height).length : 0;

  const best = useMemo(
    () =>
      crops
        .filter((c) => isCropVisible(spoilers, c))
        .map((c) => ({ crop: c, r: greenhouseProfit(c, NO_BOOST) }))
        .filter((x): x is { crop: Crop; r: NonNullable<ReturnType<typeof greenhouseProfit>> } => !!x.r && x.r.profit > 0)
        .sort((a, b) => b.r.perDay - a.r.perDay)
        .slice(0, 6),
    [spoilers],
  );

  return (
    <div className="space-y-3">
      <section className={card} aria-label="Layout da estufa">
        <h2 className="font-bold text-bark">
          Estufa {gh.width}×{gh.height} com {name(sprinkler)}
          {nozzle ? " + bico" : ""}
        </h2>
        {layout ? (
          <>
            <p className="text-lg text-soil" data-testid="greenhouse-result">
              <strong className="text-leaf-dark">{layout.plants} plantas</strong> com {sprinklersLabel(layout.sprinklers.length)}
              {onBorder > 0 && <span className="text-sm"> ({onBorder} na borda de madeira)</span>}
            </p>
            <SwitchRow
              on={withTrees}
              onClick={() => setWithTrees(!withTrees)}
              label="Árvores frutíferas na volta"
              hint={`Na faixa entre a borda e as paredes; cabem ${trees.length}`}
            />
            <LayoutGrid
              cells={withTrees ? buildGreenhouseGrid(shape, area, layout, trees, gh.trees) : buildGrid(shape, area, layout)}
              label={withTrees ? `, ${trees.length} árvores frutíferas` : ""}
            />
            <Legend border trees={withTrees} blocked={withTrees && sprinklersBlockingTrees(layout.sprinklers, trees, gh.trees.clearance).length > 0} />
            {ref && (
              <p className="text-xs text-soil-light">
                Referência da wiki: {ref.plants} plantas com {ref.sprinklers} aspersores.
              </p>
            )}
            {layout.dry > 0 && <p className="text-xs text-soil-light">{layout.dry} tiles sem aspersor: regar com o regador.</p>}
          </>
        ) : (
          <p className="text-sm text-soil-light">Calculando…</p>
        )}
      </section>

      {layout && withTrees && (
        <TreesCard
          trees={trees.length}
          blocking={sprinklersBlockingTrees(layout.sprinklers, trees, gh.trees.clearance).length}
          showImages={settings.showImages !== false}
        />
      )}

      <section className={card} aria-label="Melhores cultivos na estufa">
        <h2 className="font-bold text-bark">O que plantar na estufa</h2>
        <p className="text-xs text-soil-light">
          Lucro por canteiro em 112 dias (um ano), preço base sem fertilizante
          {layout ? `; total com ${layout.plants} plantas` : ""}.
        </p>
        <ol className="space-y-2">
          {best.map(({ crop, r }, i) => {
            const item = itemsById.get(crop.harvestItemId);
            return (
              <li key={crop.id} className="flex items-center justify-between gap-2 text-sm">
                <span className="flex min-w-0 items-center gap-2">
                  <span className="w-4 text-right font-bold text-soil-light">{i + 1}</span>
                  <GameIcon src={item?.image} size={24} />
                  <span className="min-w-0 font-semibold leading-tight text-bark">{item ? itemName(item) : crop.id}</span>
                </span>
                <span className="shrink-0 text-right">
                  <span className="font-bold text-leaf-dark">{r.perDay.toFixed(1)}g/dia</span>
                  {layout && (
                    <span className="block text-xs text-soil-light">
                      {Math.round(r.profit * layout.plants).toLocaleString("pt-BR")}g/ano
                      {!r.knownPrices && " · semente sem preço"}
                    </span>
                  )}
                </span>
              </li>
            );
          })}
        </ol>
      </section>
    </div>
  );
}

/** Regras das árvores frutíferas na estufa (wiki, Greenhouse e Fruit Trees). */
function TreesCard({ trees, blocking, showImages }: { trees: number; blocking: number; showImages: boolean }) {
  const t = layouts.greenhouse.trees;
  return (
    <section className={card} aria-label="Árvores frutíferas na estufa">
      <h2 className="font-bold text-bark">Árvores frutíferas na estufa</h2>
      <p className="text-soil" data-testid="greenhouse-trees">
        Cabem <strong className="text-leaf-dark">{trees} árvores</strong> na faixa de {t.region} tiles entre a borda de madeira e as paredes
        {t.reference ? ` (a wiki mostra ${t.reference})` : ""}. Dão fruta o ano todo, como os cultivos.
      </p>
      <ul className="list-disc space-y-1 pl-5 text-sm text-soil">
        <li>Deixe {t.gap} tiles livres entre uma árvore e outra; nos cantos não dá para plantar.</li>
        <li>
          Em cima, a fileira encostada na parede tem o cocho e as decorações: as árvores vão na fileira de dentro. Dos lados e embaixo,
          encostadas na parede; embaixo, deixe livre a frente da porta.
        </li>
        <li>
          A parede e a borda não atrapalham. Mas, enquanto a muda cresce ({t.growDays} dias), precisa de {t.clearance} tile livre em volta:
          nada de aspersor na borda ao lado dela.
        </li>
      </ul>
      {blocking > 0 ? (
        <p className="rounded-lg bg-wheat/40 p-2 text-sm font-semibold text-bark" data-testid="trees-blocked">
          {blocking === 1 ? "1 aspersor da borda fica" : `${blocking} aspersores da borda ficam`} ao lado das árvores de cima: plante as árvores
          primeiro e ponha {blocking === 1 ? "esse aspersor" : "esses aspersores"} só depois que elas crescerem.
        </p>
      ) : (
        <p className="text-sm text-leaf-dark">Nenhum aspersor deste layout atrapalha as árvores enquanto crescem.</p>
      )}
      {t.referenceImage && showImages && (
        <details className="text-sm">
          <summary className="min-h-10 cursor-pointer py-2 font-semibold text-leaf">Ver a estufa com {t.reference} árvores (imagem da wiki)</summary>
          <img src={t.referenceImage} alt={`Estufa com ${t.reference} árvores frutíferas, da Stardew Valley Wiki`} loading="lazy" className="mx-auto w-full max-w-sm rounded-lg" />
        </details>
      )}
    </section>
  );
}

// ---- aba Minha área

function AreaTab({ sprinkler, nozzle, onLoad }: { sprinkler: Sprinkler; nozzle: boolean; onLoad: (a: LayoutArea) => void }) {
  const { farm } = useAppState();
  const [areaName, setAreaName] = useState("");
  const [saved, setSaved] = useState(false);
  const [width, setWidth] = useState(9);
  const [height, setHeight] = useState(9);
  const [widthText, setWidthText] = useState("9");
  const [heightText, setHeightText] = useState("9");
  const [border, setBorder] = useState(false);
  const [crowId, setCrowId] = useState<string>("none");
  const area: Area = { width, height, border };
  const shape = shapeOf(sprinkler, nozzle);
  const layout = useLayout(shape, area);
  const crow = layouts.scarecrows.find((c) => c.id === crowId);
  const crows = layout && crow ? placeScarecrows(crow.radius, area, layout.sprinklers) : [];
  const cells = layout ? buildGrid(shape, area, layout, crows) : [];
  const plants = cells.flat().filter((c) => c === "plant").length;
  const n = layout?.sprinklers.length ?? 0;
  const clampSize = (v: string, fallback: number) => {
    const trimmed = v.trim();
    if (!trimmed) return fallback;
    const parsed = Number(trimmed);
    if (!Number.isFinite(parsed)) return fallback;
    return Math.max(1, Math.min(60, Math.round(parsed)));
  };

  return (
    <div className="space-y-3">
      <section className={card} aria-label="Tamanho da área">
        <div className="grid grid-cols-2 gap-3">
          <label className="text-sm font-semibold text-soil">
            Largura
            <input
              type="number"
              inputMode="numeric"
              min={1}
              max={60}
              value={widthText}
              onChange={(e) => {
                const raw = e.target.value;
                setWidthText(raw);
                if (raw.trim() !== "") setWidth(clampSize(raw, width));
              }}
              onBlur={() => {
                const clamped = clampSize(widthText, width);
                setWidth(clamped);
                setWidthText(String(clamped));
              }}
              className="mt-1 block min-h-11 w-full rounded-xl bg-cream px-3 text-lg ring-1 ring-soil/20"
            />
          </label>
          <label className="text-sm font-semibold text-soil">
            Altura
            <input
              type="number"
              inputMode="numeric"
              min={1}
              max={60}
              value={heightText}
              onChange={(e) => {
                const raw = e.target.value;
                setHeightText(raw);
                if (raw.trim() !== "") setHeight(clampSize(raw, height));
              }}
              onBlur={() => {
                const clamped = clampSize(heightText, height);
                setHeight(clamped);
                setHeightText(String(clamped));
              }}
              className="mt-1 block min-h-11 w-full rounded-xl bg-cream px-3 text-lg ring-1 ring-soil/20"
            />
          </label>
        </div>
        <SwitchRow on={border} onClick={() => setBorder(!border)} label="Aspersores também na volta" hint="Uma faixa de 1 tile em volta, sem plantar" />
        <div className="flex flex-wrap gap-1.5" role="radiogroup" aria-label="Espantalho">
          {[{ id: "none", label: "Sem espantalho", image: null as string | null }, ...layouts.scarecrows.map((c) => ({ id: c.id, label: name(c), image: c.image }))].map((c) => (
            <button key={c.id} type="button" role="radio" aria-checked={crowId === c.id} className={chip(crowId === c.id)} onClick={() => setCrowId(c.id)}>
              <GameIcon src={c.image} size={18} />
              {c.label}
            </button>
          ))}
        </div>
      </section>

      <section className={card} aria-label="Resultado">
        {layout ? (
          <>
            <p className="text-lg text-soil" data-testid="area-result">
              <strong className="text-leaf-dark">{plants} plantas</strong> com {sprinklersLabel(n)}
              {crows.length > 0 && ` e ${crows.length} espantalho${crows.length > 1 ? "s" : ""}`}
            </p>
            <LayoutGrid cells={cells} />
            <Legend border={border} scarecrow={crows.length > 0} />
            {layout.dry > 0 && <p className="text-xs text-soil-light">{layout.dry} tiles sem aspersor: regar com o regador ou usar de caminho.</p>}
            {n > 0 && (
              <div>
                <h3 className="text-sm font-bold text-bark">Material</h3>
                <ul className="mt-1 flex flex-wrap gap-1.5">
                  {sprinkler.ingredients.map((i) => {
                    const item = itemsById.get(i.itemId);
                    return (
                      <li key={i.itemId} className="inline-flex items-center gap-1 rounded-full border border-soil/15 bg-cream px-2.5 py-1 text-sm text-soil">
                        <GameIcon src={item?.image} size={18} />
                        {i.quantity * n}× {item ? itemName(item) : i.itemId}
                      </li>
                    );
                  })}
                  {nozzle && (
                    <li className="inline-flex items-center gap-1 rounded-full border border-soil/15 bg-cream px-2.5 py-1 text-sm text-soil">
                      <GameIcon src={layouts.nozzle.image} size={18} />
                      {n}× {layouts.nozzle.namePt ?? "Bico de pressão"}
                    </li>
                  )}
                </ul>
              </div>
            )}
          </>
        ) : (
          <p className="text-sm text-soil-light">Calculando…</p>
        )}
      </section>
      <section className={card} aria-label="Áreas salvas">
        <h2 className="font-bold text-bark">Áreas salvas</h2>
        <form
          className="flex gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            if (!layout) return;
            void saveLayoutArea(farm.id, {
              name: areaName,
              width,
              height,
              border,
              sprinklerId: sprinkler.id,
              nozzle,
              scarecrowId: crow?.id ?? null,
              sprinklers: n,
              plants,
              scarecrows: crows.length,
            });
            setAreaName("");
            setSaved(true);
          }}
        >
          <input
            aria-label="Nome da área"
            placeholder={`Ex.: Campo norte (${width}×${height})`}
            value={areaName}
            maxLength={40}
            onChange={(e) => {
              setAreaName(e.target.value);
              setSaved(false);
            }}
            className="min-h-11 min-w-0 flex-1 rounded-xl bg-cream px-3 ring-1 ring-soil/20"
          />
          <button type="submit" disabled={!layout} className="min-h-11 shrink-0 rounded-xl bg-leaf px-3 text-sm font-bold text-cream disabled:opacity-40">
            Salvar
          </button>
        </form>
        {saved && (
          <p className="text-sm font-semibold text-leaf" role="status">
            ✓ Área salva
          </p>
        )}
        <SavedAreas
          onLoad={(a) => {
            setWidth(a.width);
            setHeight(a.height);
            setWidthText(String(a.width));
            setHeightText(String(a.height));
            setBorder(a.border);
            setCrowId(a.scarecrowId ?? "none");
            onLoad(a);
          }}
        />
      </section>

      <p className="text-xs text-soil-light">
        Busca automática: mais plantas primeiro e, empatando, menos aspersores. Pode existir arranjo igual ou melhor.
      </p>
    </div>
  );
}

// ---- mapa

const CELL_CLASS: Record<Cell, string> = {
  plant: "bg-leaf-light",
  sprinkler: "bg-winter",
  borderSprinkler: "bg-winter",
  dry: "bg-wheat/60",
  scarecrow: "bg-berry",
  border: "bg-soil/25",
  floor: "bg-wheat/25",
  tree: "bg-leaf-dark",
  blockedSprinkler: "bg-berry",
};

function LayoutGrid({ cells, label = "" }: { cells: Cell[][]; label?: string }) {
  const cols = cells[0]?.length ?? 0;
  return (
    <div
      className="mx-auto grid w-full max-w-md gap-px rounded-lg bg-soil/20 p-px"
      style={{ gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))` }}
      role="img"
      aria-label={`Mapa com ${cells.flat().filter((c) => c === "sprinkler" || c === "borderSprinkler" || c === "blockedSprinkler").length} aspersores${label}`}
    >
      {cells.flat().map((c, k) => (
        <span key={k} className={`aspect-square ${CELL_CLASS[c]} ${c === "borderSprinkler" || c === "blockedSprinkler" || c === "tree" ? "rounded-full" : ""}`} />
      ))}
    </div>
  );
}

function Legend({ border = false, scarecrow = false, trees = false, blocked = false }: { border?: boolean; scarecrow?: boolean; trees?: boolean; blocked?: boolean }) {
  const items: [string, string][] = [
    ["bg-winter", "aspersor"],
    ["bg-leaf-light", "planta"],
    ["bg-wheat/60", "sem água"],
  ];
  if (scarecrow) items.push(["bg-berry", "espantalho"]);
  if (border) items.push(["bg-soil/25", "borda"]);
  if (trees) items.push(["bg-leaf-dark", "árvore"], ["bg-wheat/25", "chão"]);
  if (blocked) items.push(["bg-berry", "aspersor depois das árvores"]);
  return (
    <ul className="flex flex-wrap justify-center gap-x-3 gap-y-1 text-xs text-soil">
      {items.map(([cls, label]) => (
        <li key={label} className="inline-flex items-center gap-1">
          <span className={`h-3 w-3 rounded-sm ${cls}`} />
          {label}
        </li>
      ))}
    </ul>
  );
}

/** Áreas salvas da fazenda: tocar carrega; total de material de todas. */
function SavedAreas({ onLoad }: { onLoad: (a: LayoutArea) => void }) {
  const { farm } = useAppState();
  const [pendingDelete, setPendingDelete] = useState<LayoutArea | null>(null);
  const areas = useLiveQuery(() => db.layoutAreas.where("farmId").equals(farm.id).sortBy("createdAt"), [farm.id]);
  if (!areas?.length) return <p className="text-sm text-soil-light">Nenhuma área salva ainda.</p>;
  const bars = new Map<string, number>();
  let nozzles = 0;
  let crows = 0;
  for (const a of areas) {
    const s = layouts.sprinklers.find((x) => x.id === a.sprinklerId);
    for (const i of s?.ingredients ?? []) bars.set(i.itemId, (bars.get(i.itemId) ?? 0) + i.quantity * a.sprinklers);
    if (a.nozzle) nozzles += a.sprinklers;
    crows += a.scarecrows;
  }
  return (
    <>
      <ul className="divide-y divide-soil/10" aria-label="Lista de áreas salvas">
        {areas.map((a) => {
          const s = layouts.sprinklers.find((x) => x.id === a.sprinklerId);
          return (
            <li key={a.id} className="flex items-center gap-2 py-2">
              <button type="button" className="flex min-h-11 min-w-0 flex-1 items-center gap-2 text-left" onClick={() => onLoad(a)}>
                <GameIcon src={s?.image} size={24} />
                <span className="min-w-0">
                  <span className="block font-semibold text-bark">{a.name}</span>
                  <span className="block text-xs text-soil-light">
                    {a.width}×{a.height} · {a.plants} plantas · {sprinklersLabel(a.sprinklers)}
                    {a.nozzle ? " com bico" : ""}
                    {a.scarecrows ? ` · ${a.scarecrows} espantalho${a.scarecrows > 1 ? "s" : ""}` : ""}
                  </span>
                </span>
              </button>
              <button
                type="button"
                aria-label={`Apagar ${a.name}`}
                className="flex h-11 w-9 shrink-0 items-center justify-center rounded-lg text-soil-light"
                onClick={() => setPendingDelete(a)}
              >
                ✕
              </button>
            </li>
          );
        })}
      </ul>
      <ConfirmDialog
        open={pendingDelete !== null}
        title={`Apagar a área "${pendingDelete?.name ?? ""}"?`}
        confirmLabel="Apagar"
        tone="danger"
        onCancel={() => setPendingDelete(null)}
        onConfirm={() => {
          if (pendingDelete) void deleteLayoutArea(pendingDelete.id);
          setPendingDelete(null);
        }}
      />
      {areas.length > 1 && (
        <div>
          <h3 className="text-sm font-bold text-bark">Material de todas as áreas</h3>
          <ul className="mt-1 flex flex-wrap gap-1.5">
            {[...bars].map(([id, q]) => {
              const item = itemsById.get(id);
              return (
                <li key={id} className="inline-flex items-center gap-1 rounded-full border border-soil/15 bg-cream px-2.5 py-1 text-sm text-soil">
                  <GameIcon src={item?.image} size={18} />
                  {q}× {item ? itemName(item) : id}
                </li>
              );
            })}
            {nozzles > 0 && (
              <li className="inline-flex items-center gap-1 rounded-full border border-soil/15 bg-cream px-2.5 py-1 text-sm text-soil">
                <GameIcon src={layouts.nozzle.image} size={18} />
                {nozzles}× {layouts.nozzle.namePt ?? "Bico de pressão"}
              </li>
            )}
            {crows > 0 && <li className="rounded-full border border-soil/15 bg-cream px-2.5 py-1 text-sm text-soil">{crows}× espantalho</li>}
          </ul>
        </div>
      )}
    </>
  );
}
