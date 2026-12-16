import { Link } from "react-router-dom";
import { Card } from "../../components/Card.tsx";
import { formatTimeRange } from "../../components/format.ts";
import { HiddenNote, ItemList } from "../../components/ItemChip.tsx";
import { SEASON_BG } from "../../components/SeasonChip.tsx";
import { crops, festivals, itemsById, villagers } from "../../data/index.ts";
import { GameIcon } from "../../components/GameIcon.tsx";
import { itemName } from "../../components/ItemChip.tsx";
import { lastPlantingDate } from "../../lib/crops.ts";
import type { Crop, Festival, Item, Villager } from "../../data/schema.ts";
import { GiftChips, GiftStatus, useGifting } from "../villagers/gifting.tsx";
import { AddNote, NoteList, useDayNotes } from "../notes/Notes.tsx";
import { BackupReminder } from "../backup/BackupReminder.tsx";
import { setTomorrowForecast, shiftDay } from "../../db/actions.ts";
import { useAppState } from "../../db/AppState.tsx";
import {
  birthdaysOn,
  festivalsOn,
  formatDay,
  nextDay,
  relativeDays,
  SEASON_LABEL,
  upcomingBirthdays,
  upcomingFestivals,
  WEATHER_BY_SEASON,
  WEATHER_EMOJI,
  WEATHER_LABEL,
  weatherOn,
  WEEKDAYS,
  toIndex,
  weekday,
  type GameDate,
} from "../../lib/calendar.ts";
import { filterItems, isCropVisible, isFestivalVisible, isVillagerVisible, suggestedGifts, type SpoilerContext } from "../../lib/spoilers.ts";

export function TodayPage() {
  const { farm, spoilers } = useAppState();
  const date = farm.date;
  const tomorrow = nextDay(date);
  const visibleVillagers = villagers.filter((v) => isVillagerVisible(spoilers, v));
  const visibleFestivals = festivals.filter((f) => isFestivalVisible(spoilers, f));

  const todayBirthdays = birthdaysOn(date, visibleVillagers);
  const nextBirthday = todayBirthdays.length ? null : upcomingBirthdays(date, visibleVillagers, 1)[0];
  const todayFestivals = festivalsOn(date, visibleFestivals);
  const nextFestival = todayFestivals.length ? null : upcomingFestivals(date, visibleFestivals, 1, false)[0];

  const todayWeather = weatherOn(farm.forecasts, date);
  const tomorrowWeather = weatherOn(farm.forecasts, tomorrow);

  return (
    <div className="space-y-4">
      <h1 className="sr-only">Hoje</h1>
      <BackupReminder />

      {/* Data do jogo */}
      <section className="overflow-hidden rounded-2xl bg-parchment shadow-sm ring-1 ring-soil/10">
        <div className={`h-2 ${SEASON_BG[date.season]}`} aria-hidden />
        <div className="flex items-center gap-2 p-4">
          <button
            type="button"
            onClick={() => void shiftDay(farm.id, -1)}
            className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-cream text-xl font-bold text-soil ring-1 ring-soil/15 active:scale-95 disabled:opacity-40"
            disabled={date.year === 1 && date.season === "spring" && date.day === 1}
            aria-label="Voltar um dia"
          >
            −1
          </button>
          <div className="min-w-0 flex-1 text-center">
            <p className="text-sm font-semibold text-soil-light">{WEEKDAYS[weekday(date)]}</p>
            <p className="text-3xl font-extrabold leading-tight text-bark" data-testid="game-date">
              {formatDay(date)}
            </p>
            <p className="text-sm font-semibold text-soil-light">Ano {date.year}</p>
          </div>
          <button
            type="button"
            onClick={() => void shiftDay(farm.id, 1)}
            className="flex h-14 shrink-0 items-center justify-center rounded-2xl bg-leaf px-4 text-lg font-bold text-cream shadow active:scale-95"
            aria-label="Avançar um dia"
          >
            +1 dia
          </button>
        </div>
        {todayWeather && (
          <p className="border-t border-soil/10 px-4 py-2 text-center text-sm text-soil">
            Hoje: {WEATHER_EMOJI[todayWeather]} {WEATHER_LABEL[todayWeather]}
          </p>
        )}
      </section>

      {/* Clima de amanhã: a previsão da TV, em um toque */}
      <Card title="Clima de amanhã (previsão da TV)">
        <div role="radiogroup" aria-label="Clima de amanhã" className="flex flex-wrap gap-2">
          {WEATHER_BY_SEASON[tomorrow.season].map((w) => {
            const on = tomorrowWeather === w;
            return (
              <button
                key={w}
                type="button"
                role="radio"
                aria-checked={on}
                onClick={() => void setTomorrowForecast(farm.id, on ? null : w)}
                className={`flex min-h-12 items-center gap-1.5 rounded-xl px-3 font-semibold ring-1 transition active:scale-95 ${
                  on ? "bg-leaf text-cream ring-leaf" : "bg-cream text-soil ring-soil/15"
                }`}
              >
                <span aria-hidden>{WEATHER_EMOJI[w]}</span>
                {WEATHER_LABEL[w]}
              </button>
            );
          })}
        </div>
      </Card>

      {/* Aniversário */}
      {todayBirthdays.map((v) => (
        <BirthdayCard key={v.id} villager={v} spoilers={spoilers} heading="Aniversário hoje" />
      ))}
      {nextBirthday && (
        <BirthdayCard
          villager={nextBirthday.item}
          spoilers={spoilers}
          heading={`Próximo aniversário · ${formatDay(nextBirthday.date)}, ${relativeDays(nextBirthday.inDays)}`}
        />
      )}

      {/* Festival */}
      {todayFestivals.map((f) => (
        <FestivalCard key={f.id} festival={f} heading="Festival hoje" date={date} />
      ))}
      {nextFestival && (
        <FestivalCard
          festival={nextFestival.item}
          date={nextFestival.date}
          heading={`Próximo festival · ${relativeDays(nextFestival.inDays)}`}
          highlight={nextFestival.inDays === 1}
        />
      )}

      <PlantingDeadlines />

      <NotesCard />
    </div>
  );
}

