/**
 * Perfeição: percentual de cada requisito e o total.
 *
 * Regras (wiki, Perfection e Qi's Walnut Room):
 * - o total é a soma de (peso × crédito) das 11 categorias;
 * - categorias sem crédito parcial (Herói Matador de Monstros, Frutas-estrela) só contam completas;
 * - no co-op, cada categoria mostra o melhor jogador (sem somar entre jogadores),
 *   menos Nozes Douradas, Obeliscos e Relógio Dourado, que são da fazenda;
 * - Grandes Amigos: máximo de corações é 8 para casáveis e 10 para os outros;
 * - Nível de Fazendeiro: (soma dos níveis das 5 habilidades) ÷ 2, até 25.
 */
import type { PerfectionCategory, Villager } from "../data/schema.ts";

export const SKILLS = ["farming", "mining", "foraging", "fishing", "combat"] as const;
export type Skill = (typeof SKILLS)[number];
export const SKILL_LABEL: Record<Skill, string> = {
  farming: "Cultivo",
  mining: "Mineração",
  foraging: "Coleta",
  fishing: "Pesca",
  combat: "Combate",
};
export const MAX_SKILL_LEVEL = 10;

export interface PlayerProgress {
  playerId: number;
  shipped: number;
  fish: number;
  cooked: number;
  crafted: number;
  /** Aldeões com o máximo de corações (ver friendsAtMax). */
  friends: number;
  /** Soma dos níveis das 5 habilidades (0–50). */
  skillLevels: number;
  stardrops: number;
  monsterSlayer: boolean;
}

export interface FarmProgress {
  obelisks: number;
  goldClock: boolean;
  walnuts: number;
}

/** Corações que contam como "máximo" para a Perfeição. */
export function maxHeartsForPerfection(v: Pick<Villager, "marriageable">): number {
  return v.marriageable ? 8 : 10;
}

export function friendsAtMax(villagers: readonly Villager[], hearts: ReadonlyMap<string, number>): number {
  return villagers.filter((v) => (hearts.get(v.id) ?? 0) >= maxHeartsForPerfection(v)).length;
}

const PLAYER_VALUE: Partial<Record<PerfectionCategory["id"], (p: PlayerProgress, total: number) => number>> = {
  shipped: (p) => p.shipped,
  fish: (p) => p.fish,
  cooking: (p) => p.cooked,
  crafting: (p) => p.crafted,
  friends: (p) => p.friends,
  farmerLevel: (p) => p.skillLevels / 2,
  stardrops: (p) => p.stardrops,
  monsterSlayer: (p, total) => (p.monsterSlayer ? total : 0),
};

export interface CategoryResult {
  category: PerfectionCategory;
  /** Quanto já tem (no melhor jogador, ou na fazenda). */
  value: number;
  /** 0 a 1. */
  ratio: number;
  /** Crédito que entra no total (0 a 1). */
  credit: number;
  /** Jogador que dá o melhor valor (null nas categorias da fazenda). */
  bestPlayerId: number | null;
  perPlayer: { playerId: number; value: number }[] | null;
}

export function categoryResult(c: PerfectionCategory, players: readonly PlayerProgress[], farm: FarmProgress): CategoryResult {
  let value: number;
  let bestPlayerId: number | null = null;
  let perPlayer: CategoryResult["perPlayer"] = null;
  const fn = PLAYER_VALUE[c.id];
  if (fn) {
    perPlayer = players.map((p) => ({ playerId: p.playerId, value: fn(p, c.total) }));
    const best = perPlayer.reduce<{ playerId: number; value: number } | null>((a, b) => (!a || b.value > a.value ? b : a), null);
    value = best?.value ?? 0;
    bestPlayerId = best && best.value > 0 ? best.playerId : null;
  } else if (c.id === "obelisks") value = farm.obelisks;
  else if (c.id === "goldClock") value = farm.goldClock ? 1 : 0;
  else value = farm.walnuts;
  const ratio = Math.min(1, Math.max(0, value / c.total));
  const credit = c.partial ? ratio : ratio >= 1 ? 1 : 0;
  return { category: c, value: Math.min(value, c.total), ratio, credit, bestPlayerId, perPlayer };
}

/** Perfeição total em % (0–100). */
export function perfectionScore(categories: readonly PerfectionCategory[], players: readonly PlayerProgress[], farm: FarmProgress) {
  const results = categories.map((c) => categoryResult(c, players, farm));
  const total = results.reduce((a, r) => a + r.category.weight * r.credit, 0);
  return { total, results };
}
