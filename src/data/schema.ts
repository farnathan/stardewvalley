/**
 * Schemas zod dos dados do jogo (src/data/<versão>/*.json).
 * Usados pelo script de dados (npm run data falha se algo não bater)
 * e pelo site, para os tipos.
 */
import { z } from "zod";

/** Endereço de uma imagem na Stardew Valley Wiki, ou null quando a wiki não tem. */
export const WikiImage = z.string().regex(/^https:\/\/stardewvalleywiki\.com\/mediawiki\/images\//).nullable();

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
  category: z.enum(["fish", "crop", "seed", "cooking", "other"]),
  /** Ícone do item na wiki (arte do jogo, © ConcernedApe); carregado direto da wiki. */
  image: WikiImage,
  /** Preço base de venda, quando conhecido. */
  price: z.number().int().nonnegative().nullable(),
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
  /** Ícone pequeno do aldeão (não o retrato). */
  image: WikiImage,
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
  /** Loja do festival (só itens; móveis e decorações ficam de fora). Ouro ou estrelas (Feira). */
  shop: z.array(z.object({ itemId: ItemId, price: z.number().int().positive(), currency: z.enum(["gold", "token"]), limit: z.number().int().positive().nullable() })),
  /** O que levar para a melhor reação (sopa do Luau), com a qualidade mínima. */
  bring: z.array(z.object({ itemId: ItemId, minQuality: z.enum(["silver", "gold"]) })),
  /** Feira: itens no display e se é um só para a fazenda no co-op. */
  grange: z.object({ items: z.number().int().positive(), shared: z.boolean() }).nullable(),
  /** Estrela de Inverno: o presente do amigo secreto vale N× (amizade). */
  giftMultiplier: z.number().int().positive().nullable(),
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
    image: WikiImage,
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

/** Aumentos de velocidade de crescimento que a wiki tabela (fertilizante e Agricultor). */
export const SPEED_STEPS = ["0", "10", "20", "25", "33", "35", "43"] as const;

export const Crop = z.object({
  id: z.string().min(1),
  harvestItemId: ItemId,
  seedItemId: ItemId,
  seasons: z.array(Season).min(1),
  stageDays: z.array(z.number().int().nonnegative()),
  /** Dias até a colheita por aumento de velocidade: "0" (nada), "10" (Speed-Gro ou Agricultor)... */
  growthDays: z.object(Object.fromEntries(SPEED_STEPS.map((k) => [k, z.number().int().positive()])) as Record<
    (typeof SPEED_STEPS)[number],
    z.ZodNumber
  >),
  regrowDays: z.number().int().positive().nullable(),
  sellPrice: z.number().int().positive().nullable(),
  seedPrice: z.number().int().positive().nullable(),
  /** Páginas onde se compra ou acha a semente ("Pierre's General Store", "Oasis"...). */
  seedSources: z.array(z.string()),
  harvestYield: z.number().int().positive(),
  trellis: z.boolean(),
});

/** Fertilizantes de velocidade e quanto aceleram (%), da wiki. */
export const Fertilizer = z.object({
  id: z.enum(["speedGro", "deluxe", "hyper"]),
  itemId: ItemId,
  speed: z.number().int().positive(),
});

export const FishLocation = z.object({
  key: z.string().min(1),
  labelEn: z.string().min(1),
  labelPt: z.string().min(1).nullable(),
  page: z.string().nullable(),
});

export const Fish = z.object({
  id: z.string().min(1),
  itemId: ItemId,
  kind: z.enum(["pole", "nightMarket", "legendary", "legendary2", "crabPot"]),
  locations: z.array(FishLocation).min(1),
  seasons: z.array(Season).min(1),
  times: z.array(z.object({ start: GameTime, end: GameTime })).min(1),
  weather: z.enum(["sun", "rain", "any"]),
  difficulty: z.number().int().positive().nullable(),
  behaviorEn: z.string().nullable(),
  behaviorPt: z.string().nullable(),
  price: z.number().int().positive().nullable(),
});

export const RecipeUnlock = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("starter") }),
  z.object({ kind: z.literal("mail"), villagerId: z.string(), hearts: z.number().int() }),
  z.object({ kind: z.literal("event"), villagerId: z.string(), hearts: z.number().int() }),
  z.object({ kind: z.literal("tv"), season: Season, day: Day, year: z.number().int().min(1) }),
  z.object({ kind: z.literal("skill"), skill: z.enum(["farming", "foraging", "fishing", "mining", "combat"]), level: z.number().int() }),
  z.object({ kind: z.literal("mastery"), skill: z.enum(["farming", "foraging", "fishing", "mining", "combat"]) }),
  z.object({ kind: z.literal("shop"), placeEn: z.string(), placePt: z.string().nullable(), placePage: z.string().nullable(), price: z.number().int() }),
  z.object({ kind: z.literal("other"), textEn: z.string() }),
]);

