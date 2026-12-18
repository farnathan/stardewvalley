import { CheckBox } from "../../components/Controls.tsx";
import { useMemo, useState } from "react";
import { formatTime } from "../../components/format.ts";
import { GameIcon } from "../../components/GameIcon.tsx";
import { itemName } from "../../components/ItemChip.tsx";
import { SeasonChip } from "../../components/SeasonChip.tsx";
import { festivals, fish, itemsById } from "../../data/index.ts";
import type { Fish } from "../../data/schema.ts";
import { toggleCollected } from "../../db/actions.ts";
import { useAppState } from "../../db/AppState.tsx";
import { SEASON_LABEL, WEATHER_EMOJI, WEATHER_LABEL, weatherOn, type Weather } from "../../lib/calendar.ts";
import { FISH_KIND_LABEL, isCatchable, WEATHER_NEED_LABEL } from "../../lib/fish.ts";
import { isFishVisible } from "../../lib/spoilers.ts";

const HOURS = Array.from({ length: 20 }, (_, i) => (6 + i) * 100); // 6h às 1h

const chip = (on: boolean) =>
  `min-h-10 shrink-0 rounded-full px-3 text-sm font-semibold ring-1 ${on ? "bg-leaf text-cream ring-leaf" : "bg-parchment text-soil ring-soil/15"}`;

const locationLabel = (l: Fish["locations"][number]) => l.labelPt ?? l.labelEn;

export function FishPage() {
  const { farm, spoilers, collected, activePlayer } = useAppState();
  const recorded = weatherOn(farm.forecasts, farm.date);
  const [now, setNow] = useState(true);
  const [weather, setWeather] = useState<Weather | null>(recorded);
  // começa na hora marcada no Hoje, se houver
  const [time, setTime] = useState<number | null>(farm.time ?? null);
  const [location, setLocation] = useState<string | null>(null);
  const [missingOnly, setMissingOnly] = useState(false);

  const caught = collected.get("fish") ?? new Set<string>();
  const visible = useMemo(() => fish.filter((f) => isFishVisible(spoilers, f)), [spoilers]);
  const hidden = fish.length - visible.length;
  const locations = useMemo(
    () =>
      [...new Map(visible.flatMap((f) => f.locations.map((l) => [l.key, locationLabel(l)] as const))).entries()].sort((a, b) =>
        a[1].localeCompare(b[1], "pt-BR"),
      ),
    [visible],
  );
  const list = useMemo(
    () =>
      visible
        .filter((f) => !now || isCatchable(f, { date: farm.date, weather, time, location }, festivals))
        .filter((f) => now || !location || f.locations.some((l) => l.key === location))
        .filter((f) => !missingOnly || !caught.has(f.itemId))
        .sort((a, b) => itemName(itemsById.get(a.itemId)!).localeCompare(itemName(itemsById.get(b.itemId)!), "pt-BR")),
    [visible, now, farm.date, weather, time, location, missingOnly, caught],
  );
  const caughtCount = useMemo(() => visible.filter((f) => caught.has(f.itemId)).length, [visible, caught]);

  return (
    <div className="space-y-4">
      <div className="flex items-baseline justify-between gap-2">
        <h1 className="text-2xl font-bold text-leaf-dark">Peixes</h1>
        <span className="truncate text-sm text-soil-light">
          {activePlayer?.name}: {caughtCount}/{visible.length} pescados
        </span>
      </div>

      <div className="space-y-3 rounded-2xl bg-parchment p-3 ring-1 ring-soil/10">
        <div className="-mx-3 flex gap-2 overflow-x-auto px-3">
          <button type="button" aria-pressed={now} className={chip(now)} onClick={() => setNow(!now)}>
            Pescável agora
          </button>
          <button type="button" aria-pressed={missingOnly} className={chip(missingOnly)} onClick={() => setMissingOnly(!missingOnly)}>
            Só o que falta
          </button>
        </div>
        {now && (
          <>
            <div className="flex flex-wrap items-center gap-2 text-sm">
              <span className="font-semibold text-soil">Clima hoje:</span>
              {(["sun", "rain"] as const).map((w) => (
                <button key={w} type="button" aria-pressed={weather === w} className={chip(weather === w)} onClick={() => setWeather(weather === w ? null : w)}>
                  {WEATHER_EMOJI[w]} {WEATHER_LABEL[w]}
                </button>
              ))}
              {weather === null && <span className="text-xs text-soil-light">sem filtro de clima</span>}
              {recorded && <span className="text-xs text-soil-light">(registrado: {WEATHER_LABEL[recorded]})</span>}
            </div>
            <div className="grid grid-cols-2 gap-2">
              <select
                aria-label="Hora"
                className="min-h-11 rounded-xl bg-cream px-3 ring-1 ring-soil/20"
                value={time ?? ""}
                onChange={(e) => setTime(e.target.value ? Number(e.target.value) : null)}
              >
                <option value="">Qualquer hora</option>
                {HOURS.map((h) => (
                  <option key={h} value={h}>
                    {formatTime(h)}
                  </option>
                ))}
              </select>
              <select
                aria-label="Local"
                className="min-h-11 min-w-0 rounded-xl bg-cream px-3 ring-1 ring-soil/20"
                value={location ?? ""}
                onChange={(e) => setLocation(e.target.value || null)}
              >
                <option value="">Qualquer local</option>
                {locations.map(([key, label]) => (
                  <option key={key} value={key}>
                    {label}
                  </option>
                ))}
              </select>
            </div>
            <p className="text-xs text-soil-light">
              {SEASON_LABEL[farm.date.season]} {farm.date.day}. Toque num peixe para marcar que {activePlayer?.name ?? "o jogador"} já pescou.
            </p>
          </>
        )}
      </div>

      <ul className="divide-y divide-soil/10 overflow-hidden rounded-2xl bg-parchment shadow-sm ring-1 ring-soil/10">
        {list.map((f) => (
          <FishRow key={f.id} fish={f} caught={caught.has(f.itemId)} showSeasons={!now} />
        ))}
      </ul>
      {list.length === 0 && <p className="text-soil-light">Nenhum peixe com esses filtros.</p>}
      {hidden > 0 && <p className="text-xs text-soil-light">{hidden} peixes ocultos pelo modo sem spoilers</p>}
    </div>
  );
}

