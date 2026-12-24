import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { Card } from "../../components/Card.tsx";
import { GameIcon } from "../../components/GameIcon.tsx";
import { formatTimeRange } from "../../components/format.ts";
import { HiddenNote, ItemList } from "../../components/ItemChip.tsx";
import { SEASON_TAB, SEASON_TEXT } from "../../components/SeasonChip.tsx";
import { festivals, itemsById, villagers } from "../../data/index.ts";
import type { Season } from "../../data/schema.ts";
import { useAppState } from "../../db/AppState.tsx";
import {
  birthdaysOn,
  DAYS_PER_SEASON,
  festivalsOn,
  formatDay,
  SEASON_LABEL,
  SEASONS,
  nextOccurrence,
  toIndex,
  WEEKDAYS,
  WEEKDAYS_SHORT,
} from "../../lib/calendar.ts";
import { AddNote, NoteList, useDayNotes } from "../notes/Notes.tsx";
import { isDoneOn, occursOn } from "../../lib/notes.ts";
import { isFestivalVisible, isVillagerVisible, suggestedGifts } from "../../lib/spoilers.ts";

const DAYS = Array.from({ length: DAYS_PER_SEASON }, (_, i) => i + 1);
/** As 4 semanas da estação (o dia 1 é segunda), uma linha da grade cada. */
const WEEKS = Array.from({ length: DAYS_PER_SEASON / 7 }, (_, w) => DAYS.slice(w * 7, w * 7 + 7));

export function CalendarPage() {
  const { farm, notes, settings } = useAppState();
  const hasPendingNote = (day: number) => notes.some((n) => occursOn(n, day) && !isDoneOn(n, day));
  const [season, setSeason] = useState<Season>(farm.date.season);
  const [selected, setSelected] = useState<number | null>(null);

  const { visibleVillagers, visibleFestivals } = useVisible();
  const hidden =
    villagers.filter((v) => v.birthday.season === season).length -
    visibleVillagers.filter((v) => v.birthday.season === season).length +
    festivals.filter((f) => f.season === season).length -
    visibleFestivals.filter((f) => f.season === season).length;

  const pickSeason = (s: Season) => {
    setSeason(s);
    setSelected(null);
  };
  const isToday = (day: number) => season === farm.date.season && day === farm.date.day;

  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-bold text-leaf-dark">Calendário</h1>

      <div role="tablist" aria-label="Estação" className="grid grid-cols-4 gap-1 rounded-2xl bg-parchment p-1 ring-1 ring-soil/10">
        {SEASONS.map((s) => (
          <button
            key={s}
            type="button"
            role="tab"
            aria-selected={season === s}
            onClick={() => pickSeason(s)}
            className={`min-h-11 rounded-xl text-sm font-bold ${season === s ? `${SEASON_TAB[s]} shadow` : SEASON_TEXT[s]}`}
          >
            {SEASON_LABEL[s]}
          </button>
        ))}
      </div>

      <div className="rounded-2xl bg-parchment p-2 shadow-sm ring-1 ring-soil/10">
        <div className="grid grid-cols-7 gap-1 pb-1 text-center text-xs font-semibold text-soil-light" aria-hidden>
          {WEEKDAYS_SHORT.map((d) => (
            <div key={d}>{d}</div>
          ))}
        </div>
        {/* dia 1 é segunda: 28 dias = 4 semanas certinhas */}
        <div className="grid grid-cols-7 gap-1" role="grid" aria-label={`Dias de ${SEASON_LABEL[season]}`}>
          {WEEKS.map((week, w) => (
            // cada semana é uma linha da grade (para leitores de tela); "contents" mantém o grid de 7 colunas
            <div key={w} role="row" className="contents">
          {week.map((day) => {
            const b = birthdaysOn({ season, day }, visibleVillagers);
            const f = festivalsOn({ season, day }, visibleFestivals);
            const sel = selected === day;
            return (
              <button
                key={day}
                type="button"
                role="gridcell"
                aria-selected={sel}
                aria-label={`${SEASON_LABEL[season]} ${day}, ${WEEKDAYS[(day - 1) % 7]}${b.length ? `, aniversário de ${b.map((v) => v.namePt).join(" e ")}` : ""}${f.length ? `, ${f.map((x) => x.namePt ?? x.nameEn).join(", ")}` : ""}`}
                onClick={() => setSelected(sel ? null : day)}
                className={`flex min-h-16 flex-col items-center justify-start rounded-xl p-1 text-sm ring-1 transition ${
                  sel ? "bg-leaf text-cream ring-leaf" : f.length ? "bg-wheat/30 ring-wheat" : "bg-cream ring-soil/10"
                } ${isToday(day) && !sel ? "ring-2 ring-berry" : ""}`}
              >
                <span className={`font-bold ${isToday(day) && !sel ? "text-berry" : ""}`}>{day}</span>
                <span className="mt-0.5 flex flex-wrap justify-center text-base leading-none" aria-hidden>
                  {f.length > 0 && "🎪"}
                  {b.length > 0 && (settings.showImages !== false && b[0].image ? <GameIcon src={b[0].image} size={22} /> : "🎂")}
                  {hasPendingNote(toIndex(nextOccurrence(farm.date, { season, day }))) && "📝"}
                </span>
                {b.length > 0 && (
                  <span className={`mt-0.5 w-full truncate text-[0.6rem] leading-tight ${sel ? "text-cream" : "text-soil"}`} aria-hidden>
                    {b[0].namePt}
                  </span>
                )}
              </button>
            );
          })}
            </div>
          ))}
        </div>
      </div>

      {selected ? (
        <DayDetail season={season} day={selected} />
      ) : (
        <SeasonEvents season={season} onSelect={setSelected} />
      )}
      <HiddenNote count={hidden} singular="evento" plural="eventos" />
    </div>
  );
}

