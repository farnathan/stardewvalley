/**
 * Progresso do usuário no navegador (IndexedDB via Dexie).
 * Nunca guarda dados do jogo: só IDs que apontam para src/data/.
 *
 * O esquema é versionado. Para mudar uma tabela, adicione db.version(n + 1)
 * com .upgrade() que migra os dados; nunca apague o progresso do usuário.
 */
import type { LuckMark } from "../lib/luck.ts";
import Dexie, { type EntityTable, type Table } from "dexie";
import type { Forecasts, GameDate } from "../lib/calendar.ts";
import type { GiftEntry } from "../lib/gifts.ts";
import type { Area } from "../lib/spoilers.ts";

export interface Farm {
  id: number;
  name: string;
  date: GameDate;
  /** Clima registrado por dia (dateKey). Ver setTomorrowWeather em calendar.ts. */
  forecasts: Forecasts;
  unlockedAreas: Area[];
  createdAt: number;
  /** Hora do jogo marcada no Hoje (HHMM, 600–2600), ou null. Zera ao mudar de dia. Campo opcional. */
  time?: number | null;
}

export interface Player {
  id: number;
  farmId: number;
  name: string;
  color: string;
  /** O jogador que é você (quem usa o site). */
  isMe: boolean;
  order: number;
  /** Aldeão casado com o jogador (id), se houver. Campo opcional: não muda o esquema. */
  spouseId?: string | null;
  /** Sorte do dia marcada (Vidente da TV). Campo opcional: não muda o esquema. */
  luck?: LuckMark | null;
}

export interface Settings {
  key: "app";
  language: "pt-BR";
  spoilerFree: boolean;
  activeFarmId: number | null;
  activePlayerId: number | null;
  /** Mostrar imagens do jogo (da wiki). Ausente = ligado. Campo opcional: não muda o esquema. */
  showImages?: boolean;
  /** Tema: segue o aparelho (padrão), claro ou escuro. Campo opcional. */
  theme?: "auto" | "light" | "dark";
}

/** Pacote do Centro Comunitário (da fazenda). */
export interface BundleProgress {
  farmId: number;
  bundleId: string;
  /** Posições (índices em bundle.items) já entregues. */
  delivered: number[];
  /** Pacotes do cofre (ouro). */
  paid: boolean;
}

/** Amizade de um jogador com um aldeão (por jogador). */
export interface Friendship {
  farmId: number;
  playerId: number;
  villagerId: string;
  hearts: number;
  /** Presentes dados, com o dia do jogo; a contagem da semana sai daqui. */
  gifts: GiftEntry[];
  /** Histórico de corações: dia do jogo (toIndex) e quantos corações ficou. */
  heartsLog: { day: number; hearts: number }[];
}

/** Tarefa de um dia do jogo (da fazenda), com jogador responsável opcional. */
export interface Note {
  id: number;
  farmId: number;
  /** Dia do jogo (toIndex). */
  day: number;
  text: string;
  playerId: number | null;
  done: boolean;
  createdAt: number;
  /** Repetição (campo opcional): todo dia ou toda semana, a partir de `day`. */
  repeat?: "daily" | "weekly" | null;
  /** Dias (toIndex) em que a nota repetida foi feita. */
  doneOn?: number[];
}

/**
 * Coleções e contadores (Fase 3 e 4). itemId é a key da coleção (src/data/.../collections.json)
 * ou, nos contadores, o nome do contador ("obelisks", "skill:farming"...).
 * playerId 0 = da fazenda (o IndexedDB não aceita null em chave composta).
 */
export type CollectionKind = "fish" | "shipped" | "cooked" | "crafted" | "museum" | "farmStat" | "playerStat";
export const COLLECTION_KINDS: readonly CollectionKind[] = ["fish", "shipped", "cooked", "crafted", "museum", "farmStat", "playerStat"];

export interface CollectionEntry {
  farmId: number;
  playerId: number;
  kind: CollectionKind;
  itemId: string;
  quantity: number;
}

/** Dono "fazenda" nas coleções (ex.: museu). */
export const FARM_OWNER = 0;

