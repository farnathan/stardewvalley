import "fake-indexeddb/auto";
import { describe, expect, it } from "vitest";
import { addNote, ensureSetup, toggleNote } from "../src/db/actions.ts";
import { CompanionDB } from "../src/db/db.ts";
import { toIndex } from "../src/lib/calendar.ts";
import { isDoneOn, occursOn, toggledDone } from "../src/lib/notes.ts";

const day = (season: "spring" | "summer", d: number) => toIndex({ year: 1, season, day: d });

describe("notas que se repetem", () => {
  it("toda semana: mesmo dia da semana, a partir do dia em que foi criada", () => {
    const n = { day: day("spring", 2), done: false, repeat: "weekly" as const }; // terça
    expect(occursOn(n, day("spring", 2))).toBe(true);
    expect(occursOn(n, day("spring", 9))).toBe(true);
    expect(occursOn(n, day("summer", 2))).toBe(true); // toda estação começa na segunda
    expect(occursOn(n, day("spring", 3))).toBe(false);
    expect(occursOn({ ...n, day: day("spring", 9) }, day("spring", 2))).toBe(false); // antes de criar
  });

  it("todo dia e uma vez", () => {
    expect(occursOn({ day: 5, done: false, repeat: "daily" }, 6)).toBe(true);
    expect(occursOn({ day: 5, done: false }, 6)).toBe(false);
    expect(occursOn({ day: 5, done: false }, 5)).toBe(true);
  });

  it("marcar uma ocorrência não marca as outras", () => {
    const n = { day: 1, done: false, repeat: "daily" as const, doneOn: [] as number[] };
    const after = { ...n, ...toggledDone(n, 3) };
    expect(isDoneOn(after, 3)).toBe(true);
    expect(isDoneOn(after, 4)).toBe(false);
    expect(isDoneOn({ ...after, ...toggledDone(after, 3) }, 3)).toBe(false);
  });

  it("no banco: nota semanal marcada só no dia tocado", async () => {
    const db = new CompanionDB("notes-1");
    await ensureSetup(db);
    const farmId = (await db.settings.get("app"))!.activeFarmId!;
    const id = (await addNote(farmId, day("spring", 1), "comprar sementes", null, db, "weekly"))!;
    await toggleNote(id, db, day("spring", 8));
    const n = (await db.notes.get(id))!;
    expect(n.repeat).toBe("weekly");
    expect(isDoneOn(n, day("spring", 8))).toBe(true);
    expect(isDoneOn(n, day("spring", 15))).toBe(false);
    expect(n.done).toBe(false);
  });
});
