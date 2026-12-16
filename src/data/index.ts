/**
 * Dados do jogo (só leitura), gerados por `npm run data` em src/data/<versão>/.
 * Para trocar de versão do jogo, mude só o caminho abaixo.
 */
import bundlesJson from "./1.6/bundles.json";
import festivalsJson from "./1.6/festivals.json";
import itemsJson from "./1.6/items.json";
import metaJson from "./1.6/meta.json";
import universalGiftsJson from "./1.6/universal-gifts.json";
import villagersJson from "./1.6/villagers.json";
import type { BundlesFile, Festival, Item, Meta, UniversalGifts, Villager } from "./schema.ts";

export const items = itemsJson as Item[];
export const villagers = villagersJson as Villager[];
export const universalGifts = universalGiftsJson as UniversalGifts;
export const festivals = festivalsJson as Festival[];
export const bundles = bundlesJson as BundlesFile;
export const meta = metaJson as Meta;

export const itemsById = new Map(items.map((i) => [i.id, i]));