/**
 * Plantio registrado (da fazenda): o painel Hoje avisa quando dá para colher.
 * Dias contados como em toIndex (calendar.ts).
 */
export interface Planting {
  id: number;
  farmId: number;
  cropId: string;
  tiles: number;
  plantedDay: number;
  /** Fertilizante de velocidade (FertilizerId de crops.ts). */
  fertilizer: string;
  agriculturist: boolean;
  /** Na estufa nada morre na troca de estação. */
  greenhouse: boolean;
  /** Última colheita (cultivos que rebrotam); null antes da primeira. */
  lastHarvestDay: number | null;
  createdAt: number;
}

/** Área salva no Guia de layout (da fazenda), com o resultado do cálculo na hora de salvar. */
export interface LayoutArea {
  id: number;
  farmId: number;
  name: string;
  width: number;
  height: number;
  border: boolean;
  sprinklerId: "sprinkler" | "quality" | "iridium";
  nozzle: boolean;
  /** id do espantalho (layouts.json) ou null. */
  scarecrowId: string | null;
  sprinklers: number;
  plants: number;
  scarecrows: number;
  createdAt: number;
}

/** Árvore frutífera plantada (da fazenda): o Hoje avisa quando ela cresce. */
export interface FruitTreePlanting {
  id: number;
  farmId: number;
  /** id da árvore em fruit-trees.json. */
  treeId: string;
  /** Dia do plantio (toIndex). */
  plantedDay: number;
  /** Qualidade da muda: 0 normal, 1 prata, 2 ouro, 4 irídio (mudas de qualidade crescem mais rápido). */
  quality: 0 | 1 | 2 | 4;
  /** Quantas mudas iguais plantadas no mesmo dia. */
  count: number;
  greenhouse: boolean;
  createdAt: number;
}

/** Nome corrigido pelo usuário (key = itemId ou "name:<slug>"). */
export interface NameFix {
  key: string;
  namePt: string;
}

export class CompanionDB extends Dexie {
  farms!: EntityTable<Farm, "id">;
  players!: EntityTable<Player, "id">;
  settings!: EntityTable<Settings, "key">;
  bundleProgress!: Table<BundleProgress, [number, string]>;
  friendships!: Table<Friendship, [number, number, string]>;
  notes!: EntityTable<Note, "id">;
  collections!: Table<CollectionEntry, [number, number, string, string]>;
  nameFixes!: EntityTable<NameFix, "key">;
  plantings!: EntityTable<Planting, "id">;
  layoutAreas!: EntityTable<LayoutArea, "id">;
  fruitTrees!: EntityTable<FruitTreePlanting, "id">;

  constructor(name = "stardew-companion") {
    super(name);
    this.version(1).stores({
      farms: "++id",
      players: "++id, farmId",
      settings: "key",
    });
    // Fase 2: tabelas novas de marcação. As da versão 1 continuam iguais,
    // então não há dado para migrar (nenhum .upgrade() necessário).
    this.version(2).stores({
      bundleProgress: "[farmId+bundleId], farmId",
      friendships: "[farmId+playerId+villagerId], farmId, playerId, [farmId+playerId]",
      notes: "++id, farmId, [farmId+day], playerId",
    });
    // Fase 3: coleções (peixes pescados). Tabela nova, nada para migrar.
    this.version(3).stores({
      collections: "[farmId+playerId+kind+itemId], farmId, playerId, [farmId+playerId]",
    });
    // correções de nome feitas no site (valem para todas as fazendas deste aparelho). Tabela nova.
    this.version(4).stores({ nameFixes: "key" });
    // plantios registrados (colheitas no painel Hoje). Tabela nova, nada para migrar.
    this.version(5).stores({ plantings: "++id, farmId" });
    // áreas salvas no Guia de layout. Tabela nova, nada para migrar.
    this.version(6).stores({ layoutAreas: "++id, farmId" });
    // árvores frutíferas plantadas. Tabela nova, nada para migrar.
    this.version(7).stores({ fruitTrees: "++id, farmId" });
  }
}

/** Versão atual do esquema (vai no backup). */
export const SCHEMA_VERSION = 7;

export const db = new CompanionDB();
