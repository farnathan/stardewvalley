import { expect, test } from "@playwright/test";
import { expectNoHorizontalScroll, openToday } from "./helpers.ts";

const PAGES = ["/", "/pacotes", "/aldeoes", "/aldeoes/abigail", "/calendario", "/buscar?q=chiri", "/cultivos", "/peixes", "/colecoes", "/perfeicao", "/config"];

test("todas as telas cabem em 375 px, sem rolar para o lado", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  for (const path of PAGES) {
    await page.goto(path);
    await expect(page.locator("main h1").first()).toBeAttached();
    await expectNoHorizontalScroll(page);
  }
  expect(errors).toEqual([]);
});

test("funciona sem internet depois da primeira visita", async ({ page, context }) => {
  await openToday(page);
  await page.evaluate(() => navigator.serviceWorker.ready);
  await page.reload();
  await context.setOffline(true);
  await page.goto("/calendario");
  await expect(page.locator("h1")).toHaveText("Calendário");
  await page.reload();
  await expect(page.locator("h1")).toHaveText("Calendário");
  // marcar continua funcionando offline (um toque)
  await page.goto("/pacotes");
  const first = page.getByRole("checkbox").first();
  await first.click();
  await expect(first).toHaveAttribute("aria-checked", "true");
});

test("sem banco do navegador, mostra o que fazer em vez de carregar para sempre", async ({ browser }) => {
  const context = await browser.newContext({ viewport: { width: 375, height: 800 } });
  await context.addInitScript(() => Object.defineProperty(window, "indexedDB", { value: undefined }));
  const page = await context.newPage();
  await page.goto("/");
  await expect(page.getByRole("alert")).toContainText("Não deu para abrir o progresso");
  await expect(page.getByRole("button", { name: "Tentar de novo" })).toBeVisible();
  await context.close();
});

test("link de backup leva o progresso para outro aparelho", async ({ page, context, browser }) => {
  await page.goto("/pacotes");
  await page.getByRole("checkbox").first().click();
  await expect(page.getByRole("checkbox").first()).toHaveAttribute("aria-checked", "true");
  await page.goto("/config");
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  await page.evaluate(() => {
    // força o caminho "copiar" (o compartilhar do sistema não existe no teste)
    Object.defineProperty(navigator, "share", { value: undefined });
  });
  await page.getByRole("button", { name: "Gerar link e QR code" }).click();
  await expect(page.getByRole("img", { name: "QR code com o backup" })).toBeVisible();
  await page.getByRole("button", { name: "Compartilhar link" }).click();
  const url = await page.evaluate(() => navigator.clipboard.readText());
  expect(url).toContain("/config#backup=");

  const other = await browser.newContext({ viewport: { width: 375, height: 800 } });
  const phone = await other.newPage();
  await phone.goto(url);
  const dialog = phone.getByRole("alertdialog", { name: "Backup recebido por link" });
  await expect(dialog).toBeVisible();
  await dialog.getByRole("button", { name: "Restaurar" }).click();
  await expect(phone.getByText("Backup do link restaurado.")).toBeVisible();
  await phone.goto("/pacotes");
  await expect(phone.getByRole("checkbox").first()).toHaveAttribute("aria-checked", "true");
  await other.close();
});
