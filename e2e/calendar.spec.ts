import { expect, test } from "@playwright/test";
import festivals from "../src/data/1.6/festivals.json" with { type: "json" };
import villagers from "../src/data/1.6/villagers.json" with { type: "json" };

const SEASONS = [
  ["spring", "Primavera"],
  ["summer", "Verão"],
  ["fall", "Outono"],
  ["winter", "Inverno"],
] as const;

test("as 4 estações mostram os 28 dias com todos os aniversários e festivais dos dados", async ({ page }) => {
  await page.goto("/config");
  await page.getByRole("switch", { name: /Ligado/ }).click(); // modo sem spoilers desligado: tudo aparece
  await expect(page.getByRole("switch", { name: /Desligado/ })).toBeVisible();
  await page.goto("/calendario");
  for (const [season, label] of SEASONS) {
    await page.getByRole("tab", { name: label }).click();
    await expect(page.getByRole("gridcell")).toHaveCount(28);
    const events = page.locator("section", { hasText: `${label}: aniversários e festivais` }).getByRole("listitem");
    const expected =
      villagers.filter((v) => v.birthday.season === season).length + festivals.filter((f) => f.season === season).length;
    await expect(events).toHaveCount(expected);
  }
});
