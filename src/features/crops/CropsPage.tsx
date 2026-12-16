import { useState } from "react";
import { GameIcon } from "../../components/GameIcon.tsx";
import { itemName } from "../../components/ItemChip.tsx";
import { SEASON_BG, SEASON_TEXT } from "../../components/SeasonChip.tsx";
import { crops, fertilizers, itemsById, pagePt } from "../../data/index.ts";
import type { Crop, Season } from "../../data/schema.ts";
import { useAppState } from "../../db/AppState.tsx";
import { DAYS_PER_SEASON, formatDay, relativeDays, SEASON_LABEL, SEASONS, toIndex, type GameDate } from "../../lib/calendar.ts";
import {
  growsAllYear,
  growthDays,
  harvestDates,
  lastPlantingDate,
  profitFrom,
  profitPerDay,
  type FertilizerId,
  type GrowthOptions,
} from "../../lib/crops.ts";
import { isCropVisible } from "../../lib/spoilers.ts";

type Sort = "profit" | "deadline" | "name";
const chip = (on: boolean) =>
  `min-h-10 shrink-0 rounded-full px-3 text-sm font-semibold ring-1 ${on ? "bg-leaf text-cream ring-leaf" : "bg-parchment text-soil ring-soil/15"}`;

const cropName = (c: Crop) => itemName(itemsById.get(c.harvestItemId)!);

export function CropsPage() {
  const { farm, spoilers } = useAppState();
  const [season, setSeason] = useState<Season>(farm.date.season);
  const [day, setDay] = useState<number>(farm.date.day);
  const [opts, setOpts] = useState<GrowthOptions>({ fertilizer: "none", agriculturist: false });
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
          {opts.agriculturist ? "✓ " : ""}Profissão Agricultor (+10%)
        </button>
        <p className="text-sm text-soil">
          <strong>{stillOk}</strong> de {rows.length} cultivos ainda dão colheita plantando em {formatDay(plant)}.
        </p>
      </section>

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
          <CropRow key={r.crop.id} {...r} plant={plant} opts={opts} />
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
}: {
  crop: Crop;
  harvests: GameDate[];
  last: GameDate | null;
  profit: ReturnType<typeof profitFrom>;
  perDay: number | null;
  plant: GameDate;
  opts: GrowthOptions;
}) {
  const { farm } = useAppState();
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
    </li>
  );
}
