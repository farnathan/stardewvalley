import { GameIcon } from "../../components/GameIcon.tsx";
import { itemName } from "../../components/ItemChip.tsx";
import { bundles, festivals, itemsById } from "../../data/index.ts";
import { toolsData } from "../../data/tools.ts";
import { useAppState } from "../../db/AppState.tsx";
import { formatDay, fromIndex, relativeDays, toIndex } from "../../lib/calendar.ts";
import { useToolStats } from "./useToolStats.ts";
import { roomStatus } from "../../lib/bundles.ts";
import { isToolVisible } from "../../lib/spoilers.ts";
import { atClint, nextLevel, pickupDay, remainingCost, toolAtKey, toolLevelKey, type Cost, type Tool } from "../../lib/tools.ts";

const levelName = (l: { namePt: string | null; nameEn: string }) => l.namePt ?? l.nameEn;
/** Rótulo curto do nível: "Inicial", "Cobre", "Aço"... (do nome em português). */
const tierLabel = (tool: Tool, i: number) => levelName(tool.levels[i]).match(/ de (.+)$/)?.[1] ?? "Inicial";
const gold = (n: number) => `${n.toLocaleString("pt-BR")}g`;

export function ToolsPage() {
  const { stat, activePlayer } = useToolStats();
  const { spoilers, bundleProgress } = useAppState();
  const boiler = bundles.rooms.find((r) => r.id === "boiler-room");
  const boilerDone = !!boiler && roomStatus(boiler, bundles, bundleProgress).complete;
  const tools = toolsData.tools.filter((t) =>
    isToolVisible(spoilers, t.id, boilerDone, stat(toolLevelKey(t.id)) > 0 || stat(toolAtKey(t.id)) > 0),
  );
  const clint = atClint(tools, stat);
  const total: Cost = { gold: 0, bars: new Map() };
  for (const t of tools) remainingCost(t, stat(toolLevelKey(t.id)), total);

  return (
    <div className="space-y-4">
      <div className="flex items-baseline justify-between gap-2">
        <h1 className="text-2xl font-bold text-leaf-dark">Ferramentas</h1>
        {activePlayer && <span className="text-sm font-semibold text-soil-light">de {activePlayer.name}</span>}
      </div>
      <p className="text-sm text-soil">
        Toque no nível que a ferramenta já tem. O Clint leva {toolsData.upgradeDays} dias para melhorar e fica com uma ferramenta por vez.
      </p>

      {tools.map((t) => (
        <ToolCard key={t.id} tool={t} busy={clint !== null && clint.tool.id !== t.id} />
      ))}
      {toolsData.tools.length > tools.length && (
        <p className="text-xs text-soil-light">
          {toolsData.tools.length - tools.length === 1 ? "1 ferramenta chega" : `${toolsData.tools.length - tools.length} ferramentas chegam`} mais tarde no
          jogo (oculta pelo modo sem spoilers)
        </p>
      )}

      {total.gold > 0 && (
        <section className="space-y-2 rounded-2xl bg-parchment p-4 ring-1 ring-soil/10" aria-label="Falta para tudo de irídio">
          <h2 className="font-bold text-bark">Falta para deixar tudo no máximo</h2>
          <CostChips cost={total} />
        </section>
      )}
    </div>
  );
}

function CostChips({ cost }: { cost: Cost }) {
  return (
    <ul className="flex flex-wrap gap-1.5">
      <li className="rounded-full border border-soil/15 bg-cream px-2.5 py-1 text-sm font-semibold text-soil">{gold(cost.gold)}</li>
      {[...cost.bars].map(([id, n]) => {
        const item = itemsById.get(id);
        return (
          <li key={id} className="inline-flex items-center gap-1 rounded-full border border-soil/15 bg-cream px-2.5 py-1 text-sm text-soil">
            <GameIcon src={item?.image} size={18} />
            {n}× {item ? itemName(item) : id}
          </li>
        );
      })}
    </ul>
  );
}

