import { Link, useParams } from "react-router-dom";
import { Card } from "../../components/Card.tsx";
import { HiddenNote, ItemList } from "../../components/ItemChip.tsx";
import { SeasonChip } from "../../components/SeasonChip.tsx";
import { itemsById, universalGifts, villagers } from "../../data/index.ts";
import { TASTES, type Taste } from "../../data/schema.ts";
import { useAppState } from "../../db/AppState.tsx";
import { DAYS_PER_YEAR, formatDay, isBirthday, relativeDays, toIndex } from "../../lib/calendar.ts";
import { filterItems, isVillagerVisible } from "../../lib/spoilers.ts";

const TASTE_LABEL: Record<Taste, string> = {
  love: "Amados",
  like: "Apreciados",
  neutral: "Neutros",
  dislike: "Desgostados",
  hate: "Odiados",
};

export function VillagerPage() {
  const { id } = useParams();
  const { farm, spoilers } = useAppState();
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
        <h1 className="text-3xl font-extrabold text-bark">
          {isBirthday(v, farm.date) && <span aria-hidden>🎂 </span>}
          {v.namePt}
        </h1>
        <div className="mt-2 flex flex-wrap items-center gap-2">
          <SeasonChip season={v.birthday.season}>Aniversário: {formatDay(v.birthday)}</SeasonChip>
          <span className="text-sm text-soil-light">{relativeDays(inDays)}</span>
          {v.marriageable && <span className="rounded-full bg-berry/10 px-2.5 py-0.5 text-sm font-semibold text-berry">casável</span>}
        </div>
        <p className="mt-2 text-sm text-soil-light">Corações e presentes da semana chegam na Fase 2.</p>
      </header>

      {TASTES.map((taste) => {
        const { visible, hidden } = filterItems(spoilers, v.gifts[taste].items, itemsById);
        const universal = v.gifts[taste].includesUniversal
          ? filterItems(spoilers, universalGifts[taste].items.filter((i) => !own.has(i)), itemsById)
          : null;
        if (!visible.length && !hidden && !universal?.visible.length) return null;
        return (
          <Card key={taste} title={TASTE_LABEL[taste]}>
            {visible.length > 0 && <ItemList items={visible} tone={taste === "love" ? "love" : "default"} />}
            <HiddenNote count={hidden} />
            {universal && universal.visible.length > 0 && (
              <details className="mt-3">
                <summary className="cursor-pointer text-sm font-semibold text-soil-light">
                  + {TASTE_LABEL[taste].toLowerCase()} universais ({universal.visible.length})
                </summary>
                <div className="mt-2">
                  <ItemList items={universal.visible} />
                </div>
              </details>
            )}
          </Card>
        );
      })}
    </div>
  );
}
