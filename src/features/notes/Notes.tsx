/** Notas: tarefas de um dia do jogo (da fazenda), com jogador responsável opcional. */
import { useState } from "react";
import { addNote, deleteNote, toggleNote } from "../../db/actions.ts";
import { useAppState } from "../../db/AppState.tsx";
import type { Note, Player } from "../../db/db.ts";
import { formatDay, fromIndex, toIndex } from "../../lib/calendar.ts";

export function NoteList({ notes, showDate = false }: { notes: Note[]; showDate?: boolean }) {
  const { players } = useAppState();
  const byId = new Map(players.map((p) => [p.id, p]));
  return (
    <ul className="divide-y divide-soil/10">
      {notes.map((n) => (
        <NoteRow key={n.id} note={n} player={n.playerId ? byId.get(n.playerId) : undefined} showDate={showDate} />
      ))}
    </ul>
  );
}

function NoteRow({ note, player, showDate }: { note: Note; player?: Player; showDate: boolean }) {
  return (
    <li className="flex items-center gap-1">
      <button
        type="button"
        role="checkbox"
        aria-checked={note.done}
        onClick={() => void toggleNote(note.id)}
        className="flex min-h-12 min-w-0 flex-1 items-center gap-3 py-1.5 text-left"
      >
        <span
          aria-hidden
          className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border-2 font-bold ${
            note.done ? "border-leaf bg-leaf text-cream" : "border-soil/30 bg-cream"
          }`}
        >
          {note.done && "✓"}
        </span>
        <span className="min-w-0">
          <span className={`block break-words ${note.done ? "text-soil-light line-through" : "text-bark"}`}>{note.text}</span>
          <span className="flex flex-wrap gap-x-2 text-xs text-soil-light">
            {showDate && <span>{formatDay(fromIndex(note.day))}</span>}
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
  return (
    <form
      className="mt-2 space-y-2"
      onSubmit={(e) => {
        e.preventDefault();
        void addNote(farm.id, day, text, playerId);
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
    dayNotes: notes.filter((n) => n.day === day),
    overdue: day === today ? notes.filter((n) => n.day < today && !n.done) : [],
  };
}
