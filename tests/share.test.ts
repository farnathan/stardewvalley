import "fake-indexeddb/auto";
import { describe, expect, it } from "vitest";
import { addNote, ensureSetup, setHearts, toggleCollected } from "../src/db/actions.ts";
import { exportBackup, parseBackup } from "../src/db/backup.ts";
import { CompanionDB } from "../src/db/db.ts";
import { villagers } from "../src/data/index.ts";
import { backupLink, decodeFromLink, encodedFromHash, encodeForLink, QR_MAX_BYTES } from "../src/lib/share.ts";

describe("link de backup", () => {
  it("codifica e decodifica o mesmo JSON, só com caracteres de URL", async () => {
    const json = JSON.stringify({ app: "stardew-companion", texto: "Chirívia ção ☀️", n: [1, 2, 3] });
    const enc = await encodeForLink(json);
    expect(enc).toMatch(/^[A-Za-z0-9_-]+$/);
    expect(await decodeFromLink(enc)).toBe(json);
  });

  it("monta e lê o link (#backup=...)", async () => {
    const url = backupLink("abc", "https://exemplo.github.io", "/stardewvalley/");
    expect(url).toBe("https://exemplo.github.io/stardewvalley/config#backup=abc");
    expect(encodedFromHash(new URL(url).hash)).toBe("abc");
    expect(encodedFromHash("#outra")).toBeNull();
  });

  it("link corrompido dá erro", async () => {
    await expect(decodeFromLink("isso-nao-e-deflate")).rejects.toThrow();
  });

  it("um backup de fazenda em andamento cabe num QR code e volta igual", async () => {
    const db = new CompanionDB("share-1");
    await ensureSetup(db);
    const s = (await db.settings.get("app"))!;
    const farmId = s.activeFarmId!;
    for (const v of villagers) await setHearts(farmId, s.activePlayerId, v, 4, db);
    for (let i = 0; i < 40; i++) await toggleCollected(farmId, s.activePlayerId, "shipped", `(O)${100 + i}`, db);
    for (let i = 0; i < 10; i++) await addNote(farmId, i, `nota ${i} sobre sementes de morango`, null, db);
    const json = JSON.stringify(await exportBackup(db));
    const url = backupLink(await encodeForLink(json), "https://exemplo.github.io", "/stardewvalley/");
    expect(url.length).toBeLessThan(QR_MAX_BYTES);
    const back = parseBackup(await decodeFromLink(encodedFromHash(new URL(url).hash)!));
    expect(back.ok).toBe(true);
  });
});
