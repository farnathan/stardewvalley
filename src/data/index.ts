/**
 * Dados do jogo (só leitura), gerados por `npm run data` em src/data/<versão>/.
 * Para trocar de versão do jogo, mude só o caminho abaixo (e em extra.ts).
 * Receitas, coleções e Perfeição ficam em extra.ts: só Busca, Coleções e Perfeição usam,
 * e assim não pesam na primeira abertura (painel Hoje).
 */
import bundlesJson from "./1.6/bundles.json";
import cropsJson from "./1.6/crops.json";
import fertilizersJson from "./1.6/fertilizers.json";
import festivalsJson from "./1.6/festivals.json";
import fishJson from "./1.6/fish.json";
import itemsJson from "./1.6/items.json";
import metaJson from "./1.6/meta.json";
import pageNamesJson from "./1.6/page-names.json";
import universalGiftsJson from "./1.6/universal-gifts.json";
import villagersJson from "./1.6/villagers.json";
import { setFertilizers } from "../lib/crops.ts";
import type {
  BundlesFile,
  Crop,
  Fertilizer,
  Festival,
  Fish,
  Item,
  Meta,
  UniversalGifts,
  Villager,
} from "./schema.ts";

export const items = itemsJson as Item[];
export const villagers = villagersJson as Villager[];
export const universalGifts = universalGiftsJson as UniversalGifts;
export const festivals = festivalsJson as Festival[];
export const bundles = bundlesJson as BundlesFile;
export const crops = cropsJson as Crop[];
export const fertilizers = fertilizersJson as Fertilizer[];
setFertilizers(fertilizers);
export const fish = fishJson as Fish[];
export const pageNames = pageNamesJson as Record<string, string>;
export const meta = metaJson as Meta;

export const itemsById = new Map(items.map((i) => [i.id, i]));
export const villagersById = new Map(villagers.map((v) => [v.id, v]));
export const fishByItemId = new Map(fish.map((f) => [f.itemId, f]));
export const cropByHarvestId = new Map(crops.map((c) => [c.harvestItemId, c]));

/** Nome em português de uma página da wiki (local, loja, fonte); cai no inglês se não houver. */
export const pagePt = (title: string) => pageNames[title] ?? title;
