import { expect, test } from "@playwright/test";
import { expectNoHorizontalScroll, openToday, setGameDate } from "./helpers.ts";

test("presente de aniversário para o outro jogador sem trocar o jogador ativo", async ({ page }) => {
  await setGameDate(page, { season: "fall", day: 13 });
  await openToday(page);
  const card = page.locator("section", { hasText: "Aniversário hoje" });
  await card.getByRole("radiogroup", { name: "Presente de quem" }).getByRole("radio", { name: "Jogador 2" }).click();
  await card.getByRole("button", { name: /^Dar / }).first().click();
  await expect(card.getByRole("status")).toContainText("marcado para Jogador 2");
  await expect(page.getByRole("radiogroup", { name: "Jogador ativo" }).getByRole("radio", { checked: true })).toHaveText("Você");
});

test("plano de plantio soma canteiros e lucro", async ({ page }) => {
  await page.goto("/cultivos");
  await page.getByRole("button", { name: /^Mais 10 canteiros/ }).first().click();
  const plan = page.getByRole("region", { name: "Plano de plantio" });
  await expect(plan).toContainText("10 canteiros em 1 cultivo");
  await expect(plan).toContainText("Lucro estimado");
});

test("busca acha máquinas pela receita de criação", async ({ page }) => {
  await page.goto("/buscar?q=barril");
  await page.getByRole("button", { name: /Barril de madeira/ }).click();
  await expect(page.getByText("Criar com:")).toBeVisible();
});

test("corrigir nome muda o nome mostrado", async ({ page }) => {
  await page.goto("/buscar?q=jelly");
  await page.getByRole("button", { name: /Jelly/ }).first().click();
  await page.getByRole("button", { name: "Corrigir nome" }).click();
  const input = page.getByLabel("Nome como aparece no Switch");
  await input.fill("Geleia");
  await input.press("Enter");
  await expect(page.getByRole("heading", { level: 2, name: "Geleia" })).toBeVisible();
});

test("modo escuro: telas cabem em 375 px", async ({ browser }) => {
  const context = await browser.newContext({ viewport: { width: 375, height: 800 }, colorScheme: "dark" });
  const page = await context.newPage();
  for (const path of ["/", "/pacotes", "/cultivos", "/config"]) {
    await page.goto(path);
    await expect(page.locator("main h1").first()).toBeAttached();
    await expectNoHorizontalScroll(page);
  }
  expect(await page.evaluate(() => getComputedStyle(document.body).backgroundColor)).not.toBe("rgb(246, 238, 220)");
  await context.close();
});

test("nota que se repete toda semana", async ({ page }) => {
  await openToday(page);
  await page.getByLabel("Nova nota").fill("regar a estufa");
  await page.getByRole("radiogroup", { name: "Repetir" }).getByRole("radio", { name: "Toda semana" }).click();
  await page.getByRole("button", { name: "Anotar" }).click();
  await expect(page.getByText("🔁 toda semana")).toBeVisible();
  for (let i = 0; i < 7; i++) await page.getByRole("button", { name: "Avançar um dia" }).click();
  await expect(page.getByTestId("game-date")).toHaveText("Primavera 8");
  await expect(page.getByRole("checkbox", { name: /regar a estufa/ })).toHaveAttribute("aria-checked", "false");
});

test("guia de layout: estufa e área própria", async ({ page }) => {
  await page.goto("/guia");
  await page.getByRole("radio", { name: /Aspersor de irídio/ }).click();
  await expect(page.getByTestId("greenhouse-result")).toContainText("116 plantas com 6 aspersores");
  await page.getByRole("tab", { name: "Minha área" }).click();
  await page.getByLabel("Largura").fill("5");
  await page.getByLabel("Altura").fill("5");
  await expect(page.getByTestId("area-result")).toContainText("24 plantas com 1 aspersor");
  await page.getByRole("tab", { name: "Aspersores" }).click();
  await expect(page.getByRole("heading", { name: "Aspersor de qualidade" })).toBeVisible();
});