export const Recipe = z.object({
  id: z.string().min(1),
  itemId: ItemId,
  type: z.literal("cooking"),
  ingredients: z
    .array(
      z.object({
        /** null em ingredientes genéricos ("Qualquer peixe"). */
        itemId: ItemId.nullable(),
        labelPt: z.string().nullable(),
        labelEn: z.string(),
        quantity: z.number().int().positive(),
      }),
    )
    .min(1),
  unlocks: z.array(RecipeUnlock),
});

/**
 * Item de uma coleção. key = itemId quando o item tem ID conhecido; senão "name:<slug>"
 * (ex.: máquinas de criação, que não têm ID na wiki).
 */
export const CollectionEntry = z.object({
  key: z.string().min(1),
  itemId: ItemId.nullable(),
  nameEn: z.string().min(1),
  namePt: z.string().min(1).nullable(),
  image: WikiImage,
});

export const Collections = z.object({
  shipped: z.array(CollectionEntry).min(1),
  fish: z.array(CollectionEntry).min(1),
  museum: z.object({ artifacts: z.array(CollectionEntry).min(1), minerals: z.array(CollectionEntry).min(1) }),
  cooking: z.array(CollectionEntry).min(1),
  crafting: z.array(CollectionEntry).min(1),
});

export const PerfectionCategory = z.object({
  id: z.enum(["shipped", "obelisks", "goldClock", "monsterSlayer", "friends", "farmerLevel", "stardrops", "cooking", "crafting", "fish", "walnuts"]),
  nameEn: z.string(),
  namePt: z.string().nullable(),
  total: z.number().int().positive(),
  /** Peso no total da Perfeição (%). */
  weight: z.number().int().positive(),
  /** Conta crédito parcial (false = só vale quando completo). */
  partial: z.boolean(),
});

/** Receita de criação; key igual à da coleção de criação (itemId ou "name:<slug>"). */
export const CraftingRecipe = z.object({
  key: z.string().min(1),
  itemId: ItemId.nullable(),
  ingredients: z
    .array(z.object({ itemId: ItemId.nullable(), labelPt: z.string().nullable(), labelEn: z.string(), quantity: z.number().int().positive() }))
    .min(1),
  unlocks: z.array(RecipeUnlock),
});

/** Alcance de um aspersor: em cruz (cima, baixo e lados) ou quadrado de lado 2r+1. */
export const Shape = z.object({ kind: z.enum(["plus", "square"]), radius: z.number().int().positive() });

export const Layouts = z.object({
  sprinklers: z
    .array(
      z.object({
        id: z.enum(["sprinkler", "quality", "iridium"]),
        itemId: ItemId.nullable(),
        nameEn: z.string(),
        namePt: z.string().nullable(),
        image: WikiImage,
        shape: Shape,
        /** Alcance com o bico de pressão. */
        nozzleShape: Shape,
        farmingLevel: z.number().int().nullable(),
        ingredients: z.array(z.object({ itemId: ItemId, quantity: z.number().int().positive() })).min(1),
      }),
    )
    .length(3),
  nozzle: z.object({ itemId: ItemId.nullable(), namePt: z.string().nullable(), image: WikiImage }),
  greenhouse: z.object({
    width: z.number().int().positive(),
    height: z.number().int().positive(),
    reference: z.array(
      z.object({ sprinklerId: z.enum(["sprinkler", "quality", "iridium"]), nozzle: z.boolean(), sprinklers: z.number().int(), plants: z.number().int() }),
    ),
    /** Árvores frutíferas na faixa entre a borda de madeira e as paredes. */
    trees: z.object({
      region: z.number().int().positive(),
      gap: z.number().int().positive(),
      clearance: z.number().int().positive(),
      growDays: z.number().int().positive(),
      reference: z.number().int().positive().nullable(),
      /** Imagem da wiki com essa disposição (carregada direto da wiki). */
      referenceImage: WikiImage,
    }),
  }),
  scarecrows: z
    .array(
      z.object({
        id: z.string(),
        itemId: ItemId.nullable(),
        nameEn: z.string(),
        namePt: z.string().nullable(),
        image: WikiImage,
        radius: z.number().int().positive(),
      }),
    )
    .min(1),
});