function FishRow({ fish: f, caught, showSeasons }: { fish: Fish; caught: boolean; showSeasons: boolean }) {
  const { farm, activePlayer } = useAppState();
  const item = itemsById.get(f.itemId)!;
  const allDay = f.times.length === 1 && f.times[0].start === 600 && f.times[0].end === 2600;
  return (
    <li>
      <button
        type="button"
        role="checkbox"
        aria-checked={caught}
        onClick={() => void toggleCollected(farm.id, activePlayer?.id ?? null, "fish", f.itemId)}
        className="flex min-h-14 w-full items-start gap-3 px-4 py-2.5 text-left active:bg-cream"
      >
        <CheckBox on={caught} className="mt-0.5" />
        <GameIcon src={item.image} size={32} />
        <span className="min-w-0 flex-1">
          <span className="flex flex-wrap items-baseline gap-x-2">
            <span className="font-bold text-bark" title={item.nameEn}>
              {itemName(item)}
            </span>
            {f.kind !== "pole" && <span className="text-xs font-semibold text-berry">{FISH_KIND_LABEL[f.kind]}</span>}
          </span>
          <span className="block text-sm text-soil">{f.locations.map((l) => l.labelPt ?? l.labelEn).join(" · ")}</span>
          <span className="block text-xs text-soil-light">
            {allDay ? "qualquer hora" : f.times.map((t) => `${formatTime(t.start)}–${formatTime(t.end)}`).join(", ")} ·{" "}
            {WEATHER_NEED_LABEL[f.weather]}
            {f.difficulty !== null && ` · dificuldade ${f.difficulty}`}
            {f.price !== null && ` · ${f.price}g`}
          </span>
          {showSeasons && (
            <span className="mt-1 flex flex-wrap gap-1">
              {f.seasons.length === 4 ? (
                <span className="text-xs text-soil-light">todas as estações</span>
              ) : (
                f.seasons.map((s) => <SeasonChip key={s} season={s} />)
              )}
            </span>
          )}
        </span>
      </button>
    </li>
  );
}
