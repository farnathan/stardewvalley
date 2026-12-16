/**
 * Coleções e Perfeição.
 *
 * As listas vêm dos modelos que a página Collections usa (na ordem do jogo):
 * Items Shipped, Fish, Artifacts, Minerals e Cooking. As receitas de criação
 * vêm das tabelas da página Crafting. As categorias da Perfeição vêm da tabela
 * da Sala de Nozes do Sr. Qi (nomes em português da mesma tabela na wiki em português).
 */
import { wikitext } from "../lib/wiki.ts";
import { allTables, plain, sections } from "../lib/wikitext.ts";

export type PerfectionId =
  | "shipped"
  | "obelisks"
  | "goldClock"
  | "monsterSlayer"
  | "friends"
  | "farmerLevel"
  | "stardrops"
  | "cooking"
  | "crafting"
  | "fish"
  | "walnuts";

export interface RawPerfection {
  id: PerfectionId;
  nameEn: string;
  namePt: string | null;
  total: number;
  weight: number;
  partial: boolean;
}

export interface RawCollections {
  shipped: string[];
  fish: string[];
  artifacts: string[];
  minerals: string[];
  cooking: string[];
  crafting: string[];
  perfection: RawPerfection[];
}

/**
 * Itens de um modelo de coleção, em ordem e sem repetir. Links com texto próprio são
 * itens separados: [[Egg|Egg (brown)]] = Ovo marrom; [[Jellies and Pickles|Pickles (any)]] = Picles.
 */
