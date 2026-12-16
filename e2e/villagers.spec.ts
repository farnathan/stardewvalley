import { expect, test, type Page } from "@playwright/test";
import { setGameDate } from "./helpers.ts";

async function giveTo(page: Page, villager: string, item: string) {
  await page.goto(`/aldeoes/${villager}`);
  // dispatchEvent: o presente bloqueado ainda recebe o toque (e explica o motivo)
  await page.getByRole("button", { name: `Dar ${item}` }).dispatchEvent("click");
  return page.getByRole("status").first();
}

test("presente marca para o jogador ativo; o 3º da semana é bloqueado, menos no aniversário; zera no domingo", async ({ page }) => {
  await setGameDate(page, { season: "fall", day: 8 });
  await expect(await giveTo(page, "abigail", "Abóbora")).toHaveText("Abóbora marcado para Você.");
  await page.getByRole("radio", { name: "Jogador 2" }).click();
  await expect(page.getByLabel("0 de 2 presentes nesta semana")).toBeVisible();
  await page.getByRole("radio", { name: "Você" }).click();
  // espera a troca ficar gravada antes de sair da página
  await expect(page.getByRole("radio", { name: "Você" })).toHaveAttribute("aria-checked", "true");
  await expect(page.getByLabel("1 de 2 presentes nesta semana")).toBeVisible();

  await setGameDate(page, { day: 9 });
  await expect(await giveTo(page, "abigail", "Abóbora")).toHaveText(/marcado/);
  await setGameDate(page, { day: 10 });
  await expect(await giveTo(page, "abigail", "Abóbora")).toHaveText(/2 presentes nesta semana/);
  await setGameDate(page, { day: 13 }); // aniversário (sábado)
  await expect(await giveTo(page, "abigail", "Abóbora")).toHaveText(/marcado/);
  await setGameDate(page, { day: 14 }); // domingo: semana nova
  await page.goto("/aldeoes/abigail");
  await expect(page.getByLabel("0 de 2 presentes nesta semana")).toBeVisible();
});

test("cônjuge: presente todo dia e até 14 corações", async ({ page }) => {
  await page.goto("/aldeoes/abigail");
  await page.getByRole("switch", { name: /Marcar casamento com Você/ }).click();
  await expect(page.getByText("💍 Cônjuge: um presente por dia, todos os dias")).toBeVisible();
  await page.getByRole("button", { name: "14 corações" }).click();
  await expect(page.getByRole("group", { name: "Corações: 14 de 14" })).toBeVisible();
  for (const day of [2, 3, 4, 5]) {
    await setGameDate(page, { season: "spring", day });
    await expect(await giveTo(page, "abigail", "Abóbora")).toHaveText(/marcado/);
  }
});
