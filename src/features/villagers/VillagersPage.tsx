import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { GameIcon } from "../../components/GameIcon.tsx";
import { HiddenNote } from "../../components/ItemChip.tsx";
import { SeasonChip } from "../../components/SeasonChip.tsx";
import { villagers } from "../../data/index.ts";
import type { Season } from "../../data/schema.ts";
import { useAppState } from "../../db/AppState.tsx";
import { DAYS_PER_YEAR, isBirthday, relativeDays, toIndex } from "../../lib/calendar.ts";
import { giftsThisWeek, GIFTS_PER_WEEK } from "../../lib/gifts.ts";
import { isVillagerVisible } from "../../lib/spoilers.ts";

type Filter = "all" | "noGift" | "marriageable" | "season";
const FILTERS: { id: Filter; label: string }[] = [
  { id: "all", label: "Todos" },
  { id: "noGift", label: "Sem presente na semana" },
  { id: "marriageable", label: "Casáveis" },
  { id: "season", label: "Aniversário nesta estação" },
];

export function VillagersPage() {
  const { farm, spoilers, friendships, activePlayer } = useAppState();
  const weekGifts = (id: string) => giftsThisWeek(friendships.get(id)?.gifts ?? [], farm.date).length;
  const [filter, setFilter] = useState<Filter>("all");
  const [order, setOrder] = useState<"name" | "birthday">("name");

  const visible = useMemo(() => villagers.filter((v) => isVillagerVisible(spoilers, v)), [spoilers]);
  const hidden = villagers.length - visible.length;
  const todayIndex = toIndex(farm.date);
  /** dias até o próximo aniversário (0 = hoje) */
  const daysUntil = (v: (typeof villagers)[number]) => {
    const bday = toIndex({ year: farm.date.year, ...v.birthday });
    return (((bday - todayIndex) % DAYS_PER_YEAR) + DAYS_PER_YEAR) % DAYS_PER_YEAR;
  };

  const list = useMemo(
    () =>
      visible
        .filter((v) => filter !== "marriageable" || v.marriageable)
        .filter((v) => filter !== "noGift" || (activePlayer?.spouseId !== v.id && weekGifts(v.id) === 0))
        .filter((v) => filter !== "season" || v.birthday.season === farm.date.season)
        .sort((a, b) =>
          order === "name"
            ? a.namePt.localeCompare(b.namePt, "pt-BR")
            : filter === "season"
              ? a.birthday.day - b.birthday.day
              : daysUntil(a) - daysUntil(b),
        ),
    [visible, filter, order, activePlayer?.spouseId, friendships, farm.date, todayIndex],
  );

  return (
    <div className="space-y-4">
      <div className="flex items-baseline justify-between gap-2">
        <h1 className="text-2xl font-bold text-leaf-dark">Aldeões</h1>
        <span className="truncate text-sm text-soil-light">corações de {activePlayer?.name ?? "—"}</span>
      </div>

      <div className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1">
        {FILTERS.map((f) => (
          <button
            key={f.id}
            type="button"
            aria-pressed={filter === f.id}
            onClick={() => setFilter(f.id)}
            className={`min-h-10 shrink-0 rounded-full px-4 text-sm font-semibold ring-1 ${
              filter === f.id ? "bg-leaf text-cream ring-leaf" : "bg-parchment text-soil ring-soil/15"
            }`}
          >
            {f.label}
          </button>
        ))}
      </div>
      <div className="flex items-center gap-2 text-sm text-soil-light">
        Ordenar:
        {(["name", "birthday"] as const).map((o) => (
          <button
            key={o}
            type="button"
            aria-pressed={order === o}
            onClick={() => setOrder(o)}
            className={`min-h-9 rounded-lg px-2 font-semibold ${order === o ? "bg-soil/10 text-bark" : ""}`}
          >
            {o === "name" ? "nome" : "próximo aniversário"}
          </button>
        ))}
      </div>

      <ul className="divide-y divide-soil/10 overflow-hidden rounded-2xl bg-parchment shadow-sm ring-1 ring-soil/10">
        {list.map((v) => {
          const today = isBirthday(v, farm.date);
          const inDays = daysUntil(v);
          return (
            <li key={v.id}>
              <Link to={`/aldeoes/${v.id}`} className="flex min-h-14 items-center justify-between gap-3 px-4 py-2 active:bg-cream">
                <GameIcon src={v.image} size={36} />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-lg font-bold text-bark">
                    {today && <span aria-label="aniversário hoje">🎂 </span>}
                    {v.namePt}
                  </span>
                  <span className="flex items-center gap-2 text-xs">
                    <span className="font-semibold text-berry" aria-label={`${friendships.get(v.id)?.hearts ?? 0} corações`}>
                      ♥ {friendships.get(v.id)?.hearts ?? 0}
                    </span>
                    {activePlayer?.spouseId === v.id ? (
                      <span className="font-semibold text-berry">💍 cônjuge</span>
                    ) : (
                      <span className="flex gap-0.5" aria-label={`${weekGifts(v.id)} de ${GIFTS_PER_WEEK} presentes na semana`}>
                        {Array.from({ length: GIFTS_PER_WEEK }, (_, i) => (
                          <span key={i} className={`h-2 w-2 rounded-full ${i < weekGifts(v.id) ? "bg-berry" : "bg-soil/15"}`} />
                        ))}
                      </span>
                    )}
                    {v.marriageable && <span className="font-semibold text-soil-light">casável</span>}
                  </span>
                </span>
                <span className="flex shrink-0 flex-col items-end gap-0.5">
                  <SeasonChip season={v.birthday.season}>
                    {`${v.birthday.day} ${seasonShort(v.birthday.season)}`}
                  </SeasonChip>
                  {inDays <= 7 && <span className="text-xs text-soil-light">{relativeDays(inDays)}</span>}
                </span>
              </Link>
            </li>
          );
        })}
      </ul>
      {list.length === 0 && <p className="text-soil-light">Nenhum aldeão com esse filtro.</p>}
      <HiddenNote count={hidden} singular="aldeão" plural="aldeões" />
    </div>
  );
}

function seasonShort(s: Season) {
  return { spring: "Prim.", summer: "Verão", fall: "Out.", winter: "Inv." }[s];
}