async function templateLinks(name: string): Promise<string[]> {
  const t = await wikitext(`Template:${name}`);
  const matches = [...t.matchAll(/\[\[(?!File:)([^\]|#]+)(?:#[^\]|]*)?(?:\|([^\]]+))?\]\]/g)].map((m) => ({
    target: m[1].trim(),
    // o texto vale quando traz a variante: "Egg (brown)"; senão vale a página: "Strange Doll (green)"
    label: m[2] && /\(/.test(m[2]) ? m[2].trim() : null,
  }));
  // página com variantes ("Jellies and Pickles" -> Geleia e Picles) não conta como item próprio
  const withVariants = new Set(matches.filter((m) => m.label).map((m) => m.target));
  const names = matches
    .filter((m) => m.label || !withVariants.has(m.target))
    .map((m) => {
      const label = m.label ?? m.target;
      const base = label.replace(/\s*\((any|white)\)$/i, "");
      const brown = base.match(/^(.*?)\s*\(brown\)$/i);
      if (!brown) return base;
      // "Egg (brown)" -> "Brown Egg"; "Large Egg (brown)" -> "Large Brown Egg"
      const words = brown[1].split(" ");
      return [...words.slice(0, -1), "Brown", words.at(-1)].join(" ");
    });
  return [...new Set(names)];
}

export interface RawCrafting {
  nameEn: string;
  /** Célula de ingredientes (wikitext), lida por ingredientsOf. */
  ingredients: string;
  /** Célula "Recipe Source" (wikitext), lida por unlocksOf. */
  source: string;
}

/** Itens criáveis da página Crafting, com ingredientes e como aprender. */
export async function craftingRows(): Promise<RawCrafting[]> {
  const page = await wikitext("Crafting");
  const out: RawCrafting[] = [];
  const seen = new Set<string>();
  for (const s of sections(page, 2)) {
    if (/Achievements|Crafted goods outside|References|History/.test(s.title)) continue;
    for (const t of allTables(s.body)) {
      if (!/Ingredients/i.test(plain(t.rows[0]?.join(" ") ?? ""))) continue;
      const ingCol = t.rows[0].findIndex((c) => /Ingredients/i.test(plain(c)));
      const srcCol = t.rows[0].findIndex((c) => /Recipe Source|Source/i.test(plain(c)));
      for (const r of t.rows.slice(1)) {
        // linhas de item começam com a imagem dele (tabelas auxiliares, como a de durabilidade das cercas, não)
        if (!/^\s*\|?\s*\[\[File:/.test(r[0] ?? "")) continue;
        const cell = (r[1] ?? "").replace(/^\|/, "");
        if (!cell || /^\s*\[\[File:/.test(cell)) continue;
        // "Wild Seeds (Sp)<br />([[Spring Seeds]])" -> o item; "Transmute (Fe)" -> o texto
        const name = cell.match(/\[\[(?!File:)([^\]|#]+)/)?.[1]?.trim() ?? plain(cell);
        if (!name || seen.has(name)) continue;
        seen.add(name);
        // cabeçalhos com colspan (ex.: "Duration" nas cercas) deslocam as colunas: o ingrediente é a
        // primeira célula depois do nome com {{Name|...}}, e a fonte da receita vem logo depois
        // contando do fim da linha: os colspans do cabeçalho ficam antes dessas colunas
        const header = t.rows[0];
        const fromEnd = (col: number) => (col >= 0 ? r[r.length - (header.length - col)] : undefined);
        let ingredients = fromEnd(ingCol) ?? "";
        if (!/\{\{Name\|/.test(ingredients)) ingredients = r.find((c, i) => i > 1 && /\{\{Name\|/.test(c)) ?? "";
        out.push({ nameEn: name, ingredients, source: fromEnd(srcCol) ?? "" });
      }
    }
  }
  return out;
}

const PERFECTION_MATCH: [RegExp, PerfectionId][] = [
  [/Shipped/i, "shipped"],
  [/Obelisk/i, "obelisks"],
  [/Clock/i, "goldClock"],
  [/Monster/i, "monsterSlayer"],
  [/Friends/i, "friends"],
  [/Farmer Level/i, "farmerLevel"],
  [/Stardrop/i, "stardrops"],
  [/Cooking/i, "cooking"],
  [/Crafting/i, "crafting"],
  [/Fish/i, "fish"],
  [/Walnut/i, "walnuts"],
];

async function perfectionTable(): Promise<RawPerfection[]> {
  const section = (text: string, name: string) =>
    text.match(new RegExp(`<section begin="?${name}"?\\s*/>([\\s\\S]*?)<section end`))?.[1] ?? "";
  const en = allTables(section(await wikitext("Qi's Walnut Room"), "Perfection"))[0];
  const pt = allTables(section(await wikitext("Sala de Nozes do Sr. Qi", "pt"), "Perfeição"))[0];
  const ptNames = (pt?.rows.slice(1) ?? []).map((r) => plain(r[0] ?? ""));
  const rows = en.rows.slice(1).filter((r) => r.length >= 5);
  const out = rows.map((r, i) => {
    const nameEn = plain(r[0]);
    const id = PERFECTION_MATCH.find(([re]) => re.test(nameEn))?.[1];
    if (!id) throw new Error(`Perfeição: categoria desconhecida "${nameEn}"`);
    return {
      id,
      nameEn,
      // mesma ordem nas duas wikis
      namePt: ptNames.length === rows.length ? ptNames[i] : null,
      total: Number(plain(r[2]).match(/\d+/)?.[0]),
      weight: Number(plain(r[3]).match(/\d+/)?.[0]),
      partial: !/^No$/i.test(plain(r[4])),
    };
  });
  const sum = out.reduce((a, c) => a + c.weight, 0);
  if (sum !== 100) throw new Error(`Perfeição: os pesos somam ${sum}%, não 100%`);
  return out;
}

export async function buildCollections(): Promise<RawCollections> {
  return {
    shipped: await templateLinks("Collections Items Shipped"),
    fish: await templateLinks("Collections Fish"),
    artifacts: await templateLinks("Collections Artifacts"),
    minerals: await templateLinks("Collections Minerals"),
    cooking: await templateLinks("Collections Cooking"),
    // a Perfeição não conta o Anel de Casamento (wiki, Perfection)
    crafting: (await craftingRows()).map((r) => r.nameEn).filter((n) => n !== "Wedding Ring"),
    perfection: await perfectionTable(),
  };
}
