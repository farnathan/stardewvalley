/**
 * Níveis de habilidade (por jogador, ver coop.ts): o que cada nível libera.
 * As receitas e seus requisitos vêm dos dados do jogo (recipes.json e crafting-recipes.json).
 */
import type { Skill } from "./perfection.ts";

interface WithUnlocks {
  unlocks: readonly ({ kind: string } & Partial<{ skill: string; level: number }>)[];
}

/** Receitas que o nível `level` da habilidade libera. */
export function unlockedAtLevel<T extends WithUnlocks>(list: readonly T[], skill: Skill, level: number): T[] {
  return list.filter((r) => r.unlocks.some((u) => u.kind === "skill" && u.skill === skill && u.level === level));
}

/** Nível de habilidade que a receita pede, ou null se ela vem de outro jeito. */
export function requiredLevel(r: WithUnlocks, skill: Skill): number | null {
  const u = r.unlocks.find((x) => x.kind === "skill" && x.skill === skill);
  return u?.level ?? null;
}

/** Nível guardado do jogador: "playerStat|skill:farming" nas quantidades do AppState. */
export const skillKey = (skill: Skill) => `skill:${skill}`;
