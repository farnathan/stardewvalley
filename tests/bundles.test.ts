import { describe, expect, it } from "vitest";
import { bundles as data } from "../src/data/index.ts";
import { bundleStatus, communityCenterComplete, fillBundle, roomStatus, toggleDelivered } from "../src/lib/bundles.ts";
import { isRoomVisible } from "../src/lib/spoilers.ts";

const bundle = (id: string) => data.bundles.find((b) => b.id === id)!;
const p = (bundleId: string, delivered: number[], paid = false) => ({ bundleId, delivered, paid });

describe("pacotes (critério de aceite)", () => {
  it("marcar o último item exigido conclui o pacote", () => {
    const b = bundle("spring-foraging"); // 4 itens, 4 vagas
    let delivered: number[] = [];
    for (const i of [0, 1, 2]) delivered = toggleDelivered(b, delivered, i);
    expect(bundleStatus(b, p(b.id, delivered)).complete).toBe(false);
    delivered = toggleDelivered(b, delivered, 3);
    const s = bundleStatus(b, p(b.id, delivered));
    expect(s).toMatchObject({ complete: true, filled: 4, slots: 4 });
    expect(b.reward).toBeTruthy();
  });

  it("com mais itens do que vagas, qualquer combinação que preencha as vagas conta", () => {
    const b = bundle("crab-pot"); // 10 itens, 5 vagas
    expect(b.items.length).toBeGreaterThan(b.slots);
    for (const combo of [
      [0, 1, 2, 3, 4],
      [5, 6, 7, 8, 9],
      [0, 2, 4, 6, 8],
    ]) {
      let delivered: number[] = [];
      for (const i of combo) delivered = toggleDelivered(b, delivered, i);
      expect(bundleStatus(b, p(b.id, delivered)).complete).toBe(true);
    }
  });

  it("com o pacote completo, não entra item a mais; desmarcar reabre", () => {
    const b = bundle("crab-pot");
    const full = [0, 1, 2, 3, 4];
    expect(toggleDelivered(b, full, 7)).toEqual(full);
    const reopened = toggleDelivered(b, full, 2);
    expect(bundleStatus(b, p(b.id, reopened)).complete).toBe(false);
  });

  it("concluir pacote preenche as vagas; cofre conclui pago", () => {
    const b = bundle("artisan");
    expect(bundleStatus(b, p(b.id, fillBundle(b, [11]))).complete).toBe(true);
    expect(fillBundle(b, [11])).toContain(11);
    const vault = bundle("vault-2500");
    expect(bundleStatus(vault, undefined).complete).toBe(false);
    expect(bundleStatus(vault, p(vault.id, [], true)).complete).toBe(true);
  });

  it("ignora posições inválidas", () => {
    const b = bundle("spring-foraging");
    expect(bundleStatus(b, p(b.id, [0, 99, -1])).filled).toBe(1);
    expect(toggleDelivered(b, [], 99)).toEqual([]);
  });
});

describe("salas", () => {
  it("sala concluída quando todos os pacotes concluem; Centro Comunitário libera o Mercado Joja", () => {
    const progress = new Map<string, ReturnType<typeof p>>();
    const ctx = { enabled: true, unlockedAreas: [], date: { year: 1, season: "spring" as const, day: 1 } };
    expect(isRoomVisible(ctx, "abandoned-jojamart", communityCenterComplete(data, progress))).toBe(false);
    for (const b of data.bundles) progress.set(b.id, p(b.id, fillBundle(b, []), !!b.goldCost));
    for (const r of data.rooms) expect(roomStatus(r, data, progress).complete).toBe(true);
    expect(communityCenterComplete(data, progress)).toBe(true);
    expect(isRoomVisible(ctx, "abandoned-jojamart", true)).toBe(true);
    expect(isRoomVisible({ ...ctx, enabled: false }, "abandoned-jojamart", false)).toBe(true);
  });
});

describe("itens que ainda faltam nos pacotes", () => {
  it("lista itens de pacotes abertos que ainda não foram entregues", async () => {
    const { pendingBundleItems } = await import("../src/lib/bundles.ts");
    const b = bundle("spring-foraging");
    const none = pendingBundleItems(data, new Map());
    expect(none.has(b.items[0].itemId)).toBe(true);
    const some = pendingBundleItems(data, new Map([[b.id, p(b.id, [0])]]));
    // o item 0 foi entregue; se ele não estiver em outro pacote aberto, sai da lista
    const elsewhere = data.bundles.some((x) => x.id !== b.id && x.items.some((i) => i.itemId === b.items[0].itemId));
    expect(some.has(b.items[0].itemId)).toBe(elsewhere);
    const done = pendingBundleItems(data, new Map([[b.id, p(b.id, [0, 1, 2, 3])]]));
    expect(done.has(b.items[1].itemId)).toBe(data.bundles.some((x) => x.id !== b.id && x.items.some((i) => i.itemId === b.items[1].itemId)));
  });
});
