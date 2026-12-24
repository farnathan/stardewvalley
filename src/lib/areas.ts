/**
 * Guia das áreas: escolhe armas e comidas para cada área a partir dos dados da wiki
 * (areas.json). Nada de número do jogo aqui: só ordenar e filtrar.
 */
import type { Areas, BuffStat } from "../data/schema.ts";
import type { Area } from "./spoilers.ts";

export type Weapon = Areas["weapons"][number];
export type Food = Areas["foods"][number];
export type AreaKey = Areas["areas"][number]["id"];

export const BUFF_LABEL: Record<BuffStat, string> = {
  Farming: "Cultivo",
  Fishing: "Pesca",
  Mining: "Mineração",
  Luck: "Sorte",
  Foraging: "Coleta",
  "Max Energy": "Energia máx.",
  Magnetism: "Magnetismo",
  Speed: "Velocidade",
  Defense: "Defesa",
  Attack: "Ataque",
};

/** Bônus que ajudam em cada área de combate e mineração. */
export const AREA_BUFFS: Partial<Record<AreaKey, BuffStat[]>> = {
  mines: ["Speed", "Defense", "Luck", "Mining"],
  skullCavern: ["Speed", "Luck", "Defense", "Attack", "Mining"],
  volcano: ["Defense", "Attack", "Speed"],
};

/** Áreas do modo sem spoilers de onde a arma sai (uma basta para ela aparecer). */
export function weaponAreas(w: Weapon): Area[] {
  const out = new Set<Area>();
  if (w.guild || w.minesChest !== null || w.minesFloors) out.add("mines");
  if (w.skullCavern) out.add("skullCavern");
  if (w.volcano) out.add("island");
  if (w.desert) out.add("desert");
  // vendidas depois da Galaxy Sword, que vem do deserto
  if (w.afterGalaxy) return ["desert"];
  return [...out];
}

/** Andar das Minas a partir do qual dá para conseguir a arma (Guilda, baú ou monstros), ou null. */
export function minesFloor(w: Weapon): number | null {
  const floors = [
    w.guild && !w.afterGalaxy ? (w.guild.afterFloor ?? 0) : null,
    w.minesChest,
    w.minesFloors ? w.minesFloors[0] : null,
  ].filter((x): x is number => x !== null);
  return floors.length ? Math.min(...floors) : null;
}

const avg = (w: Weapon) => (w.damage[0] + w.damage[1]) / 2;

/** Faixas de andares das Minas (de 40 em 40 até o fundo, no andar 120). */
export const MINES_BANDS: readonly [number, number][] = [
  [0, 39],
  [40, 79],
  [80, 120],
];

/** Nas Minas: as armas mais fortes que já dá para ter em cada faixa de andares. */
export function minesWeapons(weapons: readonly Weapon[], perBand = 3): { band: [number, number]; weapons: Weapon[] }[] {
  return MINES_BANDS.map((band) => ({
    band,
    weapons: weapons
      .filter((w) => {
        const f = minesFloor(w);
        return f !== null && f <= band[1];
      })
      .sort((a, b) => avg(b) - avg(a) || a.level - b.level)
      .slice(0, perBand),
  }));
}

/** Para as áreas mais difíceis: as armas mais fortes, das que saem dos lugares liberados. */
export function strongestWeapons(weapons: readonly Weapon[], n = 5, onlyVolcano = false): Weapon[] {
  return weapons
    .filter((w) => !onlyVolcano || w.volcano)
    .sort((a, b) => avg(b) - avg(a))
    .slice(0, n);
}

/** Pratos que mais curam (vida), empatados pela energia. */
export function healingFoods(foods: readonly Food[], n = 4): Food[] {
  return [...foods].sort((a, b) => b.health - a.health || b.energy - a.energy).slice(0, n);
}

/** Os melhores pratos para cada bônus: maior valor, depois mais duração. */
export function buffFoods(foods: readonly Food[], stats: readonly BuffStat[], n = 2): { stat: BuffStat; foods: { food: Food; value: number }[] }[] {
  return stats.map((stat) => ({
    stat,
    foods: foods
      .flatMap((f) => f.buffs.filter((b) => b.stat === stat && b.value > 0).map((b) => ({ food: f, value: b.value })))
      .sort((a, b) => b.value - a.value || (b.food.duration ?? 0) - (a.food.duration ?? 0))
      .slice(0, n),
  }));
}

/** "7min" ou "4min 12s", como a wiki mostra a duração do bônus. */
export function formatDuration(seconds: number | null): string {
  if (!seconds) return "";
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return s ? `${m}min ${s}s` : `${m}min`;
}

/** Chave do andar mais fundo das Minas (contador da fazenda: o elevador é da fazenda). */
export const MINES_FLOOR_KEY = "mines:floor";

/** Próximo baú de recompensa depois do andar alcançado, ou null se já passou de todos. */
export function nextReward<R extends { floor: number }>(rewards: readonly R[], reached: number): R | null {
  return [...rewards].sort((a, b) => a.floor - b.floor).find((r) => r.floor > reached) ?? null;
}

/** A arma já dá para pegar com o andar alcançado (Guilda, baú ou monstros das Minas)? */
export function weaponReady(w: Weapon, reached: number): boolean {
  const f = minesFloor(w);
  return f !== null && f <= reached;
}
