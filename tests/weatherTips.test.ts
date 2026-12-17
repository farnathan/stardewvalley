import { describe, expect, it } from "vitest";
import { fish } from "../src/data/index.ts";
import { listPt, rainOnlyFish, weatherTips } from "../src/lib/weatherTips.ts";

describe("avisos do clima", () => {
  it("amanhã chove: não precisa regar (menos no inverno)", () => {
    expect(weatherTips("spring", "spring", null, "rain", []).map((t) => t.id)).toEqual(["noWatering"]);
    expect(weatherTips("fall", "winter", null, "snow", [])).toEqual([]);
    expect(weatherTips("summer", "summer", null, "storm", []).map((t) => t.id)).toEqual(["noWatering", "storm"]);
    expect(weatherTips("summer", "summer", null, "greenRain", []).map((t) => t.id)).toEqual(["noWatering", "greenRain"]);
  });

  it("hoje chove: lista os peixes de chuva", () => {
    const [tip] = weatherTips("spring", "spring", "rain", null, ["Bagre", "Enguia"]);
    expect(tip.text).toBe("Hoje chove: dá para pescar Bagre e Enguia.");
  });

  it("sem clima registrado não avisa nada", () => {
    expect(weatherTips("spring", "spring", null, null, ["Bagre"])).toEqual([]);
  });

  it("peixes só de chuva na estação; lista em português", () => {
    const spring = rainOnlyFish(fish, "spring").map((f) => f.id);
    expect(spring).toContain("catfish");
    expect(spring).not.toContain("pufferfish");
    expect(listPt(["A", "B", "C", "D", "E", "F"])).toBe("A, B, C, D e mais 2");
    expect(listPt(["A"])).toBe("A");
  });
});
