/**
 * Lista de compras única: sementes dos cultivos que faltam nos pacotes, a próxima melhoria
 * de cada ferramenta e o material das áreas salvas no Guia de layout. Só junta o que outras
 * telas já calculam (bundles.ts, tools.ts e layouts.json).
 */
import type { Crop, Layouts } from "../data/schema.ts";
import type { PendingEntry } from "./bundles.ts";

export interface SeedNeed {
  crop: Crop;
  /** Quantos itens colhidos os pacotes ainda pedem. */
  quantity: number;
  bundles: string[];
}

/** Cultivos que faltam nos pacotes e têm semente à venda (com preço e loja na wiki). */
export function bundleSeeds(pending: readonly PendingEntry[], crops: readonly Crop[]): SeedNeed[] {
  const byHarvest = new Map(crops.filter((c) => c.seedPrice && c.seedSources.length).map((c) => [c.harvestItemId, c]));
  const out = new Map<string, SeedNeed>();
  for (const e of pending) {
    const crop = byHarvest.get(e.itemId);
    if (!crop) continue;
    const need = out.get(crop.id) ?? { crop, quantity: 0, bundles: [] };
    need.quantity += e.bundle.items[e.index].quantity;
    const name = e.bundle.namePt ?? e.bundle.nameEn;
    if (!need.bundles.includes(name)) need.bundles.push(name);
    out.set(crop.id, need);
  }
  return [...out.values()];
}

export interface AreaLike {
  sprinklerId: string;
  sprinklers: number;
  nozzle: boolean;
  scarecrows: number;
}

/** Material de todas as áreas salvas: barras dos aspersores, bicos e espantalhos. */
export function areasMaterial(areas: readonly AreaLike[], sprinklers: Layouts["sprinklers"]) {
  const items = new Map<string, number>();
  let nozzles = 0;
  let scarecrows = 0;
  for (const a of areas) {
    const s = sprinklers.find((x) => x.id === a.sprinklerId);
    for (const i of s?.ingredients ?? []) items.set(i.itemId, (items.get(i.itemId) ?? 0) + i.quantity * a.sprinklers);
    if (a.nozzle) nozzles += a.sprinklers;
    scarecrows += a.scarecrows;
  }
  return { items, nozzles, scarecrows };
}
