/**
 * Cultivos: dias até colher com fertilizante e Agricultor, colheitas até o fim da
 * estação, último dia para plantar e lucro.
 *
 * Os dias de crescimento vêm prontos da wiki (Crop Growth Calendars) para cada
 * aumento de velocidade, então o arredondamento do jogo já está incluído.
 * Um cultivo morre na virada para uma estação que não é dele (wiki, Crops: End of Season).
 */
import type { Crop, Fertilizer as FertilizerData } from "../data/schema.ts";
import { addDays, DAYS_PER_SEASON, SEASONS, toIndex, type GameDate } from "./calendar.ts";

export type FertilizerId = "none" | FertilizerData["id"];

/** Percentual de velocidade da profissão Agricultor. */
export const AGRICULTURIST_SPEED = 10;

export interface GrowthOptions {
  fertilizer: FertilizerId;
  /** Profissão Agricultor: +10% de velocidade. */
  agriculturist: boolean;
}

export const NO_BOOST: GrowthOptions = { fertilizer: "none", agriculturist: false };

/** Fertilizantes dos dados do jogo (fertilizers.json), passados por quem chama. */
let fertilizerSpeeds: ReadonlyMap<string, number> = new Map();
export function setFertilizers(list: readonly FertilizerData[]) {
  fertilizerSpeeds = new Map(list.map((f) => [f.id, f.speed]));
}

/** Dias do plantio até a colheita (o dia do plantio não conta). */
export function growthDays(crop: Crop, opts: GrowthOptions = NO_BOOST): number {
  const fert = opts.fertilizer === "none" ? 0 : fertilizerSpeeds.get(opts.fertilizer);
  if (fert === undefined) throw new Error(`Fertilizante desconhecido: ${opts.fertilizer}`);
  const key = String(fert + (opts.agriculturist ? AGRICULTURIST_SPEED : 0)) as keyof Crop["growthDays"];
  const days = crop.growthDays[key];
  if (days === undefined) throw new Error(`Sem dias de crescimento para +${key}% (${crop.id})`);
  return days;
}

/** Cresce em qualquer estação (só faz sentido em estufa ou vaso). */
export const growsAllYear = (crop: Crop) => crop.seasons.length === SEASONS.length;

/**
 * Último dia em que o cultivo plantado em `plant` ainda está vivo: dia 28 da última
 * estação seguida que é dele (milho plantado no Verão vai até Outono 28).
 * null quando cresce o ano todo, ou quando não é da estação do plantio.
 */
export function seasonEnd(crop: Crop, plant: GameDate): GameDate | null {
  if (growsAllYear(crop) || !crop.seasons.includes(plant.season)) return null;
  let end: GameDate = { ...plant, day: DAYS_PER_SEASON };
  for (;;) {
    const next = addDays(end, 1);
    if (!crop.seasons.includes(next.season)) return end;
    end = addDays(end, DAYS_PER_SEASON);
  }
}

/** Dias de colheita a partir do plantio, até o fim das estações do cultivo. */
export function harvestDates(crop: Crop, plant: GameDate, opts: GrowthOptions = NO_BOOST, limitDays = 112): GameDate[] {
  const end = seasonEnd(crop, plant);
  const lastIndex = end ? toIndex(end) : toIndex(plant) + limitDays;
  if (!end && !growsAllYear(crop)) return [];
  const out: GameDate[] = [];
  let day = toIndex(plant) + growthDays(crop, opts);
  while (day <= lastIndex) {
    out.push(addDays(plant, day - toIndex(plant)));
    if (!crop.regrowDays) break;
    day += crop.regrowDays;
  }
  return out;
}

/** Ainda dá tempo de colher pelo menos uma vez plantando em `plant`? */
export function canStillPlant(crop: Crop, plant: GameDate, opts: GrowthOptions = NO_BOOST): boolean {
  return harvestDates(crop, plant, opts).length > 0;
}

