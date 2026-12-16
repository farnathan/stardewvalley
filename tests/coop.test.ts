import { describe, expect, it } from "vitest";
import { isVisibleTo, MAX_PLAYERS, PLAYER_COLORS, progressOwner, SCOPES, scopeOf } from "../src/lib/coop.ts";

describe("o que é da fazenda e o que é de cada jogador", () => {
  it("segue a wiki (Multiplayer) e o docs/PROJETO.md", () => {
    expect(scopeOf("bundles")).toBe("farm");
    expect(scopeOf("museum")).toBe("farm");
    expect(scopeOf("unlockedAreas")).toBe("farm");
    expect(scopeOf("date")).toBe("farm");
    expect(scopeOf("weather")).toBe("farm");
    expect(scopeOf("notes")).toBe("farm");
    expect(scopeOf("friendships")).toBe("player");
    expect(scopeOf("recipes")).toBe("player");
    expect(scopeOf("fish")).toBe("player");
    expect(scopeOf("shipped")).toBe("player");
  });

  it("marcações por jogador vão para o jogador ativo; as da fazenda não têm dono", () => {
    expect(progressOwner("friendships", 7)).toBe(7);
    expect(progressOwner("bundles", 7)).toBeNull();
    expect(progressOwner("notes", null)).toBeNull();
  });

  it("marcação por jogador sem jogador ativo é um erro", () => {
    expect(() => progressOwner("friendships", null)).toThrow();
  });

  it("o progresso da fazenda vale para todos; o de jogador, só para o dono", () => {
    expect(isVisibleTo("bundles", null, 1)).toBe(true);
    expect(isVisibleTo("friendships", 1, 1)).toBe(true);
    expect(isVisibleTo("friendships", 1, 2)).toBe(false);
  });

  it("todo tipo de marcação tem escopo e há cor para cada um dos 8 jogadores", () => {
    for (const s of Object.values(SCOPES)) expect(["farm", "player"]).toContain(s);
    expect(new Set(PLAYER_COLORS).size).toBeGreaterThanOrEqual(MAX_PLAYERS);
  });
});
