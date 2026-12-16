import { expect, test } from "@playwright/test";

test("marcar o último item exigido conclui o pacote e mostra a recompensa", async ({ page }) => {
  await page.goto("/pacotes");
  const bundle = page.locator('section[aria-label="Conjunto Recursos de Primavera"]');
  const items = bundle.getByRole("checkbox");
  for (let i = 0; i < 3; i++) await items.nth(i).click();
  await expect(bundle.getByText("✓ Concluído")).toHaveCount(0);
  await items.nth(3).click();
  await expect(bundle.getByText("✓ Concluído")).toBeVisible();
  await expect(bundle.getByRole("status")).toContainText("Pacote concluído! Recompensa: 30× Sementes de primavera");
});

test("com mais itens do que vagas, qualquer combinação que preencha as vagas conclui", async ({ page }) => {
  await page.goto("/pacotes?sala=fish-tank");
  const crab = page.locator('section[aria-label="Conjunto Covo"]');
  const items = crab.getByRole("checkbox");
  for (const i of [9, 7, 5, 3, 1]) await items.nth(i).click();
  await expect(crab.getByText("✓ Concluído")).toBeVisible();
  await expect(items.nth(0)).toHaveAttribute("aria-disabled", "true");
});