/** Ferramentas que o Ferreiro melhora; levels[0] é a versão inicial. */
export const Tools = z.object({
  upgradeDays: z.number().int().positive(),
  tools: z
    .array(
      z.object({
        id: z.string().min(1),
        levels: z
          .array(
            z.object({
              nameEn: z.string().min(1),
              namePt: z.string().nullable(),
              image: WikiImage,
              upgrade: z.object({ barItemId: ItemId.nullable(), bars: z.number().int().positive(), price: z.number().int().positive() }).nullable(),
            }),
          )
          .min(2),
      }),
    )
    .length(6),
});

/** Título de página da wiki em inglês -> título em português (locais, lojas, fontes). */
export const PageNames = z.record(z.string(), z.string());

export const LuckId = z.enum(["veryGood", "good", "neutral", "absoluteNeutral", "bad", "veryBad"]);
export const Luck = z.object({
  /** Mensagens do Vidente, da melhor para a pior sorte. */
  levels: z
    .array(z.object({ id: LuckId, messagePt: z.string().nullable(), messageEn: z.string().min(1), images: z.array(WikiImage.unwrap()) }))
    .length(6),
  /** O que a sorte diária afeta (wiki em português). */
  effectsPt: z.array(z.string().min(1)).min(5),
  /** Comidas e bebidas que dão bônus de sorte. */
  foods: z.array(ItemId).min(3),
});

const AreaKey = z.enum(["mines", "skullCavern", "desert", "oasis", "sewers", "island", "volcano"]);
export const BuffStat = z.enum(["Farming", "Fishing", "Mining", "Luck", "Foraging", "Max Energy", "Magnetism", "Speed", "Defense", "Attack"]);
export const Areas = z.object({
  areas: z
    .array(
      z.object({
        id: AreaKey,
        /** Área do modo sem spoilers (spoilers.ts). */
        area: z.enum(["mines", "skullCavern", "desert", "sewers", "island"]),
        page: z.string(),
        namePt: z.string().nullable(),
        introPt: z.string().nullable(),
        introEn: z.string().min(1),
      }),
    )
    .length(7),
  oasis: z.array(z.object({ itemId: ItemId, price: z.number().int().positive() })).min(3),
  /** Nome da Guilda dos Aventureiros em português (onde se compram armas). */
  guildNamePt: z.string().nullable(),
  /** O elevador das Minas para nos andares múltiplos de N. */
  elevatorStep: z.number().int().positive(),
  /** Baús de recompensa das Minas, por andar. */
  minesRewards: z.array(z.object({ floor: z.number().int().positive(), nameEn: z.string(), namePt: z.string().nullable(), image: WikiImage })).min(5),
  weapons: z
    .array(
      z.object({
        id: z.string(),
        nameEn: z.string(),
        namePt: z.string().nullable(),
        image: WikiImage,
        type: z.enum(["sword", "dagger", "club"]),
        level: z.number().int().positive(),
        damage: z.tuple([z.number().int(), z.number().int()]),
        guild: z.object({ price: z.number().int().positive(), afterFloor: z.number().int().nullable() }).nullable(),
        minesChest: z.number().int().nullable(),
        minesFloors: z.tuple([z.number().int(), z.number().int().nullable()]).nullable(),
        skullCavern: z.boolean(),
        volcano: z.boolean(),
        desert: z.boolean(),
        afterGalaxy: z.boolean(),
      }),
    )
    .min(20),
  foods: z
    .array(
      z.object({
        itemId: ItemId,
        energy: z.number().int().positive(),
        health: z.number().int().nonnegative(),
        buffs: z.array(z.object({ stat: BuffStat, value: z.number().int() })),
        duration: z.number().int().positive().nullable(),
      }),
    )
    .min(40),
});