test("plantei hoje: o painel avisa a colheita e 'Colhi' tira da lista", async ({ page }) => {
  await page.goto("/cultivos");
  const row = page.locator("li", { hasText: "Chirívia" }).first();
  await row.getByRole("button", { name: /Plantei hoje/ }).click();
  await expect(row.getByRole("status")).toContainText("Registrado");
  await page.goto("/");
  const card = page.getByRole("list", { name: "Plantios" });
  await expect(card).toContainText("Colhe em Primavera 5");
  for (let i = 0; i < 4; i++) {
    await page.getByRole("button", { name: "Avançar um dia" }).click();
    await expect(page.getByTestId("game-date")).toContainText(`Primavera ${i + 2}`);
  }
  await expect(card).toContainText("Pronto para colher hoje");
  await page.getByRole("button", { name: /^Colhi/ }).click();
  await expect(card).toHaveCount(0);
});

test("pacotes: aba 'Dá para hoje' lista o que falta da estação e entrega com um toque", async ({ page }) => {
  await page.goto("/pacotes");
  await page.getByRole("tab", { name: "Dá para hoje" }).click();
  const today = page.getByRole("region", { name: /aproveite hoje/ });
  const horseradish = today.getByRole("checkbox", { name: /Raiz-forte/ });
  await expect(horseradish).toBeVisible();
  await horseradish.click();
  await expect(today.getByRole("checkbox", { name: /Raiz-forte/ })).toHaveCount(0);
});

test("ferreiro: deixar o regador, ver no Hoje e buscar depois de 2 dias", async ({ page }) => {
  await page.goto("/ferramentas");
  const can = page.getByRole("region", { name: "Regador" });
  await expect(can).toContainText("Regador de Cobre");
  await can.getByRole("button", { name: "Deixei com o Clint hoje" }).click();
  await expect(can.getByRole("status")).toContainText("buscar em Primavera 3");
  await expect(page.getByRole("region", { name: "Enxada" }).getByRole("button", { name: /outra ferramenta/ })).toBeDisabled();
  await page.goto("/");
  await expect(page.getByTestId("clint-status")).toContainText("Primavera 3");
  for (let i = 0; i < 2; i++) {
    await page.getByRole("button", { name: "Avançar um dia" }).click();
    await expect(page.getByTestId("game-date")).toContainText(`Primavera ${i + 2}`);
  }
  await expect(page.getByTestId("clint-status")).toContainText("Pode buscar: Regador de Cobre");
  await page.getByRole("button", { name: /^Busquei/ }).click();
  await expect(page.getByTestId("clint-status")).toHaveCount(0);
  await page.goto("/ferramentas");
  await expect(page.getByRole("radio", { name: "Regador de Cobre" })).toHaveAttribute("aria-checked", "true");
});

test("guia: salvar área e carregar de novo", async ({ page }) => {
  await page.goto("/guia");
  await page.getByRole("tab", { name: "Minha área" }).click();
  await page.getByLabel("Largura").fill("7");
  await expect(page.getByTestId("area-result")).toBeVisible();
  await page.getByLabel("Nome da área").fill("Campo norte");
  await page.getByRole("button", { name: "Salvar" }).click();
  await expect(page.getByRole("list", { name: "Lista de áreas salvas" })).toContainText("Campo norte");
  await page.getByLabel("Largura").fill("12");
  await page.getByRole("button", { name: /^Campo norte/ }).click();
  await expect(page.getByLabel("Largura")).toHaveValue("7");
  await page.getByRole("button", { name: "Apagar Campo norte" }).click();
  const dialog = page.getByRole("alertdialog");
  await expect(dialog).toBeVisible();
  await dialog.getByRole("button", { name: "Apagar" }).click();
  await expect(page.getByText("Nenhuma área salva ainda.")).toBeVisible();
});

