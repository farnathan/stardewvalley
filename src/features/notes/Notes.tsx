import { CheckBox } from "../../components/Controls.tsx";
/** Notas: tarefas de um dia do jogo (da fazenda), com jogador responsável opcional. */
import { useState } from "react";
import { addNote, deleteNote, toggleNote } from "../../db/actions.ts";
import { useAppState } from "../../db/AppState.tsx";
import type { Note, Player } from "../../db/db.ts";
import { formatDay, fromIndex, toIndex } from "../../lib/calendar.ts";
import { isDoneOn, occursOn, REPEAT_LABEL, type Repeat } from "../../lib/notes.ts";

/** Lista de notas de um dia (`day`: em que dia marcar as repetidas). */
export function NoteList({ notes, showDate = false, day }: { notes: Note[]; showDate?: boolean; day?: number }) {
  const { players } = useAppState();
  const byId = new Map(players.map((p) => [p.id, p]));
  return (
    <ul className="divide-y divide-soil/10">
      {notes.map((n) => (
        <NoteRow key={n.id} note={n} player={n.playerId ? byId.get(n.playerId) : undefined} showDate={showDate} day={day ?? n.day} />
      ))}
    </ul>
  );
}

function NoteRow({ note, player, showDate, day }: { note: Note; player?: Player; showDate: boolean; day: number }) {
  const done = isDoneOn(note, day);
  return (
    <li className="flex items-center gap-1">
      <button
        type="button"
        role="checkbox"
        aria-checked={done}
        onClick={() => void toggleNote(note.id, undefined, day)}
        className="flex min-h-12 min-w-0 flex-1 items-center gap-3 py-1.5 text-left"
      >
        <CheckBox on={done} />
        <span className="min-w-0">
          <span className={`block break-words ${done ? "text-soil-light line-through" : "text-bark"}`}>{note.text}</span>
          <span className="flex flex-wrap gap-x-2 text-xs text-soil-light">
            {showDate && <span>{formatDay(fromIndex(note.day))}</span>}
            {note.repeat && <span>🔁 {REPEAT_LABEL[note.repeat]}</span>}
            {player && (
              <span className="flex items-center gap-1">
                <span className="h-2 w-2 rounded-full" style={{ backgroundColor: player.color }} aria-hidden />
                {player.name}
              </span>
            )}
          </span>
        </span>
      </button>
      <button
        type="button"
        aria-label={`Apagar nota: ${note.text}`}
        onClick={() => void deleteNote(note.id)}
        className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg text-xl text-soil-light"
      >
        ×
      </button>
    </li>
  );
}

/** Campo para adicionar uma nota no dia (com responsável opcional). */
export function AddNote({ day }: { day: number }) {
  const { farm, players } = useAppState();
  const [text, setText] = useState("");
  const [playerId, setPlayerId] = useState<number | null>(null);
  const [repeat, setRepeat] = useState<Repeat | null>(null);
  return (
    <form
      className="mt-2 space-y-2"
      onSubmit={(e) => {
        e.preventDefault();
        void addNote(farm.id, day, text, playerId, undefined, repeat);
        setText("");
      }}
    >
      <div className="flex gap-2">
        <input
          aria-label="Nova nota"
          className="min-h-11 min-w-0 flex-1 rounded-xl bg-cream px-3 text-bark ring-1 ring-soil/20 focus:outline-none focus:ring-2 focus:ring-leaf"
          placeholder="Ex.: comprar sementes de morango"
          maxLength={200}
          value={text}
          onChange={(e) => setText(e.target.value)}
        />
        <button type="submit" disabled={!text.trim()} className="min-h-11 shrink-0 rounded-xl bg-leaf px-4 font-semibold text-cream disabled:opacity-40">
          Anotar
        </button>
      </div>
      <div role="radiogroup" aria-label="Repetir" className="flex flex-wrap gap-1.5 text-sm">
        {(
          [
            [null, "Uma vez"],
            ["weekly", "Toda semana"],
            ["daily", "Todo dia"],
          ] as const
        ).map(([id, label]) => (
          <button
            key={label}
            type="button"
            role="radio"
            aria-checked={repeat === id}
            onClick={() => setRepeat(id)}
            className={`min-h-9 rounded-full px-3 font-semibold ring-1 ${repeat === id ? "bg-soil text-cream ring-soil" : "bg-cream text-soil ring-soil/15"}`}
          >
            {label}
          </button>
        ))}
      </div>
      {players.length > 1 && (
        <div role="radiogroup" aria-label="Responsável" className="flex flex-wrap gap-1.5 text-sm">
          {[null, ...players].map((p) => {
            const id = p?.id ?? null;
            const on = playerId === id;
            return (
              <button
                key={id ?? "todos"}
                type="button"
                role="radio"
                aria-checked={on}
                onClick={() => setPlayerId(id)}
                className={`flex min-h-9 items-center gap-1.5 rounded-full px-3 font-semibold ring-1 ${
                  on ? "bg-soil text-cream ring-soil" : "bg-cream text-soil ring-soil/15"
                }`}
              >
                {p && <span className="h-2 w-2 rounded-full" style={{ backgroundColor: p.color }} aria-hidden />}
                {p ? p.name : "Qualquer um"}
              </button>
            );
          })}
        </div>
      )}
    </form>
  );
}

/** Notas do dia, ou pendentes de dias anteriores. */
export function useDayNotes(day: number) {
  const { notes, farm } = useAppState();
  const today = toIndex(farm.date);
  return {
    dayNotes: notes.filter((n) => occursOn(n, day)),
    // pendentes de dias anteriores: só as notas de uma vez (as repetidas voltam sozinhas)
    overdue: day === today ? notes.filter((n) => !n.repeat && n.day < today && !n.done) : [],
  };
}