/** Hooks de visibilidade compartilhados pela página e pelos painéis. */
function useVisible() {
  const { spoilers } = useAppState();
  return useMemo(
    () => ({
      visibleVillagers: villagers.filter((v) => isVillagerVisible(spoilers, v)),
      visibleFestivals: festivals.filter((f) => isFestivalVisible(spoilers, f)),
    }),
    [spoilers],
  );
}

function DayDetail({ season, day }: { season: Season; day: number }) {
  const { farm, spoilers } = useAppState();
  const { visibleVillagers, visibleFestivals } = useVisible();
  const b = birthdaysOn({ season, day }, visibleVillagers);
  const f = festivalsOn({ season, day }, visibleFestivals);
  const when = nextOccurrence(farm.date, { season, day });
  return (
    <Card title={`O que preparar · ${formatDay({ season, day })}, Ano ${when.year}`}>
      {!b.length && !f.length && <p className="text-soil">Nenhum aniversário ou festival neste dia.</p>}
      <div className="space-y-4">
        {f.map((x) => (
          <div key={x.id}>
            <p className="text-lg font-bold text-bark">🎪 {x.namePt ?? x.nameEn}</p>
            <p className="text-sm text-soil">
              {formatTimeRange(x.time)} · {x.locationPt ?? x.location}
            </p>
          </div>
        ))}
        {b.map((v) => (
          <div key={v.id}>
            <Link to={`/aldeoes/${v.id}`} className="text-lg font-bold text-bark underline-offset-4 hover:underline">
              🎂 {v.namePt}
            </Link>
            <p className="mb-1.5 text-sm text-soil-light">Presentes amados:</p>
            <ItemList items={suggestedGifts(spoilers, v, itemsById, 3)} tone="love" />
          </div>
        ))}
      </div>
      <DayNotes day={toIndex(when)} />
    </Card>
  );
}

function SeasonEvents({ season, onSelect }: { season: Season; onSelect: (day: number) => void }) {
  const { visibleVillagers, visibleFestivals } = useVisible();
  const events = DAYS.flatMap((day) => [
    ...festivalsOn({ season, day }, visibleFestivals)
      .filter((f) => f.startDay === day)
      .map((f) => ({ day, key: f.id, label: `🎪 ${f.namePt ?? f.nameEn}${f.endDay !== f.startDay ? ` (até ${f.endDay})` : ""}` })),
    ...birthdaysOn({ season, day }, visibleVillagers).map((v) => ({ day, key: v.id, label: `🎂 ${v.namePt}` })),
  ]);
  return (
    <Card title={`${SEASON_LABEL[season]}: aniversários e festivais`}>
      <ul className="divide-y divide-soil/10">
        {events.map((e) => (
          <li key={e.key}>
            <button type="button" onClick={() => onSelect(e.day)} className="flex min-h-11 w-full items-center gap-3 text-left">
              <span className="w-7 shrink-0 text-right font-bold text-soil-light">{e.day}</span>
              <span className="text-bark">{e.label}</span>
            </button>
          </li>
        ))}
      </ul>
    </Card>
  );
}

function DayNotes({ day }: { day: number }) {
  const { dayNotes } = useDayNotes(day);
  return (
    <div className="mt-4 border-t border-soil/10 pt-3">
      <h3 className="text-sm font-bold uppercase tracking-wide text-soil-light">Notas</h3>
      {dayNotes.length > 0 && <NoteList notes={dayNotes} day={day} />}
      <AddNote day={day} />
    </div>
  );
}
