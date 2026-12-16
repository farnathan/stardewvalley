/**
 * Schemas zod dos dados do jogo (src/data/<versão>/*.json).
 * Usados pelo script de dados (npm run data falha se algo não bater)
 * e pelo site, para os tipos.
 */
import { z } from "zod";

/** ID qualificado do jogo, como (O)24 ou (BC)12. */
export const ItemId = z.string().regex(/^\((O|BC|W|H|F|T|B|S|P|TR|FL|WP)\)[\w.'-]+$/, "ID qualificado inválido");
export const Season = z.enum(["spring", "summer", "fall", "winter"]);
export const Day = z.number().int().min(1).max(28);
/** Hora do jogo em HHMM; passa de 2400 depois da meia-noite (2am = 2600). */
export const GameTime = z.number().int().min(600).max(2600);
export const Quality = z.union([z.literal(0), z.literal(1), z.literal(2), z.literal(4)]);

export const Item = z.object({
  id: ItemId,
  nameEn: z.string().min(1),
  namePt: z.string().min(1).nullable(),
  /** Páginas da wiki citadas como fonte (ex.: "The Mines", "Fishing"); usadas pelo modo sem spoilers. */
  sources: z.array(z.string()),
});

export const Taste = z.enum(["love", "like", "neutral", "dislike", "hate"]);
export const TASTES = Taste.options;

export const GiftList = z.object({
  /** Itens do aldeão, já com o efeito dos presentes universais aplicado (como a wiki mostra). */
  items: z.array(ItemId),
  /** A página do aldeão diz "todos os universais" deste gosto (com exceções já tratadas). */
  includesUniversal: z.boolean(),
});

export const Villager = z.object({
  id: z.string().min(1),
  nameEn: z.string().min(1),
  namePt: z.string().min(1),
  birthday: z.object({ season: Season, day: Day }),
  marriageable: z.boolean(),
  gifts: z.object({
    love: GiftList,
    like: GiftList,
    neutral: GiftList,
    dislike: GiftList,
    hate: GiftList,
  }),
});

export const UniversalGifts = z.object({
  love: z.object({ items: z.array(ItemId), groups: z.array(z.string()) }),
  like: z.object({ items: z.array(ItemId), groups: z.array(z.string()) }),
  neutral: z.object({ items: z.array(ItemId), groups: z.array(z.string()) }),
  dislike: z.object({ items: z.array(ItemId), groups: z.array(z.string()) }),
  hate: z.object({ items: z.array(ItemId), groups: z.array(z.string()) }),
});

export const Festival = z.object({
  id: z.string().min(1),
  nameEn: z.string().min(1),
  namePt: z.string().min(1).nullable(),
  season: Season,
  startDay: Day,
  endDay: Day,
  /** Festivais "passivos": lojas abertas e o tempo corre (Feira do Deserto, Mercado Noturno...). */
  passive: z.boolean(),
  location: z.string().min(1),
  locationPt: z.string().min(1).nullable(),
  time: z.object({ start: GameTime, end: GameTime }),
});

export const BundleItem = z.object({
  itemId: ItemId,
  quantity: z.number().int().min(1),
  minQuality: Quality,
  sourceEn: z.string(),
  sourcePt: z.string().nullable(),
});

export const Bundle = z
  .object({
    id: z.string().min(1),
    roomId: z.string().min(1),
    nameEn: z.string().min(1),
    namePt: z.string().min(1).nullable(),
    items: z.array(BundleItem),
    /** Quantos itens bastam para completar (vagas). Igual a items.length quando não há escolha. */
    slots: z.number().int().min(1),
    /** Pacotes do cofre: pagos em ouro, sem itens. */
    goldCost: z.number().int().positive().nullable(),
    reward: z.object({ itemId: ItemId, quantity: z.number().int().min(1) }).nullable(),
  })
  .refine((b) => (b.goldCost ? b.items.length === 0 : b.items.length >= b.slots), {
    message: "pacote com menos itens do que vagas (ou cofre com itens)",
  });

export const Room = z.object({
  id: z.string().min(1),
  nameEn: z.string().min(1),
  namePt: z.string().min(1).nullable(),
  rewardEn: z.string().min(1),
  rewardPt: z.string().min(1).nullable(),
  bundleIds: z.array(z.string()).min(1),
});

export const BundlesFile = z.object({ rooms: z.array(Room), bundles: z.array(Bundle) });

export const Meta = z.object({
  gameVersion: z.string(),
  language: z.literal("pt-BR"),
  generatedAt: z.string(),
  source: z.string(),
  license: z.string(),
});

export const GameData = {
  items: z.array(Item),
  villagers: z.array(Villager),
  universalGifts: UniversalGifts,
  festivals: z.array(Festival),
  bundles: BundlesFile,
  meta: Meta,
};

export type ItemId = z.infer<typeof ItemId>;
export type Season = z.infer<typeof Season>;
export type Item = z.infer<typeof Item>;
export type Taste = z.infer<typeof Taste>;
export type Villager = z.infer<typeof Villager>;
export type UniversalGifts = z.infer<typeof UniversalGifts>;
export type Festival = z.infer<typeof Festival>;
export type Bundle = z.infer<typeof Bundle>;
export type BundleItem = z.infer<typeof BundleItem>;
export type Room = z.infer<typeof Room>;
export type BundlesFile = z.infer<typeof BundlesFile>;
export type Meta = z.infer<typeof Meta>;
