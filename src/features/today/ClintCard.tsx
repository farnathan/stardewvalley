import { Link } from "react-router-dom";
import { Card } from "../../components/Card.tsx";
import { GameIcon } from "../../components/GameIcon.tsx";
import { toolsData } from "../../data/tools.ts";
import { useAppState } from "../../db/AppState.tsx";
import { formatDay, fromIndex, relativeDays, toIndex } from "../../lib/calendar.ts";
import { atClint, toolAtKey, toolLevelKey } from "../../lib/tools.ts";
import { useToolStats } from "../tools/useToolStats.ts";

/** Ferramenta do jogador ativo com o Clint: quando buscar e "Busquei" em um toque. */
export function ClintCard() {
  const { farm } = useAppState();
  const { stat, set, activePlayer } = useToolStats();
  const clint = atClint(toolsData.tools, stat);
  if (!clint) return null;
  const level = stat(toolLevelKey(clint.tool.id));
  const next = clint.tool.levels[level + 1];
  if (!next) return null;
  const today = toIndex(farm.date);
  const ready = clint.ready <= today;
  const name = next.namePt ?? next.nameEn;
  return (
    <Card
      title={`Ferreiro · ${activePlayer?.name ?? ""}`}
      className={ready ? "ring-2 ring-wheat" : ""}
      action={<Link to="/ferramentas" className="text-sm font-semibold text-leaf">Ferramentas →</Link>}
    >
      <div className="flex items-center gap-3">
        <GameIcon src={next.image} size={32} />
        <p className="min-w-0 flex-1 font-semibold text-bark" data-testid="clint-status">
          {ready ? `Pode buscar: ${name}` : `${name}: buscar em ${formatDay(fromIndex(clint.ready))} (${relativeDays(clint.ready - today)})`}
        </p>
        {ready && (
          <button
            type="button"
            className="min-h-11 shrink-0 rounded-xl bg-leaf px-3 text-sm font-bold text-cream active:scale-95"
            onClick={async () => {
              await set(toolLevelKey(clint.tool.id), level + 1);
              await set(toolAtKey(clint.tool.id), 0);
            }}
          >
            Busquei
          </button>
        )}
      </div>
    </Card>
  );
}
