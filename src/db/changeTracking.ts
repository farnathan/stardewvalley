/**
 * Registra o horário de cada mudança de progresso (para o lembrete de backup).
 * Ajustes (jogador ativo, modo sem spoilers) não contam.
 */
import { recordChange } from "../lib/backupReminder.ts";
import type { CompanionDB } from "./db.ts";

export function trackChanges(db: CompanionDB, storage: Pick<Storage, "getItem" | "setItem" | "removeItem">, now = () => Date.now()) {
  const mark = () => {
    try {
      recordChange(storage, now());
    } catch {
      /* localStorage indisponível: sem lembrete, sem quebrar a marcação */
    }
  };
  for (const table of [db.farms, db.players, db.bundleProgress, db.friendships, db.notes, db.collections, db.nameFixes, db.plantings, db.layoutAreas, db.fruitTrees]) {
    table.hook("creating", mark);
    table.hook("updating", mark);
    table.hook("deleting", mark);
  }
}
