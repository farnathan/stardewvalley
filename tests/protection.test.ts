import "fake-indexeddb/auto";
import { describe, expect, it } from "vitest";
import { ensureSetup, setHearts } from "../src/db/actions.ts";
import { trackChanges } from "../src/db/changeTracking.ts";
import { CompanionDB } from "../src/db/db.ts";
import { villagers } from "../src/data/index.ts";
import {
  daysSince,
  readReminderState,
  recordBackup,
  recordChange,
  REMIND_AFTER_DAYS,
  shouldRemind,
  snooze,
  SNOOZE_DAYS,
} from "../src/lib/backupReminder.ts";
import { ensurePersistentStorage } from "../src/lib/storage.ts";

const DAY = 24 * 60 * 60 * 1000;
function memoryStorage() {
  const m = new Map<string, string>();
  return {
    getItem: (k: string) => m.get(k) ?? null,
    setItem: (k: string, v: string) => void m.set(k, v),
    removeItem: (k: string) => void m.delete(k),
  };
}

describe("lembrete de backup", () => {
  it("não lembra sem marcações", () => {
    const s = memoryStorage();
    expect(shouldRemind(readReminderState(s), 100 * DAY)).toBe(false);
  });

  it(`lembra quando a marcação mais antiga sem backup tem ${REMIND_AFTER_DAYS} dias`, () => {
    const s = memoryStorage();
    recordChange(s, 10 * DAY);
    recordChange(s, 15 * DAY);
    expect(shouldRemind(readReminderState(s), (10 + REMIND_AFTER_DAYS) * DAY - 1)).toBe(false);
    expect(shouldRemind(readReminderState(s), (10 + REMIND_AFTER_DAYS) * DAY)).toBe(true);
  });

  it("backup zera; marcar de novo recomeça a contagem", () => {
    const s = memoryStorage();
    recordChange(s, 1 * DAY);
    recordBackup(s, 9 * DAY);
    expect(shouldRemind(readReminderState(s), 30 * DAY)).toBe(false);
    recordChange(s, 20 * DAY);
    expect(shouldRemind(readReminderState(s), 26 * DAY)).toBe(false);
    expect(shouldRemind(readReminderState(s), 27 * DAY)).toBe(true);
    expect(daysSince(9 * DAY, 27 * DAY)).toBe(18);
  });

  it(`"lembrar depois" adia ${SNOOZE_DAYS} dias`, () => {
    const s = memoryStorage();
    recordChange(s, 0 + 1);
    snooze(s, 10 * DAY);
    expect(shouldRemind(readReminderState(s), 12 * DAY)).toBe(false);
    expect(shouldRemind(readReminderState(s), (10 + SNOOZE_DAYS) * DAY)).toBe(true);
  });

  it("marcações no banco registram o horário; a criação da fazenda inicial não", async () => {
    const db = new CompanionDB("protection-1");
    const s = memoryStorage();
    await ensureSetup(db);
    trackChanges(db, s, () => 5 * DAY);
    expect(readReminderState(s).lastChangeAt).toBeNull();
    const settings = (await db.settings.get("app"))!;
    await setHearts(settings.activeFarmId!, settings.activePlayerId, villagers[0], 3, db);
    expect(readReminderState(s).lastChangeAt).toBe(5 * DAY);
  });
});

describe("armazenamento permanente", () => {
  it("pede quando ainda não tem; não pede de novo se já tem", async () => {
    let asked = 0;
    expect(await ensurePersistentStorage({ persisted: async () => false, persist: async () => (asked++, true) })).toBe("granted");
    expect(asked).toBe(1);
    expect(await ensurePersistentStorage({ persisted: async () => true, persist: async () => (asked++, true) })).toBe("granted");
    expect(asked).toBe(1);
  });

  it("negado, sem suporte ou com erro", async () => {
    expect(await ensurePersistentStorage({ persisted: async () => false, persist: async () => false })).toBe("denied");
    expect(await ensurePersistentStorage(undefined)).toBe("unsupported");
    expect(await ensurePersistentStorage({ persisted: async () => { throw new Error("x"); }, persist: async () => true })).toBe("denied");
  });
});