function ToolCard({ tool, busy }: { tool: Tool; busy: boolean }) {
  const { farm } = useAppState();
  const { stat, set } = useToolStats();
  const level = Math.min(stat(toolLevelKey(tool.id)), tool.levels.length - 1);
  const current = tool.levels[level];
  const next = nextLevel(tool, level);
  const readyAt = stat(toolAtKey(tool.id));
  const today = toIndex(farm.date);
  const ready = readyAt > 0 ? readyAt - 1 : null;

  const drop = () => void set(toolAtKey(tool.id), pickupDay(today, toolsData.upgradeDays, festivals) + 1);
  const pickUp = async () => {
    await set(toolLevelKey(tool.id), level + 1);
    await set(toolAtKey(tool.id), 0);
  };

  return (
    <section className="space-y-3 rounded-2xl bg-parchment p-4 ring-1 ring-soil/10" aria-label={levelName(tool.levels[0])}>
      <div className="flex items-center gap-3">
        <GameIcon src={current.image} size={36} />
        <div className="min-w-0">
          <h2 className="font-bold text-bark">{levelName(current)}</h2>
          {!next && <p className="text-sm font-semibold text-leaf">No máximo</p>}
        </div>
      </div>

      <div className="flex flex-wrap gap-1.5" role="radiogroup" aria-label={`Nível de ${levelName(tool.levels[0])}`}>
        {tool.levels.map((l, i) => (
          <button
            key={l.nameEn}
            type="button"
            role="radio"
            aria-checked={i === level}
            aria-label={levelName(l)}
            title={levelName(l)}
            onClick={() => void set(toolLevelKey(tool.id), i)}
            className={`flex min-h-12 min-w-14 flex-1 flex-col items-center justify-center rounded-xl px-1 py-1 text-[0.7rem] font-bold leading-tight ring-1 ${
              i === level ? "bg-leaf text-cream ring-leaf" : i < level ? "bg-leaf/10 text-leaf ring-leaf/30" : "bg-cream text-soil ring-soil/15"
            }`}
          >
            <GameIcon src={l.image} size={22} />
            {tierLabel(tool, i)}
          </button>
        ))}
      </div>

      {ready !== null && next ? (
        <div className="rounded-xl bg-wheat/40 p-3">
          <p className="font-semibold text-bark" role="status">
            {ready <= today
              ? `Pode buscar com o Clint: ${levelName(next)}`
              : `Com o Clint: ${levelName(next)}, buscar em ${formatDay(fromIndex(ready))} (${relativeDays(ready - today)})`}
          </p>
          <div className="mt-2 flex gap-2">
            {ready <= today && (
              <button type="button" onClick={() => void pickUp()} className="min-h-11 rounded-xl bg-leaf px-3 text-sm font-bold text-cream">
                Busquei
              </button>
            )}
            <button type="button" onClick={() => void set(toolAtKey(tool.id), 0)} className="min-h-11 rounded-xl bg-cream px-3 text-sm font-semibold text-soil ring-1 ring-soil/20">
              Cancelar
            </button>
          </div>
        </div>
      ) : (
        next?.upgrade && (
          <div className="space-y-2">
            <p className="text-sm text-soil">
              Próximo: <strong className="text-bark">{levelName(next)}</strong>
            </p>
            <CostChips cost={{ gold: next.upgrade.price, bars: new Map(next.upgrade.barItemId ? [[next.upgrade.barItemId, next.upgrade.bars]] : []) }} />
            <button
              type="button"
              disabled={busy}
              onClick={drop}
              className="min-h-11 w-full rounded-xl bg-leaf px-3 text-sm font-bold text-cream disabled:bg-soil/20 disabled:text-soil-light"
            >
              {busy ? "O Clint já está com outra ferramenta" : "Deixei com o Clint hoje"}
            </button>
          </div>
        )
      )}
    </section>
  );
}
