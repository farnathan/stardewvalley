import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { Card } from "../../components/Card.tsx";
import { formatTime, formatTimeRange } from "../../components/format.ts";
import { HiddenNote, ItemList } from "../../components/ItemChip.tsx";
import { SEASON_BG } from "../../components/SeasonChip.tsx";
import { bundles as bundlesData, crops, festivals, fish, fishByItemId, itemsById, villagers } from "../../data/index.ts";
import { communityCenterComplete, pendingBundleItems, pendingEntries } from "../../lib/bundles.ts";
import { leavesWithSeason } from "../../lib/today.ts";
import { GameIcon } from "../../components/GameIcon.tsx";
import { itemName } from "../../components/ItemChip.tsx";
import { lastPlantingDate } from "../../lib/crops.ts";
import { daysUntilGiftReset, giftsPending, giftsThisWeek } from "../../lib/gifts.ts";
import { rainOnlyFish, weatherTips } from "../../lib/weatherTips.ts";
import type { Crop, Festival, Item, Villager } from "../../data/schema.ts";
import { GiftChips, GiftStatus, useGifting } from "../villagers/gifting.tsx";
import { AddNote, NoteList, useDayNotes } from "../notes/Notes.tsx";
import { BackupReminder } from "../backup/BackupReminder.tsx";
import { HarvestsCard } from "./HarvestsCard.tsx";
import { ClintCard } from "./ClintCard.tsx";
import { LuckCard } from "./LuckCard.tsx";
import { FruitTreesCard } from "./FruitTreesCard.tsx";
import { setGameTime, setTomorrowForecast, shiftDay } from "../../db/actions.ts";
import { useAppState } from "../../db/AppState.tsx";
import {
  birthdaysOn,
  DAYS_PER_SEASON,
  SEASONS,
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
import { filterItems, isFishVisible, isItemVisible, isRoomVisible, isCropVisible, isFestivalVisible, isVillagerVisible, suggestedGifts, type SpoilerContext } from "../../lib/spoilers.ts";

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
            {/* estação menor e dia grande: "Primavera" cabe em 375 px ao lado dos botões */}
            <p className="flex flex-col items-center leading-tight text-bark" data-testid="game-date" aria-label={formatDay(date)}>
              <span className="text-xl font-bold">{SEASON_LABEL[date.season]}</span>{" "}
              <span className="text-4xl font-extrabold">{date.day}</span>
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
        <label className="flex items-center justify-center gap-2 border-t border-soil/10 px-4 py-2 text-sm text-soil">
          Hora no jogo
          <select
            aria-label="Hora no jogo"
            className="min-h-10 rounded-lg bg-cream px-2 ring-1 ring-soil/20"
            value={farm.time ?? ""}
            onChange={(e) => void setGameTime(farm.id, e.target.value ? Number(e.target.value) : null)}
          >
            <option value="">não marcada</option>
            {Array.from({ length: 20 }, (_, i) => (6 + i) * 100).map((h) => (
              <option key={h} value={h}>
                {formatTime(h)}
              </option>
            ))}
          </select>
          {farm.time != null && (
            <Link to="/peixes" className="font-semibold text-leaf underline">
              peixes agora
            </Link>
          )}
        </label>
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

      <LuckCard />

      <HarvestsCard />

      <ClintCard />

      <FruitTreesCard />

      {/* Aniversário */}
      {todayBirthdays.map((v) => (
        <BirthdayCard key={v.id} villager={v} spoilers={spoilers} heading="Aniversário hoje" />
      ))}
      {nextBirthday && (
        <BirthdayCard
          villager={nextBirthday.item}
          spoilers={spoilers}
          heading={
            nextBirthday.inDays === 1
              ? "Aniversário amanhã · guarde um presente"
              : `Próximo aniversário · ${formatDay(nextBirthday.date)}, ${relativeDays(nextBirthday.inDays)}`
          }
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

      <WeatherTips />

      <WeekSummary />

      <SeasonEndCard />

      <PlantingDeadlines />

      <NotesCard />
    </div>
  );
}

function BirthdayCard({ villager, spoilers, heading }: { villager: Villager; spoilers: SpoilerContext; heading: string }) {
  const { bundleProgress } = useAppState();
  const keep = useMemo(() => pendingBundleItems(bundlesData, bundleProgress), [bundleProgress]);
  const gifts = useMemo(() => suggestedGifts(spoilers, villager, itemsById, 3, keep), [spoilers, villager, keep]);
  const { hidden } = useMemo(() => filterItems(spoilers, villager.gifts.love.items, itemsById), [spoilers, villager.gifts.love.items]);
  const isToday = heading === "Aniversário hoje";
  const isTomorrow = heading.startsWith("Aniversário amanhã");
  return (
    <Card title={heading} className={isToday ? "ring-2 ring-berry/50" : isTomorrow ? "ring-2 ring-wheat" : ""}>
      <Link to={`/aldeoes/${villager.id}`} className="flex items-center gap-2 text-2xl font-extrabold text-bark underline-offset-4 hover:underline">
        <GameIcon src={villager.image} size={40} />
        {isToday && <span aria-hidden>🎂 </span>}
        {villager.namePt}
      </Link>
      <p className="mb-2 mt-1 text-sm text-soil-light">
        {isToday
          ? "Presentes amados (valem 8× hoje). Toque para marcar:"
          : isTomorrow
            ? "Separe hoje um destes; amanhã ele vale 8×:"
            : "Presentes amados:"}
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
  const { players, activePlayer } = useAppState();
  const [forId, setForId] = useState<number | undefined>(activePlayer?.id);
  const g = useGifting(villager, forId);
  return (
    <div className="space-y-2">
      {players.length > 1 && (
        <div role="radiogroup" aria-label="Presente de quem" className="flex flex-wrap items-center gap-1.5 text-sm">
          <span className="text-soil-light">Presente de:</span>
          {players.map((p) => {
            const on = (forId ?? activePlayer?.id) === p.id;
            return (
              <button
                key={p.id}
                type="button"
                role="radio"
                aria-checked={on}
                onClick={() => setForId(p.id)}
                className={`flex min-h-9 items-center gap-1.5 rounded-full px-3 font-semibold ring-1 ${on ? "bg-soil text-cream ring-soil" : "bg-cream text-soil ring-soil/15"}`}
              >
                <span className="h-2 w-2 rounded-full" style={{ backgroundColor: p.color }} aria-hidden />
                {p.name}
              </button>
            );
          })}
        </div>
      )}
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
      {dayNotes.length > 0 && <NoteList notes={dayNotes} day={today} />}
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
      <FestivalPlan festival={festival} />
    </Card>
  );
}

/** O que comprar e o que levar no festival (loja e regras da wiki). */
function FestivalPlan({ festival }: { festival: Festival }) {
  const { spoilers, bundleProgress } = useAppState();
  const keep = useMemo(() => pendingBundleItems(bundlesData, bundleProgress), [bundleProgress]);
  const [allBring, setAllBring] = useState(false);
  const visible = (id: string) => {
    const i = itemsById.get(id);
    return i && isItemVisible(spoilers, i) ? i : null;
  };
  const shop = festival.shop.flatMap((s) => {
    const item = visible(s.itemId);
    return item ? [{ ...s, item }] : [];
  });
  const bring = festival.bring.flatMap((b) => {
    const item = visible(b.itemId);
    return item ? [{ ...b, item }] : [];
  });
  const shownBring = allBring ? bring : bring.slice(0, 8);
  if (!shop.length && !bring.length && !festival.grange && !festival.giftMultiplier) return null;
  return (
    <div className="mt-3 space-y-2 border-t border-soil/10 pt-2" data-testid="festival-plan">
      {shop.length > 0 && (
        <div>
          <p className="mb-1 text-sm font-semibold text-soil">Na loja do festival</p>
          <ul className="flex flex-wrap gap-1.5">
            {shop.map((s) => (
              <li key={s.itemId} className="inline-flex min-h-10 items-center gap-1.5 rounded-full border border-soil/15 bg-cream px-3 py-1 text-soil">
                <GameIcon src={s.item.image} size={20} className="-ml-1" />
                {itemName(s.item)}
                <span className="text-sm text-soil-light">
                  {s.price.toLocaleString("pt-BR")}
                  {s.currency === "token" ? " estrelas" : "g"}
                  {s.limit ? ` · ${s.limit} por festival` : ""}
                </span>
                {keep.has(s.itemId) && <span className="rounded bg-wheat/50 px-1.5 text-xs font-bold text-bark">pacote</span>}
              </li>
            ))}
          </ul>
        </div>
      )}
      {bring.length > 0 && (
        <div>
          <p className="mb-1 text-sm font-semibold text-soil">Para a sopa: a melhor reação do governador</p>
          <ul className="flex flex-wrap gap-1.5">
            {shownBring.map((b) => (
              <li key={b.itemId} className="inline-flex min-h-10 items-center gap-1.5 rounded-full border border-soil/15 bg-cream px-3 py-1 text-soil">
                <GameIcon src={b.item.image} size={20} className="-ml-1" />
                {itemName(b.item)}
                <span className="text-xs text-soil-light">{b.minQuality === "silver" ? "prata+" : "ouro+"}</span>
              </li>
            ))}
          </ul>
          {bring.length > 8 && (
            <button type="button" onClick={() => setAllBring(!allBring)} className="min-h-10 text-sm font-semibold text-leaf underline">
              {allBring ? "Mostrar menos" : `Ver todos (${bring.length})`}
            </button>
          )}
          <p className="text-xs text-soil-light">Só vale item cru (não cozido). Qualidade, preço e o quanto o item cura contam.</p>
        </div>
      )}
      {festival.grange && (
        <p className="text-sm text-soil">
          Display da fazenda: leve até <strong>{festival.grange.items} itens</strong>, de qualidade e de tipos variados.
          {festival.grange.shared && " No co-op o display é um só; cada jogador fala com o Lewis para receber as estrelas."}
        </p>
      )}
      {festival.giftMultiplier && (
        <p className="text-sm text-soil">
          O presente para o amigo secreto vale <strong>{festival.giftMultiplier}×</strong> a amizade: escolha um que ele ame.
        </p>
      )}
    </div>
  );
}

/** Itens que faltam nos pacotes e saem com a estação, na última semana dela. */
function SeasonEndCard() {
  const { farm, spoilers, bundleProgress } = useAppState();
  const left = DAYS_PER_SEASON - farm.date.day;
  const list = useMemo(() => {
    if (left >= 7) return [];
    const next = SEASONS[(SEASONS.indexOf(farm.date.season) + 1) % SEASONS.length];
    const ccDone = communityCenterComplete(bundlesData, bundleProgress);
    const roomIds = bundlesData.rooms.filter((r) => isRoomVisible(spoilers, r.id, ccDone)).map((r) => r.id);
    const out: { item: Item; bundles: string[] }[] = [];
    for (const e of pendingEntries(bundlesData, roomIds, bundleProgress)) {
      const item = itemsById.get(e.itemId);
      if (!item || !isItemVisible(spoilers, item)) continue;
      if (!leavesWithSeason(item, fishByItemId.get(item.id), farm.date.season, next)) continue;
      const name = e.bundle.namePt ?? e.bundle.nameEn;
      const found = out.find((o) => o.item.id === item.id);
      if (found) {
        if (!found.bundles.includes(name)) found.bundles.push(name);
      } else out.push({ item, bundles: [name] });
    }
    return out;
  }, [left, farm.date.season, bundleProgress, spoilers]);
  if (!list.length) return null;
  return (
    <Card
      title={left === 0 ? "Último dia da estação" : `A estação acaba em ${left} ${left === 1 ? "dia" : "dias"}`}
      className="ring-2 ring-wheat"
      action={<Link to="/pacotes" className="text-sm font-semibold text-leaf">Pacotes →</Link>}
    >
      <p className="mb-2 text-sm text-soil-light">Faltam nos pacotes e só voltam no ano que vem:</p>
      <ul className="space-y-1" data-testid="season-end">
        {list.map(({ item, bundles }) => (
          <li key={item.id} className="flex items-center justify-between gap-2">
            <span className="flex items-center gap-2 font-semibold text-bark">
              <GameIcon src={item.image} size={24} />
              {itemName(item)}
            </span>
            <span className="text-right text-xs text-soil">{bundles.join(", ")}</span>
          </li>
        ))}
      </ul>
    </Card>
  );
}

/** Cultivos da estação cujo último dia para plantar (sem fertilizante) é hoje ou nos próximos 3 dias. */
function PlantingDeadlines() {
  const { farm, spoilers, bundleProgress } = useAppState();
  const keep = useMemo(() => pendingBundleItems(bundlesData, bundleProgress), [bundleProgress]);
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
            <span className="font-semibold text-bark">
              {itemName(itemsById.get(crop.harvestItemId)!)}
              {keep.has(crop.harvestItemId) && <span className="ml-1.5 rounded bg-wheat/50 px-1.5 text-xs font-bold text-bark">pacote</span>}
            </span>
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

/** Avisos do clima registrado (não regar, peixes de chuva, tempestade). */
function WeatherTips() {
  const { farm, spoilers } = useAppState();
  const today = weatherOn(farm.forecasts, farm.date);
  const tomorrowDate = nextDay(farm.date);
  const rainFish = rainOnlyFish(fish, farm.date.season)
    .filter((f) => isFishVisible(spoilers, f))
    .map((f) => itemName(itemsById.get(f.itemId)!));
  const tips = weatherTips(farm.date.season, tomorrowDate.season, today, weatherOn(farm.forecasts, tomorrowDate), rainFish);
  if (!tips.length) return null;
  return (
    <Card title="Avisos do clima">
      <ul className="space-y-1.5 text-soil">
        {tips.map((t) => (
          <li key={t.id}>{t.text}</li>
        ))}
      </ul>
    </Card>
  );
}

/** Presentes da semana: quem ainda pode ganhar (com sugestão em um toque) e aniversários dos próximos 7 dias. */
function WeekSummary() {
  const { farm, spoilers, friendships, activePlayer } = useAppState();
  const visible = useMemo(() => villagers.filter((v) => isVillagerVisible(spoilers, v)), [spoilers]);
  const soon = upcomingBirthdays(farm.date, visible, 10).filter((b) => b.inDays <= 7 && b.inDays > 0);
  const gifted = visible.filter((v) => giftsThisWeek(friendships.get(v.id)?.gifts ?? [], farm.date).length > 0).length;
  const pending = giftsPending(visible, friendships, farm.date, activePlayer?.spouseId ?? null);
  const [all, setAll] = useState(false);
  const shown = all ? pending : pending.slice(0, 4);
  const reset = daysUntilGiftReset(farm.date);
  return (
    <Card title="Presentes da semana" action={<Link to="/aldeoes" className="text-sm font-semibold text-leaf">Aldeões →</Link>}>
      <p className="text-soil">
        {activePlayer?.name ?? "Você"} deu presente a <strong>{gifted}</strong> de {visible.length} aldeões nesta semana.{" "}
        <span className={reset === 1 ? "font-semibold text-berry" : "text-soil-light"}>
          {reset === 1 ? "Hoje é o último dia: amanhã (domingo) a semana recomeça." : reset === 7 ? "A semana começou hoje." : `A semana recomeça no domingo, em ${reset} dias.`}
        </span>
      </p>
      {pending.length > 0 ? (
        <div className="mt-3 space-y-3" data-testid="gifts-pending">
          <p className="text-sm text-soil-light">Ainda podem ganhar presente (toque no item para marcar):</p>
          {shown.map((p) => (
            <PendingGift key={p.villager.id} villager={p.villager} />
          ))}
          {pending.length > 4 && (
            <button type="button" onClick={() => setAll(!all)} className="min-h-10 text-sm font-semibold text-leaf underline">
              {all ? "Mostrar menos" : `Ver todos (${pending.length})`}
            </button>
          )}
        </div>
      ) : (
        gifted === 0 && (
          <p className="mt-1 text-sm text-soil-light">Marque corações ou presentes na página de cada aldeão para ver aqui quem falta presentear.</p>
        )
      )}
      {soon.length > 0 && (
        <>
          <p className="mt-3 text-xs font-semibold uppercase tracking-wide text-soil-light">Aniversários nos próximos 7 dias</p>
          <ul className="mt-1 space-y-1">
            {soon.map((b) => (
              <li key={b.item.id}>
                <Link to={`/aldeoes/${b.item.id}`} className="flex items-center justify-between gap-2">
                  <span className="flex items-center gap-2 font-semibold text-bark">
                    <GameIcon src={b.item.image} size={24} />
                    {b.item.namePt}
                  </span>
                  <span className="text-sm text-soil-light">
                    {formatDay(b.date)} · {relativeDays(b.inDays)}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </>
      )}
    </Card>
  );
}

/** Uma linha de "ainda podem ganhar": aldeão, presentes da semana e 2 sugestões (amados, sem itens dos pacotes primeiro). */
function PendingGift({ villager }: { villager: Villager }) {
  const { spoilers, bundleProgress } = useAppState();
  const keep = useMemo(() => pendingBundleItems(bundlesData, bundleProgress), [bundleProgress]);
  const gifts = useMemo(() => suggestedGifts(spoilers, villager, itemsById, 2, keep), [spoilers, villager, keep]);
  const g = useGifting(villager);
  return (
    <div className="space-y-1.5 rounded-xl bg-cream/60 p-2 ring-1 ring-soil/10">
      <div className="flex items-center justify-between gap-2">
        <Link to={`/aldeoes/${villager.id}`} className="flex items-center gap-2 font-semibold text-bark">
          <GameIcon src={villager.image} size={28} />
          {villager.namePt}
        </Link>
        <span className="text-sm text-soil">
          <span className="text-berry" aria-hidden>♥</span> {g.hearts}
        </span>
      </div>
      {gifts.length > 0 && <GiftChips items={gifts} g={g} tone="love" />}
      <GiftStatus g={g} />
    </div>
  );
}
