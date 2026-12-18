import { useState } from "react";
import { ConfirmDialog } from "../../components/ConfirmDialog.tsx";
import { GameIcon } from "../../components/GameIcon.tsx";
import { itemName } from "../../components/ItemChip.tsx";
import { SEASON_BG, SEASON_TEXT } from "../../components/SeasonChip.tsx";
import { crops, fertilizers, itemsById, pagePt } from "../../data/index.ts";
import type { Crop, Season } from "../../data/schema.ts";
import { useAppState } from "../../db/AppState.tsx";
import { addPlanting, setStat } from "../../db/actions.ts";
import { Stepper } from "../../components/Stepper.tsx";
import { DAYS_PER_SEASON, formatDay, relativeDays, SEASON_LABEL, SEASONS, toIndex, type GameDate } from "../../lib/calendar.ts";
import {
  canStillPlant,
  growsAllYear,
  growthDays,
  harvestDates,
  lastPlantingDate,
  profitFrom,
  profitPerDay,
  planSummary,
  type FertilizerId,
  type GrowthOptions,
} from "../../lib/crops.ts";
import { isCropVisible } from "../../lib/spoilers.ts";

type Sort = "profit" | "deadline" | "name";
/** Contador por jogador da profissão Agricultor (0/1). */
const AGRICULTURIST_KEY = "profession:agriculturist";
const chip = (on: boolean) =>
  `min-h-10 shrink-0 rounded-full px-3 text-sm font-semibold ring-1 ${on ? "bg-leaf text-cream ring-leaf" : "bg-parchment text-soil ring-soil/15"}`;

const cropName = (c: Crop) => itemName(itemsById.get(c.harvestItemId)!);

