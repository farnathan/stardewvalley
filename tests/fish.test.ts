import { describe, expect, it } from "vitest";
import { festivals, fish } from "../src/data/index.ts";
import type { Weather } from "../src/lib/calendar.ts";
import { isCatchable, matchesWeather, type FishingNow } from "../src/lib/fish.ts";
import { isFishVisible } from "../src/lib/spoilers.ts";

const f = (id: string) => fish.find((x) => x.id === id)!;
const now = (over: Partial<FishingNow> = {}): FishingNow => ({
  date: { year: 1, season: "summer", day: 10 },
  weather: null,
  time: null,
  location: null,
  ...over,
});

describe("dados de peixes", () => {
  it("todo peixe tem local, estação e horário", () => {
    expect(fish.length).toBeGreaterThanOrEqual(60);
    for (const x of fish) {
      expect(x.locations.length, x.id).toBeGreaterThan(0);
      expect(x.seasons.length, x.id).toBeGreaterThan(0);
      for (const t of x.times) expect(t.end, x.id).toBeGreaterThan(t.start);
    }
  });

  it("Baiacu: Verão, sol, 12h às 16h, oceano", () => {
    expect(f("pufferfish")).toMatchObject({ seasons: ["summer"], weather: "sun", times: [{ start: 1200, end: 1600 }] });
    expect(f("pufferfish").locations.map((l) => l.key)).toContain("Ocean");
  });
});

describe("pescável agora", () => {
  it("filtra por estação, clima, hora e local", () => {
    const puffer = f("pufferfish");
    expect(isCatchable(puffer, now({ weather: "sun", time: 1300, location: "Ocean" }), festivals)).toBe(true);
    expect(isCatchable(puffer, now({ time: 1700 }), festivals)).toBe(false);
    expect(isCatchable(puffer, now({ weather: "rain" }), festivals)).toBe(false);
    expect(isCatchable(puffer, now({ location: "Mountain Lake" }), festivals)).toBe(false);
    expect(isCatchable(puffer, now({ date: { year: 1, season: "fall", day: 10 } }), festivals)).toBe(false);
  });

  it("sem clima registrado não filtra pelo clima", () => {
    expect(isCatchable(f("catfish"), now({ date: { year: 1, season: "spring", day: 5 } }), festivals)).toBe(true);
  });

  it("tempestade e chuva verde contam como chuva; neve e vento, não", () => {
    const rain = f("catfish");
    for (const w of ["rain", "storm", "greenRain"] as Weather[]) expect(matchesWeather(rain, w)).toBe(true);
    for (const w of ["sun", "wind", "snow"] as Weather[]) expect(matchesWeather(rain, w)).toBe(false);
  });

  it("peixes do Mercado Noturno só nos dias do mercado", () => {
    const squid = fish.find((x) => x.kind === "nightMarket")!;
    expect(isCatchable(squid, now({ date: { year: 1, season: "winter", day: 16 } }), festivals)).toBe(true);
    expect(isCatchable(squid, now({ date: { year: 1, season: "winter", day: 18 } }), festivals)).toBe(false);
  });

  it("horário que passa da meia-noite (até 2h)", () => {
    const eel = f("eel"); // 16h às 2h
    expect(isCatchable(eel, now({ date: { year: 1, season: "spring", day: 3 }, time: 2500 }), festivals)).toBe(true);
    expect(isCatchable(eel, now({ date: { year: 1, season: "spring", day: 3 }, time: 1000 }), festivals)).toBe(false);
  });
});

describe("spoilers de peixes", () => {
  const ctx = { enabled: true, unlockedAreas: [] as never[], date: { year: 1, season: "summer" as const, day: 1 } };
  it("peixe só do deserto fica escondido; Baiacu (oceano e ilha) aparece", () => {
    expect(isFishVisible(ctx, f("sandfish"))).toBe(false);
    expect(isFishVisible(ctx, f("pufferfish"))).toBe(true);
    expect(isFishVisible({ ...ctx, unlockedAreas: ["desert"] }, f("sandfish"))).toBe(true);
  });
  it("lendários II só com a ilha liberada", () => {
    const l2 = fish.find((x) => x.kind === "legendary2")!;
    expect(isFishVisible(ctx, l2)).toBe(false);
    expect(isFishVisible({ ...ctx, unlockedAreas: ["island"] }, l2)).toBe(true);
  });
});
