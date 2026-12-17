import { Link, useParams } from "react-router-dom";
import { Card } from "../../components/Card.tsx";
import { GameIcon } from "../../components/GameIcon.tsx";
import { HiddenNote } from "../../components/ItemChip.tsx";
import { SeasonChip } from "../../components/SeasonChip.tsx";
import { itemsById, universalGifts, villagers } from "../../data/index.ts";
import { TASTES, type Taste, type Villager } from "../../data/schema.ts";
import { useAppState } from "../../db/AppState.tsx";
import { DAYS_PER_YEAR, formatDay, fromIndex, isBirthday, relativeDays, toIndex } from "../../lib/calendar.ts";
import { filterItems, isVillagerVisible } from "../../lib/spoilers.ts";
import { GiftChips, GiftStatus, HeartsBar, MarriageToggle, useGifting } from "./gifting.tsx";

const TASTE_LABEL: Record<Taste, string> = {
  love: "Amados",
  like: "Apreciados",
  neutral: "Neutros",
  dislike: "Desgostados",
  hate: "Odiados",
};

export function VillagerPage() {
  const { id } = useParams();
  const { spoilers } = useAppState();
  const v = villagers.find((x) => x.id === id);

  if (!v || !isVillagerVisible(spoilers, v)) {
    return (
      <div className="space-y-3">
        <p className="text-soil">{v ? "Este aldeão ainda está oculto pelo modo sem spoilers." : "Aldeão não encontrado."}</p>
        <Link to="/aldeoes" className="font-semibold text-leaf underline">
          Voltar para Aldeões
        </Link>
      </div>
    );
  }

  return <VillagerBody v={v} />;
}

function VillagerBody({ v }: { v: Villager }) {
  const { farm, spoilers, activePlayer } = useAppState();
  const g = useGifting(v);
  const bday = toIndex({ year: farm.date.year, ...v.birthday });
  // exceções: um item universal que o aldeão tem em outro gosto não entra na lista universal
  const own = new Set(TASTES.flatMap((t) => v.gifts[t].items));
  const inDays = (((bday - toIndex(farm.date)) % DAYS_PER_YEAR) + DAYS_PER_YEAR) % DAYS_PER_YEAR;

  return (
    <div className="space-y-4">
      <Link to="/aldeoes" className="inline-block py-1 text-sm font-semibold text-leaf">
        ← Aldeões
      </Link>
      <header>
        <h1 className="flex items-center gap-3 text-3xl font-extrabold text-bark">
          <GameIcon src={v.image} size={48} />
          {isBirthday(v, farm.date) && <span aria-hidden>🎂 </span>}
          {v.namePt}
        </h1>
        <div className="mt-2 flex flex-wrap items-center gap-2">
          <SeasonChip season={v.birthday.season}>Aniversário: {formatDay(v.birthday)}</SeasonChip>
          <span className="text-sm text-soil-light">{relativeDays(inDays)}</span>
          {v.marriageable && <span className="rounded-full bg-berry/10 px-2.5 py-0.5 text-sm font-semibold text-berry">casável</span>}
        </div>
      </header>

      <Card title={`Amizade de ${activePlayer?.name ?? "—"}`}>
        <HeartsBar villager={v} hearts={g.hearts} />
        <div className="mt-3">
          <GiftStatus g={g} />
        </div>
        <p className="mt-2 text-xs text-soil-light">Toque num presente abaixo para marcar que ele foi dado hoje.</p>
        <MarriageToggle villager={v} />
      </Card>

      {TASTES.map((taste) => {
        const { visible, hidden } = filterItems(spoilers, v.gifts[taste].items, itemsById);
        const universal = v.gifts[taste].includesUniversal
          ? filterItems(spoilers, universalGifts[taste].items.filter((i) => !own.has(i)), itemsById)
          : null;
        if (!visible.length && !hidden && !universal?.visible.length) return null;
        return (
          <Card key={taste} title={TASTE_LABEL[taste]}>
            {visible.length > 0 && <GiftChips items={visible} g={g} tone={taste === "love" ? "love" : "default"} />}
            <HiddenNote count={hidden} />
            {universal && universal.visible.length > 0 && (
              <details className="mt-3">
                <summary className="cursor-pointer text-sm font-semibold text-soil-light">
                  + {TASTE_LABEL[taste].toLowerCase()} universais ({universal.visible.length})
                </summary>
                <div className="mt-2">
                  <GiftChips items={universal.visible} g={g} />
                </div>
              </details>
            )}
          </Card>
        );
      })}

      {g.friendship && g.friendship.heartsLog.length > 0 && (
        <Card title="Histórico de corações">
          <ul className="space-y-1 text-sm text-soil">
            {[...g.friendship.heartsLog].reverse().map((h) => {
              const d = fromIndex(h.day);
              return (
                <li key={h.day} className="flex justify-between">
                  <span>
                    {formatDay(d)}, Ano {d.year}
                  </span>
                  <span className="font-semibold text-berry">{h.hearts} ♥</span>
                </li>
              );
            })}
          </ul>
        </Card>
      )}
    </div>
  );
}