export function CropsPage() {
  const { farm, spoilers, activePlayer, quantities } = useAppState();
  const [season, setSeason] = useState<Season>(farm.date.season);
  const [day, setDay] = useState<number>(farm.date.day);
  const [fertilizer, setFertilizer] = useState<FertilizerId>("none");
  // a profissão fica guardada por jogador (é de cada um no co-op)
  const agriculturist = (quantities.get(`playerStat|${AGRICULTURIST_KEY}`) ?? 0) > 0;
  const opts: GrowthOptions = { fertilizer, agriculturist };
  const setOpts = (next: GrowthOptions) => {
    setFertilizer(next.fertilizer);
    if (next.agriculturist !== agriculturist && activePlayer)
      void setStat(farm.id, activePlayer.id, "playerStat", AGRICULTURIST_KEY, next.agriculturist ? 1 : 0);
  };
  const [sort, setSort] = useState<Sort>("profit");

  // plantio no ano atual; se a estação escolhida já passou, no ano seguinte
  const plant: GameDate = (() => {
    const d = { year: farm.date.year, season, day };
    return toIndex(d) < toIndex(farm.date) && season !== farm.date.season ? { ...d, year: d.year + 1 } : d;
  })();
  const pickSeason = (s: Season) => {
    setSeason(s);
    setDay(s === farm.date.season ? farm.date.day : 1);
  };

  const visible = crops.filter((c) => isCropVisible(spoilers, c));
  const hidden = crops.filter((c) => c.seasons.includes(season)).length - visible.filter((c) => c.seasons.includes(season)).length;
  const rows = visible
    .filter((c) => c.seasons.includes(season) && !growsAllYear(c))
    .map((c) => {
      const harvests = harvestDates(c, plant, opts);
      return { crop: c, harvests, last: lastPlantingDate(c, plant, opts), profit: profitFrom(c, plant, opts), perDay: profitPerDay(c, opts) };
    })
    .sort((a, b) =>
      sort === "name"
        ? cropName(a.crop).localeCompare(cropName(b.crop), "pt-BR")
        : sort === "deadline"
          ? toIndex(a.last ?? plant) - toIndex(b.last ?? plant)
          : (b.perDay ?? -Infinity) - (a.perDay ?? -Infinity),
    );
  const stillOk = rows.filter((r) => r.harvests.length > 0).length;

  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-bold text-leaf-dark">Cultivos</h1>

      <div role="tablist" aria-label="Estação" className="grid grid-cols-4 gap-1 rounded-2xl bg-parchment p-1 ring-1 ring-soil/10">
        {SEASONS.map((s) => (
          <button
            key={s}
            type="button"
            role="tab"
            aria-selected={season === s}
            onClick={() => pickSeason(s)}
            className={`min-h-11 rounded-xl text-sm font-bold ${season === s ? `${SEASON_BG[s]} text-white shadow` : SEASON_TEXT[s]}`}
          >
            {SEASON_LABEL[s]}
          </button>
        ))}
      </div>

      <section className="space-y-3 rounded-2xl bg-parchment p-4 ring-1 ring-soil/10" aria-label="Calculadora de prazo">
        <h2 className="text-sm font-bold uppercase tracking-wide text-soil-light">Ainda dá tempo de plantar?</h2>
        <label className="flex items-center gap-2 text-sm font-semibold text-soil">
          Plantar em
          <select
            aria-label="Dia do plantio"
            className="min-h-11 rounded-xl bg-cream px-3 ring-1 ring-soil/20"
            value={day}
            onChange={(e) => setDay(Number(e.target.value))}
          >
            {Array.from({ length: DAYS_PER_SEASON }, (_, i) => i + 1).map((d) => (
              <option key={d} value={d}>
                {SEASON_LABEL[season]} {d}
                {season === farm.date.season && d === farm.date.day ? " (hoje)" : ""}
              </option>
            ))}
          </select>
        </label>
        <div className="-mx-4 flex gap-2 overflow-x-auto px-4" role="radiogroup" aria-label="Fertilizante">
          {(["none", ...fertilizers.map((f) => f.id)] as FertilizerId[]).map((id) => {
            const f = fertilizers.find((x) => x.id === id);
            const label = f ? `${itemName(itemsById.get(f.itemId)!)} (${f.speed}%)` : "Sem fertilizante";
            return (
              <button key={id} type="button" role="radio" aria-checked={opts.fertilizer === id} className={chip(opts.fertilizer === id)} onClick={() => setOpts({ ...opts, fertilizer: id })}>
                {label}
              </button>
            );
          })}
        </div>
        <button
          type="button"
          role="switch"
          aria-checked={opts.agriculturist}
          className={chip(opts.agriculturist)}
          onClick={() => setOpts({ ...opts, agriculturist: !opts.agriculturist })}
        >
          {opts.agriculturist ? "✓ " : ""}Profissão Agricultor (+10%){activePlayer ? ` · ${activePlayer.name}` : ""}
        </button>
        <p className="text-sm text-soil">
          <strong>{stillOk}</strong> de {rows.length} cultivos ainda dão colheita plantando em {formatDay(plant)}.
        </p>
      </section>

      <PlanCard season={season} plant={plant} opts={opts} rows={rows.map((r) => r.crop)} />

      <div className="flex items-center gap-2 text-sm text-soil-light">
        Ordenar:
        {(
          [
            ["profit", "lucro/dia"],
            ["deadline", "prazo"],
            ["name", "nome"],
          ] as const
        ).map(([id, label]) => (
          <button key={id} type="button" aria-pressed={sort === id} onClick={() => setSort(id)} className={`min-h-9 rounded-lg px-2 font-semibold ${sort === id ? "bg-soil/10 text-bark" : ""}`}>
            {label}
          </button>
        ))}
      </div>

      <ul className="space-y-2">
        {rows.map((r) => (
          <CropRow key={r.crop.id} {...r} plant={plant} opts={opts} season={season} />
        ))}
      </ul>
      {hidden > 0 && <p className="text-xs text-soil-light">{hidden} cultivos ocultos pelo modo sem spoilers</p>}
      <p className="text-xs text-soil-light">
        Lucro por dia: plantando no dia 1 da estação e replantando a cada colheita (os que rebrotam pagam a semente uma vez), com o preço
        base de venda.
      </p>
    </div>
  );
}