function BirthdayCard({ villager, spoilers, heading }: { villager: Villager; spoilers: SpoilerContext; heading: string }) {
  const gifts = suggestedGifts(spoilers, villager, itemsById, 3);
  const { hidden } = filterItems(spoilers, villager.gifts.love.items, itemsById);
  const isToday = heading === "Aniversário hoje";
  return (
    <Card title={heading} className={isToday ? "ring-2 ring-berry/50" : ""}>
      <Link to={`/aldeoes/${villager.id}`} className="flex items-center gap-2 text-2xl font-extrabold text-bark underline-offset-4 hover:underline">
        <GameIcon src={villager.image} size={40} />
        {isToday && <span aria-hidden>🎂 </span>}
        {villager.namePt}
      </Link>
      <p className="mb-2 mt-1 text-sm text-soil-light">
        {isToday ? "Presentes amados (valem 8× hoje). Toque para marcar:" : "Presentes amados:"}
      </p>
      {gifts.length === 0 ? (
        <p className="text-sm text-soil">Nenhum amado liberado ainda. Veja os apreciados na página do aldeão.</p>
      ) : isToday ? (
        <BirthdayGifts villager={villager} gifts={gifts} />
      ) : (
        <ItemList items={gifts} tone="love" />
      )}
      {hidden > 0 && gifts.length < 3 && <HiddenNote count={hidden} />}
    </Card>
  );
}

function BirthdayGifts({ villager, gifts }: { villager: Villager; gifts: Item[] }) {
  const g = useGifting(villager);
  return (
    <div className="space-y-2">
      <GiftChips items={gifts} g={g} tone="love" />
      <GiftStatus g={g} />
    </div>
  );
}

function NotesCard() {
  const { farm } = useAppState();
  const today = toIndex(farm.date);
  const { dayNotes, overdue } = useDayNotes(today);
  return (
    <Card title="Notas do dia">
      {dayNotes.length > 0 && <NoteList notes={dayNotes} />}
      {overdue.length > 0 && (
        <div className="mt-2">
          <p className="text-xs font-semibold uppercase tracking-wide text-berry">Pendentes de dias anteriores</p>
          <NoteList notes={overdue} showDate />
        </div>
      )}
      <AddNote day={today} />
    </Card>
  );
}

function FestivalCard({
  festival,
  heading,
  date,
  highlight = false,
}: {
  festival: Festival;
  heading: string;
  date: GameDate;
  highlight?: boolean;
}) {
  const multiDay = festival.startDay !== festival.endDay;
  return (
    <Card title={heading} className={highlight ? "ring-2 ring-wheat" : ""}>
      <p className="text-xl font-extrabold text-bark">
        <span aria-hidden>🎪 </span>
        {festival.namePt ?? festival.nameEn}
      </p>
      <p className="mt-1 text-soil">
        {multiDay
          ? `${SEASON_LABEL[festival.season]} ${festival.startDay} a ${festival.endDay}`
          : formatDay(date)}{" "}
        · {formatTimeRange(festival.time)}
      </p>
      <p className="text-soil-light">{festival.locationPt ?? festival.location}</p>
      {festival.passive && <p className="mt-1 text-xs text-soil-light">Lojas abertas e o tempo corre normalmente.</p>}
    </Card>
  );
}

/** Cultivos da estação cujo último dia para plantar (sem fertilizante) é hoje ou nos próximos 3 dias. */
function PlantingDeadlines() {
  const { farm, spoilers } = useAppState();
  const today = toIndex(farm.date);
  const soon = crops
    .filter((c) => isCropVisible(spoilers, c) && c.seasons.includes(farm.date.season))
    .map((c) => ({ crop: c, last: lastPlantingDate(c, farm.date) }))
    .filter((x): x is { crop: Crop; last: GameDate } => x.last !== null && toIndex(x.last) >= today && toIndex(x.last) - today <= 3)
    .sort((a, b) => toIndex(a.last) - toIndex(b.last));
  if (!soon.length) return null;
  return (
    <Card title="Últimos dias para plantar" action={<Link to="/cultivos" className="text-sm font-semibold text-leaf">Cultivos →</Link>}>
      <ul className="space-y-1">
        {soon.map(({ crop, last }) => (
          <li key={crop.id} className="flex justify-between gap-2">
            <span className="font-semibold text-bark">{itemName(itemsById.get(crop.harvestItemId)!)}</span>
            <span className={`shrink-0 text-sm ${toIndex(last) === today ? "font-bold text-berry" : "text-soil"}`}>
              {toIndex(last) === today ? "hoje é o último dia" : `até ${formatDay(last)} (${relativeDays(toIndex(last) - today)})`}
            </span>
          </li>
        ))}
      </ul>
      <p className="mt-2 text-xs text-soil-light">Sem fertilizante. Com fertilizante o prazo estica; veja em Cultivos.</p>
    </Card>
  );
}
