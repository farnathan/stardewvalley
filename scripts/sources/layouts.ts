/**
 * Guia de layout: aspersores (alcance, com e sem bico de pressão), estufa e espantalhos.
 * Tudo lido das páginas da wiki: Sprinkler, Quality Sprinkler, Iridium Sprinkler,
 * Pressure Nozzle, Greenhouse, Scarecrow e Deluxe Scarecrow.
 */
import { wikitext } from "../lib/wiki.ts";
import { infobox, plain } from "../lib/wikitext.ts";

/** "plus": em cruz (cima, baixo, lados); "square": quadrado de lado 2r+1. */
export interface Shape {
  kind: "plus" | "square";
  radius: number;
}

export interface RawSprinkler {
  nameEn: string;
  shape: Shape;
  nozzleShape: Shape;
  farmingLevel: number | null;
  ingredients: { nameEn: string; quantity: number }[];
}

export interface RawLayouts {
  sprinklers: RawSprinkler[];
  greenhouse: {
    width: number;
    height: number;
    /** Melhores disposições conhecidas citadas pela wiki. */
    reference: { sprinklerEn: string; nozzle: boolean; sprinklers: number; plants: number }[];
    /** Faixa entre a borda de madeira e as paredes onde cabem árvores frutíferas. */
    trees: {
      /** Espessura da faixa ("a region two tiles thick"). */
      region: number;
      /** Tiles livres entre duas árvores ("two tiles between fruit trees"). */
      gap: number;
      /** Separação de itens na borda enquanto a árvore cresce ("a one-space separation"). */
      clearance: number;
      /** Dias até a árvore crescer (Fruit Trees: "require 28 days to mature"). */
      growDays: number;
      /** Quantas árvores a wiki mostra na galeria ("18 Fruit Trees"). */
      reference: number | null;
      /** Arquivo da imagem dessa galeria na wiki. */
      referenceFile: string | null;
    };
  };
  scarecrows: { nameEn: string; radius: number }[];
}

/** "waters 4 tiles (above, below...)" -> cruz; "a 3x3 area" / "5x5" -> quadrado. */
function shapeFrom(text: string): Shape | null {
  const square = text.match(/(\d+)x(\d+)/);
  if (square && square[1] === square[2]) return { kind: "square", radius: (Number(square[1]) - 1) / 2 };
  if (/waters 4 tiles/i.test(text)) return { kind: "plus", radius: 1 };
  return null;
}

function ingredients(field: string) {
  return [...field.matchAll(/\{\{Name\|([^|}]+)\|(\d+)/g)].map((m) => ({ nameEn: m[1].trim(), quantity: Number(m[2]) }));
}

export async function buildLayouts(): Promise<RawLayouts> {
  const nozzlePage = await wikitext("Pressure Nozzle");
  const sprinklers: RawSprinkler[] = [];
  for (const nameEn of ["Sprinkler", "Quality Sprinkler", "Iridium Sprinkler"]) {
    const text = await wikitext(nameEn);
    const box = infobox(text);
    const intro = plain(text.slice(text.indexOf("}}", text.indexOf("{{Infobox")) + 2)).slice(0, 600);
    const shape = shapeFrom(intro);
    // "*[[Quality Sprinkler]]:  5x5" na página do bico de pressão
    const nozzleLine = nozzlePage.split("\n").find((l) => new RegExp(`^\\*\\s*\\[\\[${nameEn}\\]\\]`).test(l)) ?? "";
    const nozzleShape = shapeFrom(nozzleLine);
    if (!shape || !nozzleShape) throw new Error(`Aspersor ${nameEn}: alcance não encontrado`);
    sprinklers.push({
      nameEn,
      shape,
      nozzleShape,
      farmingLevel: Number(plain(box.recipe ?? "").match(/Level (\d+)/)?.[1]) || null,
      ingredients: ingredients(box.ingredients ?? ""),
    });
  }

  const gh = await wikitext("Greenhouse");
  const size = gh.match(/(\d+)-by-(\d+)/);
  if (!size) throw new Error("Estufa: tamanho da área de plantio não encontrado");
  // a wiki escreve "12-by-10" (largura x altura)
  const reference = [...gh.matchAll(/\|\s*(\d+) \[\[([^\]|]+)(?:\|[^\]]*)?\]\]s?( with \[\[[^\]]*Pressure Nozzle)?[^\n]*?leaving room for (\d+) plants/g)].map(
    (m) => ({ sprinklers: Number(m[1]), sprinklerEn: m[2].trim(), nozzle: !!m[3], plants: Number(m[4]) }),
  );

  const scarecrows: RawLayouts["scarecrows"] = [];
  const sc = plain(await wikitext("Scarecrow"));
  const r1 = sc.match(/(\d+) spaces each to the north/);
  if (r1) scarecrows.push({ nameEn: "Scarecrow", radius: Number(r1[1]) });
  const dsc = plain(await wikitext("Deluxe Scarecrow"));
  const r2 = dsc.match(/radius \((\d+)\)/);
  if (r2) scarecrows.push({ nameEn: "Deluxe Scarecrow", radius: Number(r2[1]) });

  const words: Record<string, number> = { one: 1, two: 2, three: 3, four: 4 };
  const num = (re: RegExp, what: string) => {
    const m = gh.match(re);
    if (!m) throw new Error(`Estufa: ${what} não encontrado`);
    return words[m[1].toLowerCase()] ?? Number(m[1]);
  };
  const fruit = plain(await wikitext("Fruit Trees"));
  const grow = fruit.match(/require (\d+) days to mature/);
  if (!grow) throw new Error("Fruit Trees: dias para crescer não encontrados");
  const trees = {
    region: num(/region (\w+) tiles? thick/, "faixa das árvores"),
    gap: num(/so long as there are (\w+) tiles between fruit trees/, "espaço entre árvores"),
    clearance: num(/a (\w+)-space separation must be maintained/, "separação dos aspersores"),
    growDays: Number(grow[1]),
    reference: Number(gh.match(/\|(\d+) Fruit Trees/)?.[1]) || null,
    referenceFile: gh.match(/^([^\n|]+\.png)\|\d+ Fruit Trees/m)?.[1].trim() ?? null,
  };

  return { sprinklers, greenhouse: { width: Number(size[1]), height: Number(size[2]), reference, trees }, scarecrows };
}
