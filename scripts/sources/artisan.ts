/**
 * Barril ou jarra: regras de preço e tempo das páginas Keg e Preserves Jar, e quais itens
 * são frutas ou legumes (páginas Fruits e Vegetables).
 */
import { wikitext } from "../lib/wiki.ts";
import { plain, tables } from "../lib/wikitext.ts";

export interface Rule {
  /** Preço = mult × preço base do ingrediente + add. */
  mult: number;
  add: number;
  minutes: number;
}

export interface RawArtisan {
  wine: Rule;
  juice: Rule;
  jelly: Rule;
  pickles: Rule;
  /** Barril com produto fixo (cerveja, café...): ingrediente, quantidade, preço e tempo. */
  kegFixed: { productEn: string; ingredientEn: string; quantity: number; price: number; minutes: number }[];
  fruitsEn: string[];
  vegetablesEn: string[];
}

function rule(row: string[], what: string): Rule {
  const minutes = Number(row[4]?.match(/Duration\|(\d+)/)?.[1]);
  const price = plain(row[5] ?? "").replace(/&times;/g, "×");
  const m = price.match(/([\d.]+)\s*×[^+]*?(?:\+\s*(\d+))?\s*$/);
  if (!minutes || !m) throw new Error(`Artesanato: regra de ${what} não reconhecida ("${price}")`);
  return { mult: Number(m[1]), add: Number(m[2] ?? 0), minutes };
}

const rowNamed = (rows: string[][], name: string) => rows.find((r) => new RegExp(`\\[\\[(?:[^\\]|]*\\|)?${name}\\]\\]`).test(r[1] ?? ""));

export async function buildArtisan(): Promise<RawArtisan> {
  const keg = tables(await wikitext("Keg")).find((t) => /!Ingredient/.test(t.raw));
  const jar = tables(await wikitext("Preserves Jar")).find((t) => /!Ingredients/.test(t.raw));
  if (!keg || !jar) throw new Error("Artesanato: tabelas do barril ou da jarra não encontradas");
  const need = (rows: string[][], name: string) => {
    const r = rowNamed(rows, name);
    if (!r) throw new Error(`Artesanato: linha ${name} não encontrada`);
    return r;
  };
  const kegFixed: RawArtisan["kegFixed"] = [];
  for (const r of keg.rows) {
    const ing = r[3]?.match(/^\{\{Name\|([^|}]+)\|(\d+)\}\}$/);
    const price = r[5]?.match(/^\{\{Price\|(\d+)\}\}$/);
    const minutes = Number(r[4]?.match(/Duration\|(\d+)/)?.[1]);
    if (!ing || !price || !minutes) continue;
    kegFixed.push({ productEn: plain(r[1]).replace(/\s*\(\d+\)$/, "").trim(), ingredientEn: ing[1].trim(), quantity: Number(ing[2]), price: Number(price[1]), minutes });
  }
  const names = async (page: string) => {
    const t = tables(await wikitext(page))[0];
    return (t?.rows ?? [])
      .map((r) => r[1]?.match(/\[\[([^\]|]+)/)?.[1].trim())
      .filter((x): x is string => !!x && !x.startsWith("File:"));
  };
  return {
    wine: rule(need(keg.rows, "Wine"), "vinho"),
    juice: rule(need(keg.rows, "Juice"), "suco"),
    jelly: rule(need(jar.rows, "Jelly"), "geleia"),
    pickles: rule(need(jar.rows, "Pickles"), "picles"),
    kegFixed,
    fruitsEn: await names("Fruits"),
    vegetablesEn: await names("Vegetables"),
  };
}
