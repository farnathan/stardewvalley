import { setActivePlayer } from "../db/actions.ts";
import { useAppState } from "../db/AppState.tsx";

/** Seletor do jogador ativo no topo: um toque troca. Marcações por jogador vão para ele. */
export function PlayerSwitcher() {
  const { players, activePlayer } = useAppState();
  return (
    <div role="radiogroup" aria-label="Jogador ativo" className="flex max-w-[60%] gap-1 overflow-x-auto">
      {players.map((p) => {
        const active = p.id === activePlayer?.id;
        return (
          <button
            key={p.id}
            type="button"
            role="radio"
            aria-checked={active}
            onClick={() => void setActivePlayer(p.id)}
            className={`flex min-h-10 shrink-0 items-center gap-1.5 rounded-full px-3 text-sm font-semibold transition ${
              active ? "bg-cream text-bark shadow" : "bg-leaf-dark/50 text-cream/80"
            }`}
          >
            <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: p.color }} aria-hidden />
            <span className="max-w-24 truncate">{p.name}</span>
          </button>
        );
      })}
    </div>
  );
}
