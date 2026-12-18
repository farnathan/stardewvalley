import { afterEach, describe, expect, it } from "vitest";
import { displayName, overridesSnippet, setNameFixes } from "../src/lib/names.ts";

describe("correções de nome", () => {
  afterEach(() => setNameFixes(new Map()));

  it("prioriza correção do usuário, depois namePt e por último nameEn", () => {
    const item = { id: "(O)344", namePt: null, nameEn: "Jelly" };
    expect(displayName(item)).toBe("Jelly");

    const itemPt = { id: "(O)24", namePt: "Chirívia", nameEn: "Parsnip" };
    expect(displayName(itemPt)).toBe("Chirívia");

    setNameFixes(new Map([["(O)344", "Geleia"], ["(O)24", "Pastinaca"]]));
    expect(displayName(item)).toBe("Geleia");
    expect(displayName(itemPt)).toBe("Pastinaca");
  });

  it("aceita key quando item não tem id (criação sem ID)", () => {
    const entry = { key: "name:keg", namePt: "Barril", nameEn: "Keg" };
    setNameFixes(new Map([["name:keg", "Barril de Madeira"]]));
    expect(displayName(entry)).toBe("Barril de Madeira");
  });

  it("gera snippet ordenado no formato de overrides.json", () => {
    const json = overridesSnippet(new Map([["(O)351", "Tônico Muscular"], ["(O)344", "Geleia"]]));
    expect(JSON.parse(json)).toEqual({
      itemNamesPt: {
        "(O)344": "Geleia",
        "(O)351": "Tônico Muscular",
      },
    });
    expect(json.indexOf("(O)344")).toBeLessThan(json.indexOf("(O)351"));
  });
});
