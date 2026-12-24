/**
 * O que comprar e o que levar nos festivais: a loja de cada festival (primeira tabela com
 * "!Price" da página, ou a "Fixed Stock") e, no Luau, os itens da "Best Response" da sopa.
 */
import { wikitext } from "../lib/wiki.ts";
import { plain, tables } from "../lib/wikitext.ts";

export interface RawFestivalExtras {
  /** limit: "(1)" na wiki, um por festival. */
  shop: { nameEn: string; price: number; currency: "gold" | "token"; limit: number | null }[];
  /** Itens que dão a melhor reação (sopa do Luau), com a qualidade mínima. */
  bring: { nameEn: string; minQuality: "silver" | "gold" }[];
  /** Feira: quantos itens cabem no display e se ele é um só no co-op. */
  grange: { items: number; shared: boolean } | null;
  /** Estrela de Inverno: quanto vale o presente do amigo secreto (×). */
  giftMultiplier: number | null;
}

export async function buildFestivalExtras(nameEn: string): Promise<RawFestivalExtras> {
  const text = await wikitext(nameEn);
  const fixed = text.indexOf("===Fixed Stock===");
  const shopStart = fixed >= 0 ? fixed : text.indexOf("==Shop==");
  const shop: RawFestivalExtras["shop"] = [];
  if (shopStart >= 0) {
    const t = tables(text.slice(shopStart)).find((x) => /!Price/.test(x.raw) && /!Name/.test(x.raw));
    for (const r of t?.rows ?? []) {
      const price = r[3]?.match(/\{\{Price\|(\d+)(?:\|(\w+))?/);
      // "[[Scarecrow#Rarecrows|Rarecrow #1]]" -> texto mostrado; "(1)" de variações sai
      const raw = plain(r[1] ?? "").trim();
      const limit = raw.match(/\((\d+)\)$/);
      const name = raw.replace(/\s*\(\d+\)$/, "").trim();
      if (!price || !name) continue;
      shop.push({ nameEn: name, price: Number(price[1]), currency: /token/i.test(price[2] ?? "") ? "token" : "gold", limit: limit ? Number(limit[1]) : null });
    }
  }

  const bring: RawFestivalExtras["bring"] = [];
  const best = text.indexOf("===Best Response===");
  if (best >= 0) {
    const t = tables(text.slice(best))[0];
    for (const r of t?.rows ?? []) {
      const q = plain(r[0] ?? "").toLowerCase();
      const minQuality = q.startsWith("silver") ? "silver" : q.startsWith("gold") ? "gold" : null;
      if (!minQuality) continue;
      for (const m of (r[1] ?? "").matchAll(/\[\[([^\]]+)\]\]/g)) {
        const shown = m[1].split("|").at(-1)!.trim();
        if (!bring.some((b) => b.nameEn === shown)) bring.push({ nameEn: shown, minQuality });
      }
    }
  }
  const flat = plain(text);
  const g = flat.match(/bring up to (\d+) items/i);
  const grange = g ? { items: Number(g[1]), shared: /display for the farm that is shared by all players/i.test(flat) } : null;
  const gift = flat.match(/will be worth (\d+)x the normal amount of friendship/i);
  return { shop, bring, grange, giftMultiplier: gift ? Number(gift[1]) : null };
}