/** Último dia para plantar e ainda colher (a partir da estação de `from`); null se não for da estação. */
export function lastPlantingDate(crop: Crop, from: GameDate, opts: GrowthOptions = NO_BOOST): GameDate | null {
  const end = seasonEnd(crop, from);
  if (!end) return null;
  const last = addDays(end, -growthDays(crop, opts));
  return toIndex(last) >= toIndex({ ...from, day: 1 }) ? last : null;
}

/**
 * Lucro por canteiro plantando em `plant` até o fim das estações do cultivo:
 * cultivos que rebrotam pagam a semente uma vez; os outros são replantados a cada colheita.
 */
export function profitFrom(crop: Crop, plant: GameDate, opts: GrowthOptions = NO_BOOST) {
  const sell = crop.sellPrice ?? 0;
  const seed = crop.seedPrice ?? 0;
  const end = seasonEnd(crop, plant);
  if (!end) return null;
  const days = toIndex(end) - toIndex(plant);
  let harvests = 0;
  let profit = 0;
  if (crop.regrowDays) {
    harvests = harvestDates(crop, plant, opts).length;
    profit = harvests > 0 ? harvests * crop.harvestYield * sell - seed : 0;
  } else {
    const grow = growthDays(crop, opts);
    for (let t = 0; t + grow <= days; t += grow) {
      harvests++;
      profit += crop.harvestYield * sell - seed;
    }
  }
  return { harvests, profit, perDay: days > 0 ? profit / days : 0, knownPrices: crop.sellPrice !== null && crop.seedPrice !== null };
}

/** Lucro por dia de referência: plantando no dia 1 da primeira estação do cultivo. Null sem preço de venda ou de semente. */
export function profitPerDay(crop: Crop, opts: GrowthOptions = NO_BOOST): number | null {
  if (growsAllYear(crop) || crop.sellPrice === null || crop.seedPrice === null) return null;
  const r = profitFrom(crop, { year: 1, season: crop.seasons[0], day: 1 }, opts);
  return r ? r.perDay : null;
}

export interface PlanRow {
  crop: Crop;
  tiles: number;
}

/**
 * Resumo do plano de plantio: canteiros, custo das sementes e lucro estimado plantando
 * em `plant` (lucro por canteiro de profitFrom, que já desconta as sementes).
 */
export function planSummary(rows: readonly PlanRow[], plant: GameDate, opts: GrowthOptions = NO_BOOST) {
  let tiles = 0;
  let seedCost = 0;
  let profit = 0;
  let unknownPrices = false;
  let tooLate = 0;
  for (const { crop, tiles: n } of rows) {
    if (n <= 0) continue;
    tiles += n;
    const r = profitFrom(crop, plant, opts);
    if (!r || r.harvests === 0) {
      tooLate += n;
      continue;
    }
    if (!r.knownPrices) unknownPrices = true;
    // sem rebrota, cada colheita replanta (compra semente de novo)
    seedCost += n * (crop.seedPrice ?? 0) * (crop.regrowDays ? 1 : r.harvests);
    profit += n * r.profit;
  }
  return { tiles, seedCost, profit, unknownPrices, tooLate };
}

/**
 * Lucro por canteiro na estufa em `days` dias (sem estações: nada morre).
 * Semente sem preço de loja: só conta para quem rebrota (paga uma vez, entra como 0 e
 * knownPrices fica false); quem replanta a cada colheita fica sem lucro (null).
 */
export function greenhouseProfit(crop: Crop, opts: GrowthOptions = NO_BOOST, days = 112) {
  if (crop.sellPrice === null || (crop.seedPrice === null && !crop.regrowDays)) return null;
  const sell = crop.sellPrice;
  const seed = crop.seedPrice ?? 0;
  const grow = growthDays(crop, opts);
  let harvests = 0;
  let profit = 0;
  if (crop.regrowDays) {
    for (let d = grow; d <= days; d += crop.regrowDays) harvests++;
    profit = harvests * crop.harvestYield * sell - seed;
  } else {
    harvests = Math.floor(days / grow);
    profit = harvests * (crop.harvestYield * sell - seed);
  }
  return { harvests, profit, perDay: profit / days, knownPrices: crop.seedPrice !== null };
}
