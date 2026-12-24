import { useLiveQuery } from "dexie-react-hooks";
import { Link } from "react-router-dom";
import { Card } from "../../components/Card.tsx";
import { GameIcon } from "../../components/GameIcon.tsx";
import { toolsData } from "../../data/tools.ts";
import { setStat } from "../../db/actions.ts";
import { useAppState } from "../../db/AppState.tsx";
import { db } from "../../db/db.ts";
import { formatDay, fromIndex, relativeDays, toIndex } from "../../lib/calendar.ts";
import { clintForPlayers, toolAtKey, toolLevelKey } from "../../lib/tools.ts";

/**
 * Ferramentas com o Clint de todos os jogadores (um usuário marca por todos):
 * quando buscar e "Busquei" em um toque, gravado para o dono da ferramenta.
 */
export function ClintCard() {
  const { farm, players } = useAppState();
  const stats = useLiveQuery(
    () =>
      db.collections
        .where("farmId")
        .equals(farm.id)
        .filter((c) => c.kind === "playerStat" && (c.itemId.startsWith("tool:") || c.itemId.startsWith("toolAt:")))
        .toArray(),
    [farm.id],
  );
  if (!stats) return null;
  const list = clintForPlayers(toolsData.tools, stats, players.map((p) => p.id));
  if (!list.length) return null;
  const today = toIndex(farm.date);
  const anyReady = list.some((c) => c.ready <= today);
  return (
    <Card
      title="Ferreiro"
      className={anyReady ? "ring-2 ring-wheat" : ""}
      action={<Link to="/ferramentas" className="text-sm font-semibold text-leaf">Ferramentas →</Link>}
    >
      <ul className="divide-y divide-soil/10">
        {list.map((c) => {
          const player = players.find((p) => p.id === c.playerId);
          const next = c.tool.levels[c.level + 1];
          const name = next.namePt ?? next.nameEn;
          const ready = c.ready <= today;
          return (
            <li key={c.playerId} className="flex items-center gap-3 py-2">
              <GameIcon src={next.image} size={32} />
              <p className="min-w-0 flex-1 text-bark" data-testid="clint-status">
                {players.length > 1 && (
                  <span className="mr-1 inline-flex items-center gap-1 text-sm font-bold" style={{ color: player?.color }}>
                    <span className="h-2.5 w-2.5 rounded-full" style={{ background: player?.color }} aria-hidden />
                    {player?.name}:
                  </span>
                )}
                <span className="font-semibold">
                  {ready ? `Pode buscar: ${name}` : `${name}: buscar em ${formatDay(fromIndex(c.ready))} (${relativeDays(c.ready - today)})`}
                </span>
              </p>
              {ready && (
                <button
                  type="button"
                  aria-label={`Busquei ${name}${players.length > 1 ? ` de ${player?.name}` : ""}`}
                  className="min-h-11 shrink-0 rounded-xl bg-leaf px-3 text-sm font-bold text-cream active:scale-95"
                  onClick={async () => {
                    // a ferramenta é do jogador dono, não do jogador ativo
                    await setStat(farm.id, c.playerId, "playerStat", toolLevelKey(c.tool.id), c.level + 1);
                    await setStat(farm.id, c.playerId, "playerStat", toolAtKey(c.tool.id), 0);
                  }}
                >
                  Busquei
                </button>
              )}
            </li>
          );
        })}
      </ul>
    </Card>
  );
}