function CropRow({
  crop,
  harvests,
  last,
  profit,
  perDay,
  plant,
  opts,
  season,
}: {
  crop: Crop;
  harvests: GameDate[];
  last: GameDate | null;
  profit: ReturnType<typeof profitFrom>;
  perDay: number | null;
  plant: GameDate;
  opts: GrowthOptions;
  season: Season;
}) {
  const { farm, quantities } = useAppState();
  const planKey = `plan:${season}:${crop.id}`;
  const tiles = quantities.get(`farmStat|${planKey}`) ?? 0;
  const seed = itemsById.get(crop.seedItemId)!;
  const ok = harvests.length > 0;
  const daysLeft = last ? toIndex(last) - toIndex(farm.date) : null;
  return (
    <li className={`rounded-2xl bg-parchment p-3 ring-1 ${ok ? "ring-soil/10" : "opacity-60 ring-soil/10"}`}>
      <div className="flex items-start justify-between gap-2">
        <div className="flex min-w-0 items-start gap-2">
          <GameIcon src={itemsById.get(crop.harvestItemId)?.image} size={32} />
          <div className="min-w-0">
          <p className="font-bold text-bark">
            {cropName(crop)}
            {crop.trellis && <span className="ml-1 text-xs font-semibold text-soil-light">treliça</span>}
          </p>
          <p className="text-xs text-soil-light">
            {growthDays(crop, opts)} dias{crop.regrowDays ? `, rebrota a cada ${crop.regrowDays}` : ""}
            {crop.seasons.length > 1 && ` · ${crop.seasons.map((s) => SEASON_LABEL[s]).join(" e ")}`}
          </p>
          </div>
        </div>
        <div className="shrink-0 text-right">
          <p className="font-bold text-leaf-dark">{perDay !== null ? `${perDay.toFixed(1)}g/dia` : "—"}</p>
          <p className="text-xs text-soil-light">
            venda {crop.sellPrice ?? "?"}g{crop.seedPrice ? ` · semente ${crop.seedPrice}g` : ""}
          </p>
        </div>
      </div>
      <p className={`mt-2 text-sm font-semibold ${ok ? "text-leaf" : "text-berry"}`}>
        {ok
          ? `Plantando em ${formatDay(plant)}: ${harvests.length} colheita${harvests.length > 1 ? "s" : ""}, a primeira em ${formatDay(harvests[0])}`
          : "Não dá mais tempo de colher nesta estação"}
      </p>
      {last && (
        <p className="text-xs text-soil-light">
          Último dia para plantar: {formatDay(last)}
          {daysLeft !== null && daysLeft >= 0 && plant.season === farm.date.season && ` (${relativeDays(daysLeft)})`}
          {ok && profit && profit.knownPrices && ` · lucro até o fim: ${profit.profit}g por canteiro`}
        </p>
      )}
      <p className="text-xs text-soil-light">
        Semente: {itemName(seed)}
        {crop.seedSources.length > 0 && ` · ${[...new Set(crop.seedSources.map(pagePt))].join(", ")}`}
      </p>
      <RegisterPlanting crop={crop} tiles={tiles} opts={opts} />
      {ok && (
        <div className="mt-2 flex items-center justify-between gap-2 border-t border-soil/10 pt-2">
          <span className="text-sm font-semibold text-soil">Plano: canteiros</span>
          <div className="flex items-center gap-1.5">
            <Stepper label={`canteiros de ${cropName(crop)}`} value={tiles} max={999} onChange={(v) => void setStat(farm.id, null, "farmStat", planKey, v)} />
            <button
              type="button"
              aria-label={`Mais 10 canteiros de ${cropName(crop)}`}
              className="min-h-11 rounded-xl bg-cream px-2 text-sm font-semibold text-soil ring-1 ring-soil/20"
              onClick={() => void setStat(farm.id, null, "farmStat", planKey, Math.min(999, tiles + 10))}
            >
              +10
            </button>
          </div>
        </div>
      )}
    </li>
  );
}

