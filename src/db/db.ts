/**
 * Progresso do usuário no navegador (IndexedDB via Dexie).
 * Nunca guarda dados do jogo: só IDs que apontam para src/data/.
 *
 * O esquema é versionado. Para mudar uma tabela, adicione db.version(n + 1)
 * com .upgrade() que migra os dados; nunca apague o progresso do usuário.
 */
import Dexie, { type EntityTable } from "dexie";
import type { Forecasts, GameDate } from "../lib/calendar.ts";
import type { Area } from "../lib/spoilers.ts";

export interface Farm {
  id: number;
  name: string;
  date: GameDate;
  /** Clima registrado por dia (dateKey). Ver setTomorrowWeather em calendar.ts. */
  forecasts: Forecasts;
  unlockedAreas: Area[];
  createdAt: number;
}

export interface Player {
  id: number;
  farmId: number;
  name: string;
  color: string;
  /** O jogador que é você (quem usa o site). */
  isMe: boolean;
  order: number;
}

export interface Settings {
  key: "app";
  language: "pt-BR";
  spoilerFree: boolean;
  activeFarmId: number | null;
  activePlayerId: number | null;
}

export class CompanionDB extends Dexie {
  farms!: EntityTable<Farm, "id">;
  players!: EntityTable<Player, "id">;
  settings!: EntityTable<Settings, "key">;

  constructor(name = "stardew-companion") {
    super(name);
    this.version(1).stores({
      farms: "++id",
      players: "++id, farmId",
      settings: "key",
    });
  }
}

export const db = new CompanionDB();