const ArtisanRule = z.object({
  mult: z.number().positive(),
  add: z.number().int().nonnegative(),
  minutes: z.number().int().positive(),
  productItemId: ItemId.nullable(),
});
/** Barril ou jarra (páginas Keg, Preserves Jar, Fruits e Vegetables). */
export const Artisan = z.object({
  wine: ArtisanRule,
  juice: ArtisanRule,
  jelly: ArtisanRule,
  pickles: ArtisanRule,
  kegFixed: z.array(
    z.object({ productItemId: ItemId, ingredientItemId: ItemId, quantity: z.number().int().positive(), price: z.number().int().positive(), minutes: z.number().int().positive() }),
  ),
  fruits: z.array(ItemId).min(5),
  vegetables: z.array(ItemId).min(10),
  kegItemId: ItemId.nullable(),
  jarItemId: ItemId.nullable(),
  /** Profissão Artesão: +N% no artesanato, menos estes itens (óleo, café). */
  artisanPercent: z.number().int().positive(),
  artisanExcept: z.array(ItemId),
});

/** Árvores frutíferas (página Fruit Trees). */
export const FruitTrees = z.object({
  growDays: z.number().int().positive(),
  /** A muda de qualidade cresce N vezes mais rápido. */
  speed: z.object({ silver: z.number().positive(), gold: z.number().positive(), iridium: z.number().positive() }),
  trees: z
    .array(
      z.object({
        id: z.string(),
        saplingItemId: ItemId,
        fruitItemId: ItemId,
        season: Season,
        /** Preço da muda no Pierre; null se não vende lá. */
        price: z.number().int().positive().nullable(),
        /** Área do modo sem spoilers de onde vem a muda (Ilha Gengibre). */
        area: z.enum(["island"]).nullable(),
      }),
    )
    .min(6),
});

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
  crops: z.array(Crop),
  fertilizers: z.array(Fertilizer).length(3),
  fish: z.array(Fish),
  recipes: z.array(Recipe),
  craftingRecipes: z.array(CraftingRecipe),
  pageNames: PageNames,
  collections: Collections,
  layouts: Layouts,
  tools: Tools,
  luck: Luck,
  areas: Areas,
  artisan: Artisan,
  fruitTrees: FruitTrees,
  perfection: z.array(PerfectionCategory).length(11).refine((l) => l.reduce((a, c) => a + c.weight, 0) === 100, "pesos não somam 100%"),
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
export type Crop = z.infer<typeof Crop>;
export type Fertilizer = z.infer<typeof Fertilizer>;
export type Fish = z.infer<typeof Fish>;
export type FishLocation = z.infer<typeof FishLocation>;
export type Recipe = z.infer<typeof Recipe>;
export type RecipeUnlock = z.infer<typeof RecipeUnlock>;
export type CraftingRecipe = z.infer<typeof CraftingRecipe>;
export type Shape = z.infer<typeof Shape>;
export type Layouts = z.infer<typeof Layouts>;
export type Tools = z.infer<typeof Tools>;
export type LuckId = z.infer<typeof LuckId>;
export type Luck = z.infer<typeof Luck>;
export type Areas = z.infer<typeof Areas>;
export type Artisan = z.infer<typeof Artisan>;
export type FruitTrees = z.infer<typeof FruitTrees>;
export type FruitTree = FruitTrees["trees"][number];
export type BuffStat = z.infer<typeof BuffStat>;
export type ItemCategory = Item["category"];
export type CollectionEntry = z.infer<typeof CollectionEntry>;
export type Collections = z.infer<typeof Collections>;
export type PerfectionCategory = z.infer<typeof PerfectionCategory>;
