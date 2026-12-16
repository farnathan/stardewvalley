/**
 * Receitas de cozinha: lista da página Cooking ({{:Prato|RecipeRow}}) e a infobox de
 * cada prato (ingredientes e como aprender: carta de aldeão, programa de TV, inicial ou outro).
 */
import { wikitext } from "../lib/wiki.ts";
import { infobox, plain, slug } from "../lib/wikitext.ts";

export type RawUnlock =
  | { kind: "starter" }
  | { kind: "mail"; villagerEn: string; hearts: number }
  | { kind: "event"; villagerEn: string; hearts: number }
  | { kind: "tv"; season: string; day: number; year: number }
  | { kind: "skill"; skill: string; level: number }
  | { kind: "mastery"; skill: string }
  | { kind: "shop"; placeEn: string; placePage: string | null; price: number }
  | { kind: "other"; textEn: string };

export interface RawRecipe {
  id: string;
  dishEn: string;
  /** "Any Fish" e parecidos ficam com category: true. */
  ingredients: { nameEn: string; quantity: number; category: boolean }[];
  unlocks: RawUnlock[];
  sellPrice: number | null;
}

export function ingredientsOf(field: string): RawRecipe["ingredients"] {
  const named = [...field.matchAll(/\{\{Name\|([^|}]+)((?:\|[^}]*)?)\}\}/g)].map((m) => {
    const qty = m[2]
      .split("|")
      .filter((p) => p && !p.includes("="))
      .map((p) => p.trim())[0];
    return { nameEn: m[1].trim(), quantity: /^\d+$/.test(qty ?? "") ? Number(qty) : 1, category: false };
  });
  // "Any [[Fish]] (1)", "Any [[Milk]] (1)"
  const any = [...plain(field.replace(/\{\{Name\|[^}]*\}\}/g, "")).matchAll(/Any ([A-Z][\w ]*?) \((\d+)\)/g)].map((m) => ({
    nameEn: `Any ${m[1].trim()}`,
    quantity: Number(m[2]),
    category: true,
  }));
  return [...named, ...any];
}

export function unlocksOf(field: string): RawUnlock[] {
  const out: RawUnlock[] = [];
  for (const part of field.split(/<p[^>]*>|<br\s*\/?>/i)) {
    const mail = part.match(/\{\{NPC\|([^|}]+)\|Mail - (\d+)/i);
    const event = part.match(/\{\{NPC\|([^|}]+)\|(\d+)-heart event/i);
    const tv = part.match(/\{\{CookingChannel\|(\d+) (\w+), Year (\d+)\}\}/i);
    if (mail) out.push({ kind: "mail", villagerEn: mail[1].trim(), hearts: Number(mail[2]) });
    else if (event) out.push({ kind: "event", villagerEn: event[1].trim(), hearts: Number(event[2]) });
    else if (tv) out.push({ kind: "tv", day: Number(tv[1]), season: tv[2].toLowerCase(), year: Number(tv[3]) });
    else if (/^\s*Starter\s*$/i.test(plain(part))) out.push({ kind: "starter" });
    else {
      const text = plain(part);
      const skill = text.match(/(Farming|Foraging|Fishing|Mining|Combat) Level (\d+)/i);
      const mastery = text.match(/^(Farming|Foraging|Fishing|Mining|Combat) Mastery$/i);
      const heartEvent = text.match(/^(\w+) (\d+)-heart event$/i);
      const shop = text.match(/^(.+?) for ([\d,]+)g$/) ?? text.match(/^(.+?) \(([\d,]+)g\)$/);
      if (skill) out.push({ kind: "skill", skill: skill[1].toLowerCase(), level: Number(skill[2]) });
      else if (mastery) out.push({ kind: "mastery", skill: mastery[1].toLowerCase() });
      else if (heartEvent) out.push({ kind: "event", villagerEn: heartEvent[1], hearts: Number(heartEvent[2]) });
      else if (shop)
        out.push({
          kind: "shop",
          placeEn: shop[1].trim(),
          placePage: part.match(/\[\[(?!File:)([^\]|#]+)/)?.[1]?.trim() ?? null,
          price: Number(shop[2].replace(/,/g, "")),
        });
      // "Foraging Skill Icon": sobra do ícone da habilidade, sem informação
      else if (text && !/Skill Icon$/i.test(text)) out.push({ kind: "other", textEn: text });
    }
  }
  return out;
}

export async function buildRecipes(): Promise<RawRecipe[]> {
  const page = await wikitext("Cooking");
  const dishes = [...page.matchAll(/\{\{:([^|}]+)\|RecipeRow\}\}/g)].map((m) => m[1].trim());
  const out: RawRecipe[] = [];
  for (const dish of [...new Set(dishes)]) {
    const box = infobox(await wikitext(dish));
    out.push({
      id: slug(dish),
      dishEn: dish,
      ingredients: ingredientsOf(box.ingredients ?? ""),
      unlocks: unlocksOf(box.recipe ?? ""),
      sellPrice: Number(box.sellprice) || null,
    });
  }
  return out;
}
