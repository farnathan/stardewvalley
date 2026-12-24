import { expect, test } from "@playwright/test";
import { expectNoHorizontalScroll, openToday, setGameDate } from "./helpers.ts";

test("sorte do dia: o toque mostra o Vidente e as dicas, e vale só para o jogador ativo", async ({ page }) => {
  await openToday(page);
  const luck = page.getByRole("radiogroup", { name: "Sorte do dia" });
  await luck.getByRole("radio", { name: "Boa", exact: true }).click();
  await expect(page.getByTestId("luck-today")).toContainText("bom humor");
  await expect(page.getByTestId("luck-today")).toContainText("baús de tesouro");
  await page.getByRole("radiogroup", { name: "Jogador ativo" }).getByRole("radio", { name: "Jogador 2" }).click();
  await expect(page.getByTestId("luck-today")).toBeHidden();
  await expect(page.getByText("Você: boa.")).toBeVisible();
  await luck.getByRole("radio", { name: "Muito ruim" }).click();
  await expect(page.getByTestId("luck-today")).toContainText("Bom dia para a fazenda");
  await expectNoHorizontalScroll(page);
});

test("presentes da semana: quem tem corações aparece com presente em um toque", async ({ page }) => {
  await page.goto("/aldeoes/abigail");
  await page.getByRole("button", { name: "3 corações" }).click();
  await expect(page.getByRole("group", { name: "Corações: 3 de 10" })).toBeVisible();
  await openToday(page);
  const pending = page.getByTestId("gifts-pending");
  await expect(pending).toContainText("Abigail");
  await pending.getByRole("button", { name: /^Dar / }).first().click();
  await expect(pending.getByRole("status")).toHaveText(/marcado para Você/);
  // continua na lista, com o presente de hoje e o desfazer
  await expect(pending.getByRole("button", { name: "desfazer" })).toBeVisible();
  await expect(pending.getByLabel("1 de 2 presentes nesta semana")).toBeVisible();
});

test("fim da estação: itens dos pacotes que só voltam no ano que vem", async ({ page }) => {
  await setGameDate(page, { season: "spring", day: 24 });
  await openToday(page);
  await expect(page.getByText("A estação acaba em 4 dias")).toBeVisible();
  await expect(page.getByTestId("season-end").getByRole("listitem").first()).toBeVisible();
});

test("estufa: árvores frutíferas na volta e aspersores que esperam elas crescerem", async ({ page }) => {
  await page.goto("/guia");
  await page.getByRole("tab", { name: "Estufa" }).click();
  await expect(page.getByTestId("greenhouse-trees")).toContainText("18 árvores");
  await expect(page.getByRole("img", { name: /18 árvores frutíferas/ })).toBeVisible();
  await page.getByRole("switch", { name: /Árvores frutíferas na volta/ }).click();
  await expect(page.getByTestId("greenhouse-trees")).toBeHidden();
  await expectNoHorizontalScroll(page);
});

test("áreas: fechadas pelo modo sem spoilers; liberar as Minas mostra armas e comidas", async ({ page }) => {
  await page.goto("/areas");
  await expect(page.getByText("Ainda fechadas")).toBeVisible();
  await expect(page.getByTestId("area-mines")).toBeHidden();
  await page.goto("/config");
  const mines = page.getByRole("switch", { name: /^Minas/ });
  await mines.click();
  await expect(mines).toHaveAttribute("aria-checked", "true");
  await page.goto("/areas");
  const area = page.getByTestId("area-mines");
  await expect(area.getByText("Armas por andar")).toBeVisible();
  await expect(area.getByText("Comidas para levar")).toBeVisible();
  await expect(page.getByTestId("area-oasis")).toBeHidden();
  await expectNoHorizontalScroll(page);
});

test("festival: o cartão mostra a loja do festival (sementes de morango no Festival do Ovo)", async ({ page }) => {
  await setGameDate(page, { season: "spring", day: 12 });
  await openToday(page);
  const plan = page.getByTestId("festival-plan");
  await expect(plan).toContainText("Na loja do festival");
  await expect(plan).toContainText(/morango/i);
});

test("barril ou jarra: regras, ponto de virada e cultivos da estação", async ({ page }) => {
  await page.goto("/barril");
  await expect(page.getByTestId("artisan-breakeven")).toContainText("50g");
  await expect(page.getByTestId("artisan-rows").getByRole("listitem").first()).toBeVisible();
  await page.getByRole("tab", { name: "Verão" }).click();
  await expect(page.getByRole("heading", { name: "Cultivos de verão" })).toBeVisible();
  await expectNoHorizontalScroll(page);
});

test("lista de compras: sementes para os pacotes e próximas melhorias", async ({ page }) => {
  await page.goto("/compras");
  await expect(page.getByTestId("buy-seeds").getByRole("listitem").first()).toBeVisible();
  await expect(page.getByTestId("buy-tools").getByRole("listitem").first()).toBeVisible();
  await expect(page.getByText("Salve uma área no Guia de layout")).toBeVisible();
  await expectNoHorizontalScroll(page);
});
