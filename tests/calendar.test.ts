import { describe, expect, it } from "vitest";
import { festivals, villagers } from "../src/data/index.ts";
import {
  addDays,
  birthdaysOn,
  dateKey,
  DAYS_PER_SEASON,
  festivalsOn,
  formatDate,
  fromIndex,
  isSunday,
  nextDay,
  parseDateKey,
  previousDay,
  pruneForecasts,
  relativeDays,
  SEASONS,
  setTomorrowWeather,
  toIndex,
  upcomingBirthdays,
  upcomingFestivals,
  weatherOn,
  weekday,
  weekStart,
  type GameDate,
} from "../src/lib/calendar.ts";

const d = (year: number, season: GameDate["season"], day: number): GameDate => ({ year, season, day });

describe("avançar e voltar dias", () => {
  it("Inverno 28 + 1 = Primavera 1 do ano seguinte (critério de aceite)", () => {
    expect(nextDay(d(1, "winter", 28))).toEqual(d(2, "spring", 1));
    expect(nextDay(d(3, "winter", 28))).toEqual(d(4, "spring", 1));
  });

  it("dia 28 passa para o dia 1 da estação seguinte", () => {
    expect(nextDay(d(1, "spring", 28))).toEqual(d(1, "summer", 1));
    expect(nextDay(d(1, "summer", 28))).toEqual(d(1, "fall", 1));
    expect(nextDay(d(1, "fall", 28))).toEqual(d(1, "winter", 1));
  });

  it("voltar um dia desfaz o avanço, inclusive na virada do ano", () => {
    expect(previousDay(d(2, "spring", 1))).toEqual(d(1, "winter", 28));
    expect(previousDay(nextDay(d(1, "fall", 14)))).toEqual(d(1, "fall", 14));
  });

  it("não volta antes de Primavera 1 do Ano 1", () => {
    expect(previousDay(d(1, "spring", 1))).toEqual(d(1, "spring", 1));
  });

  it("um ano tem 112 dias e toIndex/fromIndex são inversos", () => {
    expect(addDays(d(1, "spring", 1), 112)).toEqual(d(2, "spring", 1));
    for (let i = 0; i < 300; i += 7) expect(toIndex(fromIndex(i))).toBe(i);
  });
});

describe("dias da semana", () => {
  it("o dia 1 de toda estação é segunda e o 7 é domingo", () => {
    for (const s of SEASONS) {
      expect(weekday(d(1, s, 1))).toBe(0);
      expect(isSunday(d(1, s, 7))).toBe(true);
      expect(isSunday(d(1, s, 28))).toBe(true);
    }
    expect(weekday(d(1, "spring", 13))).toBe(5); // sábado: Festival do Ovo
  });

  it("a semana começa na segunda", () => {
    expect(weekStart(d(1, "summer", 10))).toEqual(d(1, "summer", 8));
    expect(weekStart(d(1, "summer", 8))).toEqual(d(1, "summer", 8));
  });

  it("formata em português", () => {
    expect(formatDate(d(1, "spring", 13))).toBe("Sábado, Primavera 13 · Ano 1");
    expect(relativeDays(0)).toBe("hoje");
    expect(relativeDays(1)).toBe("amanhã");
    expect(relativeDays(5)).toBe("em 5 dias");
  });

  it("dateKey e parseDateKey são inversos e rejeitam datas inválidas", () => {
    expect(parseDateKey(dateKey(d(3, "fall", 27)))).toEqual(d(3, "fall", 27));
    expect(parseDateKey("1-spring-29")).toBeNull();
    expect(parseDateKey("lixo")).toBeNull();
  });
});

describe("clima registrado", () => {
  it("vale só para o dia seguinte (critério de aceite)", () => {
    const today = d(1, "spring", 5);
    const f = setTomorrowWeather({}, today, "rain");
    expect(weatherOn(f, nextDay(today))).toBe("rain"); // amanhã
    expect(weatherOn(f, today)).toBeNull();
    // avançou o dia: a chuva vale para hoje, e amanhã ainda não tem previsão
    const tomorrow = nextDay(today);
    expect(weatherOn(f, tomorrow)).toBe("rain");
    expect(weatherOn(f, nextDay(tomorrow))).toBeNull();
  });

  it("na virada do ano o clima registrado em Inverno 28 vale para Primavera 1", () => {
    const f = setTomorrowWeather({}, d(1, "winter", 28), "sun");
    expect(weatherOn(f, d(2, "spring", 1))).toBe("sun");
    expect(weatherOn(f, d(1, "spring", 1))).toBeNull();
  });

  it("registrar null apaga e pruneForecasts tira registros antigos", () => {
    const today = d(1, "summer", 20);
    let f = setTomorrowWeather({}, today, "storm");
    f = setTomorrowWeather(f, today, null);
    expect(f).toEqual({});
    const old = { [dateKey(d(1, "summer", 1))]: "rain" as const, [dateKey(d(1, "summer", 19))]: "sun" as const };
    expect(Object.keys(pruneForecasts(old, today))).toEqual([dateKey(d(1, "summer", 19))]);
  });
});

describe("aniversários e festivais", () => {
  it("as 4 estações têm 28 dias e todos os aniversários e festivais dos dados aparecem (critério de aceite)", () => {
    const seenBirthdays = new Set<string>();
    const seenFestivals = new Set<string>();
    for (const s of SEASONS)
      for (let day = 1; day <= DAYS_PER_SEASON; day++) {
        birthdaysOn({ season: s, day }, villagers).forEach((v) => seenBirthdays.add(v.id));
        festivalsOn({ season: s, day }, festivals).forEach((f) => seenFestivals.add(f.id));
      }
    expect(seenBirthdays.size).toBe(villagers.length);
    expect(seenFestivals.size).toBe(festivals.length);
  });

  it("acha aniversário e festival de um dia", () => {
    expect(birthdaysOn({ season: "fall", day: 13 }, villagers).map((v) => v.id)).toEqual(["abigail"]);
    expect(festivalsOn({ season: "spring", day: 13 }, festivals).map((f) => f.id)).toEqual(["egg-festival"]);
    expect(festivalsOn({ season: "winter", day: 16 }, festivals).map((f) => f.id)).toEqual(["night-market"]);
  });

  it("próximo festival e aniversário, contando festivais de vários dias uma vez", () => {
    const next = upcomingFestivals(d(1, "spring", 14), festivals, 2);
    expect(next.map((x) => [x.item.id, x.inDays])).toEqual([
      ["desert-festival", 1],
      ["flower-dance", 10],
    ]);
    const after = upcomingFestivals(d(1, "winter", 26), festivals, 1);
    expect(after[0].item.id).toBe("egg-festival");
    expect(after[0].date).toEqual(d(2, "spring", 13));
    const b = upcomingBirthdays(d(1, "fall", 12), villagers, 1);
    expect(b[0].item.id).toBe("abigail");
    expect(b[0].inDays).toBe(1);
  });
});
