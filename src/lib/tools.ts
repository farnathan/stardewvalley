/**
 * Ferramentas e o Ferreiro (Clint). Cada jogador tem as suas (ver coop.ts: playerStats).
 *
 * Guardado por jogador nos contadores:
 * - "tool:<id>": nível atual (0 = versão inicial; índice em levels);
 * - "toolAt:<id>": dia (toIndex + 1) em que a ferramenta deixada com o Clint fica pronta.
 *
 * Wiki (Blacksmith, "Upgrade Tools"): a melhoria leva `upgradeDays` dias, um nível por vez.
 * Em dia de festival com a loja fechada não dá para buscar: fica para o dia seguinte.
 */
import type { Festival, Tools } from "../data/schema.ts";
import { festivalsOn, fromIndex, type GameDate } from "./calendar.ts";

export type Tool = Tools["tools"][number];
export type ToolLevel = Tool["levels"][number];

export const toolLevelKey = (id: string) => `tool:${id}`;
export const toolAtKey = (id: string) => `toolAt:${id}`;

/** Hora em que o Ferreiro fecha (infobox da wiki: 9:00am to 4:00pm). */
const BLACKSMITH_CLOSE = 1600;

/** A loja do Clint fecha neste dia por causa de um festival na cidade (começa antes de ele fechar). */
export function blacksmithClosedFor(d: GameDate, festivals: readonly Festival[]): boolean {
  return festivalsOn(d, festivals).some((f) => !f.passive && f.time.start < BLACKSMITH_CLOSE);
}

/** Dia (índice) em que dá para buscar a ferramenta deixada em `dropDay`. */
export function pickupDay(dropDay: number, upgradeDays: number, festivals: readonly Festival[]): number {
  let day = dropDay + upgradeDays;
  while (blacksmithClosedFor(fromIndex(day), festivals)) day++;
  return day;
}

/** Próxima melhoria a partir do nível atual, ou null se já está no máximo. */
export function nextLevel(tool: Tool, level: number): ToolLevel | null {
  return tool.levels[level + 1] ?? null;
}

export interface Cost {
  gold: number;
  /** itemId da barra -> quantidade. */
  bars: Map<string, number>;
}

/** Custo das melhorias que faltam (do nível atual até o máximo). */
export function remainingCost(tool: Tool, level: number, into: Cost = { gold: 0, bars: new Map() }): Cost {
  for (const l of tool.levels.slice(level + 1)) {
    if (!l.upgrade) continue;
    into.gold += l.upgrade.price;
    if (l.upgrade.barItemId) into.bars.set(l.upgrade.barItemId, (into.bars.get(l.upgrade.barItemId) ?? 0) + l.upgrade.bars);
  }
  return into;
}

export interface ClintState {
  tool: Tool;
  /** Dia (índice) em que fica pronta. */
  ready: number;
}

/** Ferramenta que o jogador deixou com o Clint (uma por vez), lida dos contadores. */
export function atClint(tools: readonly Tool[], stat: (key: string) => number): ClintState | null {
  for (const tool of tools) {
    const v = stat(toolAtKey(tool.id));
    if (v > 0) return { tool, ready: v - 1 };
  }
  return null;
}

export interface PlayerClint extends ClintState {
  playerId: number;
  /** Nível atual da ferramenta que está com o Clint. */
  level: number;
}

/**
 * Ferramentas com o Clint de todos os jogadores, a partir dos contadores ("playerStat")
 * de cada um. Um usuário marca por todos: o painel mostra os jogadores juntos.
 */
export function clintForPlayers(
  tools: readonly Tool[],
  stats: readonly { playerId: number; itemId: string; quantity: number }[],
  playerIds: readonly number[],
): PlayerClint[] {
  const out: PlayerClint[] = [];
  for (const playerId of playerIds) {
    const mine = new Map(stats.filter((s) => s.playerId === playerId).map((s) => [s.itemId, s.quantity]));
    const stat = (k: string) => mine.get(k) ?? 0;
    const c = atClint(tools, stat);
    if (c && c.tool.levels[stat(toolLevelKey(c.tool.id)) + 1]) out.push({ ...c, playerId, level: stat(toolLevelKey(c.tool.id)) });
  }
  return out;
}
