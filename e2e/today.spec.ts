import { expect, test } from "@playwright/test";
import { openToday, setGameDate } from "./helpers.ts";

test("avançar em Inverno 28 leva a Primavera 1 do ano seguinte; o clima vale só para o dia seguinte", async ({ page }) => {
  await setGameDate(page, { season: "winter", day: 28 });
  await openToday(page);
  // amanhã já é Primavera 1: a previsão oferece os climas da primavera (sem neve)
  await expect(page.getByRole("radio", { name: /Neve/ })).toHaveCount(0);
  await page.getByRole("radio", { name: /Chuva/ }).first().click();
  await expect(page.getByRole("radio", { name: /Chuva/ }).first()).toHaveAttribute("aria-checked", "true");
  await page.getByRole("button", { name: "Avançar um dia" }).click();
  await expect(page.getByTestId("game-date")).toHaveText("Primavera 1");
  await expect(page.getByText("Ano 2")).toBeVisible();
  await expect(page.getByText("Hoje: 🌧️ Chuva")).toBeVisible();
  await expect(page.getByRole("radiogroup", { name: "Clima de amanhã" }).getByRole("radio", { checked: true })).toHaveCount(0);
  await page.getByRole("button", { name: "Avançar um dia" }).click();
  await expect(page.getByText(/^Hoje: /)).toHaveCount(0);
});

test("no aniversário, o cartão mostra o aldeão e até 3 amados sem itens de áreas fechadas", async ({ page }) => {
  await setGameDate(page, { season: "fall", day: 13 });
  await openToday(page);
  const card = page.locator("section", { hasText: "Aniversário hoje" });
  await expect(card.getByRole("link", { name: /Abigail/ })).toBeVisible();
  const gifts = card.getByRole("button", { name: /^Dar / });
  expect(await gifts.count()).toBeGreaterThan(0);
  expect(await gifts.count()).toBeLessThanOrEqual(3);
  await expect(card.getByRole("button", { name: "Dar Ametista" })).toHaveCount(0); // vem das minas

  await page.goto("/config");
  await page.getByRole("switch", { name: /Minas/ }).click();
  await expect(page.getByRole("switch", { name: /Minas/ })).toHaveAttribute("aria-checked", "true");
  await openToday(page);
  await expect(page.locator("section", { hasText: "Aniversário hoje" }).getByRole("button", { name: "Dar Ametista" })).toBeVisible();
});