/** Resumo do plano de plantio da estação (canteiros marcados em cada cultivo). */
function PlanCard({ season, plant, opts, rows }: { season: Season; plant: GameDate; opts: GrowthOptions; rows: Crop[] }) {
  const { farm, quantities } = useAppState();
  const [confirmClear, setConfirmClear] = useState(false);
  const plan = rows.map((crop) => ({ crop, tiles: quantities.get(`farmStat|plan:${season}:${crop.id}`) ?? 0 })).filter((r) => r.tiles > 0);
  if (!plan.length) return null;
  const s = planSummary(plan, plant, opts);
  const g = (n: number) => `${Math.round(n).toLocaleString("pt-BR")}g`;
  return (
    <section className="rounded-2xl bg-leaf p-4 text-cream shadow" aria-label="Plano de plantio">
      <p className="text-sm font-semibold opacity-80">Plano de {SEASON_LABEL[season]} · plantando em {formatDay(plant)}</p>
      <p className="mt-1 text-2xl font-extrabold">Lucro estimado: {g(s.profit)}</p>
      <p className="text-sm">
        {s.tiles} canteiros em {plan.length} cultivo{plan.length > 1 ? "s" : ""} · sementes: {g(s.seedCost)}
      </p>
      {s.tooLate > 0 && <p className="mt-1 text-sm font-semibold">{s.tooLate} canteiros não dão colheita plantando nesse dia.</p>}
      {s.unknownPrices && <p className="mt-1 text-xs opacity-80">Alguma semente sem preço de loja: o custo dela não entra.</p>}
      <button
        type="button"
        className="mt-2 text-xs font-semibold underline"
        onClick={() => setConfirmClear(true)}
      >
        Zerar plano
      </button>
      <ConfirmDialog
        open={confirmClear}
        title="Zerar o plano desta estação?"
        confirmLabel="Zerar"
        tone="danger"
        onCancel={() => setConfirmClear(false)}
        onConfirm={() => {
          setConfirmClear(false);
          for (const r of plan) void setStat(farm.id, null, "farmStat", `plan:${season}:${r.crop.id}`, 0);
        }}
      />
    </section>
  );
}

/** "Plantei hoje": registra o plantio para o painel Hoje avisar a colheita. */
function RegisterPlanting({ crop, tiles, opts }: { crop: Crop; tiles: number; opts: GrowthOptions }) {
  const { farm } = useAppState();
  const [done, setDone] = useState<"field" | "greenhouse" | null>(null);
  const n = Math.max(1, tiles);
  const field = canStillPlant(crop, farm.date, opts);
  const register = (greenhouse: boolean) => {
    void addPlanting(farm.id, { cropId: crop.id, tiles: n, plantedDay: toIndex(farm.date), fertilizer: opts.fertilizer, agriculturist: opts.agriculturist, greenhouse });
    setDone(greenhouse ? "greenhouse" : "field");
  };
  const btn = "min-h-11 rounded-xl px-3 text-sm font-semibold ring-1";
  return (
    <div className="mt-2 flex flex-wrap items-center gap-2 border-t border-soil/10 pt-2">
      {done ? (
        <p className="text-sm font-semibold text-leaf" role="status">
          ✓ Registrado: {n} canteiro{n > 1 ? "s" : ""}{done === "greenhouse" ? " na estufa" : ""}. O painel Hoje avisa a colheita.
        </p>
      ) : (
        <>
          {field && (
            <button type="button" className={`${btn} bg-leaf text-cream ring-leaf`} onClick={() => register(false)}>
              Plantei hoje · {n} canteiro{n > 1 ? "s" : ""}
            </button>
          )}
          <button type="button" className={`${btn} bg-cream text-soil ring-soil/20`} onClick={() => register(true)}>
            {field ? "Na estufa" : `Plantei na estufa · ${n} canteiro${n > 1 ? "s" : ""}`}
          </button>
        </>
      )}
    </div>
  );
}
