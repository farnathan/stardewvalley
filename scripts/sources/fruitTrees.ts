/**
 * Árvores frutíferas (página Fruit Trees): muda, fruta, estação e preço no Pierre; quantos
 * dias para crescer e quanto as mudas de qualidade aceleram.
 */
import { wikitext } from "../lib/wiki.ts";
import { plain, tables } from "../lib/wikitext.ts";

export interface RawFruitTrees {
  growDays: number;
  /** Quantas vezes mais rápido cresce a muda de prata, ouro e irídio. */
  speed: { silver: number; gold: number; iridium: number };
  trees: { treeEn: string; saplingEn: string; fruitEn: string; season: string; price: number | null }[];
}

export async function buildFruitTrees(): Promise<RawFruitTrees> {
  const text = await wikitext("Fruit Trees");
  const flat = plain(text);
  const grow = flat.match(/require (\d+) days to mature/);
  const sp = flat.match(/silver sapling grows (\d+) times faster, a gold sapling grows (\d+) times faster, and an iridium sapling grows (\d+) times faster/);
  if (!grow || !sp) throw new Error("Árvores: dias para crescer ou aceleração das mudas não encontrados");
  const trees: RawFruitTrees["trees"] = [];
  let season = "";
  for (const part of text.split(/\n(?===)/)) {
    const h2 = part.match(/^==([^=\n]+)==\s*$/m);
    if (h2 && /^(Spring|Summer|Fall|Winter)$/.test(h2[1].trim())) season = h2[1].trim().toLowerCase();
    const h3 = part.match(/^===\[\[([^\]]+)\]\]===/);
    if (!h3 || !season) continue;
    const t = tables(part)[0];
    const head = t?.rows[0] ?? [];
    const row = t?.rows.find((r) => /\[\[[^\]]*Sapling\]\]/.test(r[0] ?? ""));
    if (!row) continue;
    const col = (re: RegExp) => head.findIndex((h) => re.test(h));
    const sapling = row[0].match(/\[\[([^\]|]*Sapling)\]\]/)?.[1];
    const fruit = row[col(/^Fruit$/)]?.match(/\{\{Name\|([^|}]+)/)?.[1];
    if (!sapling || !fruit) continue;
    const pierre = col(/Pierre/);
    trees.push({
      treeEn: h3[1].trim(),
      saplingEn: sapling.trim(),
      fruitEn: fruit.trim(),
      season,
      price: pierre >= 0 ? Number(row[pierre]?.match(/Price\|(\d+)/)?.[1]) || null : null,
    });
  }
  if (trees.length < 6) throw new Error(`Árvores: esperava 6 ou mais, achei ${trees.length}`);
  return { growDays: Number(grow[1]), speed: { silver: Number(sp[1]), gold: Number(sp[2]), iridium: Number(sp[3]) }, trees };
}
