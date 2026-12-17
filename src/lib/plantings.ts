/**
 * Plantios registrados: quando dá para colher e quando o cultivo morre.
 *
 * Primeira colheita: dia do plantio + dias de crescimento (com o fertilizante e a
 * profissão do registro). Quem rebrota conta a próxima a partir da última colheita marcada.
 * Fora da estufa, o cultivo morre na virada para uma estação que não é dele (seasonEnd).
 */
import type { Crop } from "../data/schema.ts";
import { fromIndex, toIndex, type GameDate } from "./calendar.ts";
import { growthDays, seasonEnd, type FertilizerId } from "./crops.ts";

export interface PlantingLike {
  cropId: string;
  tiles: number;
  plantedDay: number;
  fertilizer: string;
  agriculturist: boolean;
  greenhouse: boolean;
  lastHarvestDay: number | null;
}

export type PlantingStatus =
  /** Pronto para colher (hoje ou atrasado). */
  | { kind: "ready"; since: number }
  /** Ainda crescendo: colhe em `days` dias. */
  | { kind: "growing"; days: number; on: GameDate }
  /** Não chega a dar a próxima colheita antes de morrer (ou já morreu). */
  | { kind: "dead"; diedOn: GameDate };

/** Dia (índice) da próxima colheita. */
export function nextHarvestDay(p: PlantingLike, crop: Crop): number {
  if (p.lastHarvestDay !== null && crop.regrowDays) return p.lastHarvestDay + crop.regrowDays;
  return p.plantedDay + growthDays(crop, { fertilizer: p.fertilizer as FertilizerId, agriculturist: p.agriculturist });
}

/** Último dia vivo (índice); null na estufa ou se o cultivo cresce o ano todo. */
export function lastAliveDay(p: PlantingLike, crop: Crop): number | null {
  if (p.greenhouse) return null;
  const end = seasonEnd(crop, fromIndex(p.plantedDay));
  // plantado fora da estação dele: morre no fim do próprio dia
  if (!end) return crop.seasons.length === 4 ? null : p.plantedDay;
  return toIndex(end);
}

export function plantingStatus(p: PlantingLike, crop: Crop, today: GameDate): PlantingStatus {
  const now = toIndex(today);
  const next = nextHarvestDay(p, crop);
  const last = lastAliveDay(p, crop);
  // o que já estava pronto antes da virada também se perde
  if (last !== null && (now > last || next > last)) return { kind: "dead", diedOn: fromIndex(last + 1) };
  if (now >= next) return { kind: "ready", since: now - next };
  return { kind: "growing", days: next - now, on: fromIndex(next) };
}

const ORDER = { ready: 0, growing: 1, dead: 2 } as const;

/** Prontos primeiro, depois os que colhem mais cedo; os mortos no fim. */
export function sortByHarvest<T extends PlantingLike>(list: readonly T[], cropOf: (p: T) => Crop | undefined, today: GameDate): T[] {
  const key = (p: T) => {
    const crop = cropOf(p);
    if (!crop) return [3, 0] as const;
    const s = plantingStatus(p, crop, today);
    return [ORDER[s.kind], s.kind === "growing" ? s.days : 0] as const;
  };
  return [...list].sort((a, b) => {
    const ka = key(a);
    const kb = key(b);
    return ka[0] - kb[0] || ka[1] - kb[1];
  });
}