test("busca encontra item pelo nome corrigido pelo usuário", async ({ page }) => {
  await page.goto("/buscar?q=jelly");
  await page.getByRole("button", { name: /Jelly/ }).first().click();
  await page.getByRole("button", { name: "Corrigir nome" }).click();
  const input = page.getByLabel("Nome como aparece no Switch");
  await input.fill("Geleia");
  await input.press("Enter");
  // espera a correção ser gravada antes de sair da página
  await expect(page.getByText("Geleia").first()).toBeVisible();
  await page.goto("/buscar?q=geleia");
  await expect(page.getByRole("button", { name: /Geleia/ }).first()).toBeVisible();
});

test("ferreiro do outro jogador aparece no Hoje e 'Busquei' grava para ele", async ({ page }) => {
  await page.goto("/ferramentas");
  await page.getByRole("radiogroup", { name: "Jogador ativo" }).getByRole("radio", { name: "Jogador 2" }).click();
  await expect(page.getByRole("radiogroup", { name: "Jogador ativo" }).getByRole("radio", { name: "Jogador 2" })).toHaveAttribute("aria-checked", "true");
  await page.getByRole("region", { name: "Machado" }).getByRole("button", { name: "Deixei com o Clint hoje" }).click();
  await expect(page.getByRole("region", { name: "Machado" }).getByRole("status")).toContainText("Com o Clint");
  await page.getByRole("radiogroup", { name: "Jogador ativo" }).getByRole("radio", { name: "Você" }).click();
  await expect(page.getByRole("radiogroup", { name: "Jogador ativo" }).getByRole("radio", { name: "Você" })).toHaveAttribute("aria-checked", "true");
  await page.goto("/");
  await expect(page.getByTestId("clint-status")).toContainText("Jogador 2:");
  for (let i = 0; i < 2; i++) {
    await page.getByRole("button", { name: "Avançar um dia" }).click();
    await expect(page.getByTestId("game-date")).toContainText(`Primavera ${i + 2}`);
  }
  await page.getByRole("button", { name: "Busquei Machado de Cobre de Jogador 2" }).click();
  await expect(page.getByTestId("clint-status")).toHaveCount(0);
  await page.getByRole("radiogroup", { name: "Jogador ativo" }).getByRole("radio", { name: "Jogador 2" }).click();
  await expect(page.getByRole("radiogroup", { name: "Jogador ativo" }).getByRole("radio", { name: "Jogador 2" })).toHaveAttribute("aria-checked", "true");
  await page.goto("/ferramentas");
  await expect(page.getByRole("radio", { name: "Machado de Cobre" })).toHaveAttribute("aria-checked", "true");
});

test("sem spoilers, a peneira só aparece depois da Sala da Caldeira", async ({ page }) => {
  await page.goto("/ferramentas");
  await expect(page.getByRole("region", { name: "Peneira de Cobre" })).toHaveCount(0);
  await expect(page.getByText("1 ferramenta chega mais tarde")).toBeVisible();
});

test("colheitas mortas na virada saem com um toque", async ({ page }) => {
  await setGameDate(page, { season: "spring", day: 24 });
  await page.goto("/cultivos");
  // Chirívia leva 4 dias: plantada no dia 24 fica pronta no 28; sem colher, morre na virada
  const row = page.locator("li", { hasText: "Chirívia" }).first();
  await row.getByRole("button", { name: /Plantei hoje/ }).click();
  await expect(row.getByRole("status")).toContainText("Registrado");
  await page.goto("/");
  for (const d of ["Primavera 25", "Primavera 26", "Primavera 27", "Primavera 28", "Verão 1"]) {
    await page.getByRole("button", { name: "Avançar um dia" }).click();
    await expect(page.getByTestId("game-date")).toContainText(d);
  }
  await expect(page.getByRole("list", { name: "Plantios" })).toContainText("a estação acaba");
  await page.getByRole("button", { name: /Limpar o que morreu/ }).click();
  await expect(page.getByRole("list", { name: "Plantios" })).toHaveCount(0);
});
