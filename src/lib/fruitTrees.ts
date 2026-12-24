/**
 * Árvores frutíferas plantadas: quando crescem e quando dão fruta. Dias e aceleração das
 * mudas de qualidade vêm da wiki (fruit-trees.json); datas só via calendar.ts.
 */
import type { FruitTree, FruitTrees, Season } from "../data/schema.ts";
import { fromIndex } from "./calendar.ts";

export type SaplingQuality = 0 | 1 | 2 | 4;
export const QUALITY_LABEL: Record<SaplingQuality, string> = { 0: "normal", 1: "prata", 2: "ouro", 4: "irídio" };

/** Dias até a árvore crescer: a muda de qualidade cresce N vezes mais rápido (arredonda para cima). */
export function daysToGrow(data: Pick<FruitTrees, "growDays" | "speed">, quality: SaplingQuality): number {
  const mult = quality === 1 ? data.speed.silver : quality === 2 ? data.speed.gold : quality === 4 ? data.speed.iridium : 1;
  return Math.ceil(data.growDays / mult);
}

export type TreeStatus =
  | { kind: "growing"; daysLeft: number; readyDay: number }
  | { kind: "fruiting" }
  /** Cresceu, mas não é a estação dela (fora da estufa). */
  | { kind: "waiting"; season: Season };

export function treeStatus(
  data: Pick<FruitTrees, "growDays" | "speed">,
  tree: Pick<FruitTree, "season">,
  p: { plantedDay: number; quality: SaplingQuality; greenhouse: boolean },
  today: number,
): TreeStatus {
  const readyDay = p.plantedDay + daysToGrow(data, p.quality);
  if (today < readyDay) return { kind: "growing", daysLeft: readyDay - today, readyDay };
  if (p.greenhouse || fromIndex(today).season === tree.season) return { kind: "fruiting" };
  return { kind: "waiting", season: tree.season };
}
