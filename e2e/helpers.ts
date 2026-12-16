import { expect, type Page } from "@playwright/test";

type Season = "spring" | "summer" | "fall" | "winter";

/** Ajusta a data do jogo em Configurações (um campo por vez, como o usuário faz). */
export async function setGameDate(page: Page, d: { season?: Season; day?: number; year?: number }) {
  await page.goto("/config");
  if (d.season) await page.getByLabel("Estação").selectOption(d.season);
  if (d.day) await page.getByLabel("Dia", { exact: true }).selectOption(String(d.day));
  if (d.year) await page.getByLabel("Ano").selectOption(String(d.year));
  if (d.season) await expect(page.getByLabel("Estação")).toHaveValue(d.season);
  if (d.day) await expect(page.getByLabel("Dia", { exact: true })).toHaveValue(String(d.day));
}

export async function openToday(page: Page) {
  await page.goto("/");
  await expect(page.getByTestId("game-date")).toBeVisible();
}

/** A página não rola para o lado na tela de 375 px. */
export async function expectNoHorizontalScroll(page: Page) {
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(375);
}
