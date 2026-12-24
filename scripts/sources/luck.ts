/**
 * Sorte do dia: as mensagens do Vidente na TV (página Luck, tabela "Daily Luck") e o que a
 * sorte afeta. Os textos em português vêm da página Sorte da wiki em português, na mesma
 * ordem da tabela em inglês.
 */
import { wikitext } from "../lib/wiki.ts";
import { plain, tables } from "../lib/wikitext.ts";

export type LuckId = "veryGood" | "good" | "neutral" | "absoluteNeutral" | "bad" | "veryBad";
const ORDER: LuckId[] = ["veryGood", "good", "neutral", "absoluteNeutral", "bad", "veryBad"];

export interface RawLuck {
  levels: { id: LuckId; messageEn: string; messagePt: string | null; files: string[]; rangeEn: string }[];
  /** O que a sorte diária afeta, por grupo da wiki (Mining, Fishing, Other). */
  effectsEn: { group: string; items: string[] }[];
  /** A mesma lista na wiki em português (sem grupos). */
  effectsPt: string[];
  /** Comidas e bebidas que dão bônus de sorte ({{:Banana Pudding|RecipeRow}}). */
  foodsEn: string[];
}

/** Linhas de uma tabela de mensagens, juntando as linhas com rowspan (a 1ª célula vale para a seguinte). */
function messageRows(text: string, header: RegExp) {
  const t = tables(text).find((x) => header.test(x.raw));
  if (!t) throw new Error(`Sorte: tabela de mensagens não encontrada (${header})`);
  const out: { message: string; files: string[]; range: string }[] = [];
  for (const r of t.rows) {
    const fileCell = r.findIndex((c) => /\[\[File:Luck/.test(c));
    if (fileCell < 0) continue;
    const files = [...r[fileCell].matchAll(/\[\[File:([^|\]]+)/g)].map((m) => m[1].trim());
    const range = plain(r.slice(fileCell + 1).join(" ")).trim();
    if (fileCell === 0 && out.length) {
      // continuação de um rowspan: mesma mensagem, outra imagem
      out[out.length - 1].files.push(...files);
      continue;
    }
    // várias mensagens na mesma célula (<p> ou <br />): fica a primeira
    const message = plain(r[fileCell - 1].split(/<p>|<br\s*\/?>/i)[0]).trim();
    out.push({ message, files, range });
  }
  return out;
}

export async function buildLuck(): Promise<RawLuck> {
  const en = await wikitext("Luck");
  const rowsEn = messageRows(en, /!Message/);
  if (rowsEn.length !== ORDER.length) throw new Error(`Sorte: esperava ${ORDER.length} mensagens, achei ${rowsEn.length}`);
  const pt = await wikitext("Sorte", "pt");
  const rowsPt = messageRows(pt, /!Mensagem/);

  const effects = en.slice(en.indexOf("===Daily Luck Effects==="), en.indexOf("==Luck Buffs=="));
  const effectsEn: RawLuck["effectsEn"] = [];
  for (const line of effects.split("\n")) {
    const g = line.match(/^;\s*(.+)$/);
    if (g) effectsEn.push({ group: plain(g[1]).trim(), items: [] });
    else if (/^\*[^*]/.test(line) && effectsEn.length) effectsEn[effectsEn.length - 1].items.push(plain(line.replace(/^\*/, "").replace(/<ref[^>]*\/>|<ref[^>]*>.*?<\/ref>/g, "")).trim());
  }
  const ptEffects = pt.slice(pt.indexOf("==Efeitos=="), pt.indexOf("==Sorte Diária=="));
  const effectsPt = ptEffects
    .split("\n")
    .filter((l) => /^\*[^*]/.test(l))
    .map((l) => plain(l.replace(/^\*/, "")).trim());

  // só a tabela de comidas e bebidas (o anel da sorte vem depois, em outra tabela)
  const buffs = en.slice(en.indexOf("==Luck Buffs=="), en.indexOf("[[Rings|ring]]"));
  const foodsEn = [...buffs.matchAll(/\{\{:([^|}]+)\|RecipeRow\}\}/g), ...buffs.matchAll(/^\|\[\[([^\]|]+)\]\]\s*$/gm)].map((m) => m[1].trim());

  return {
    levels: ORDER.map((id, i) => ({
      id,
      messageEn: rowsEn[i].message,
      // a página em português pode juntar ou não as linhas; usa a da mesma ordem se houver todas
      messagePt: rowsPt.length === ORDER.length ? rowsPt[i].message : null,
      files: rowsEn[i].files,
      rangeEn: rowsEn[i].range,
    })),
    effectsEn,
    effectsPt,
    foodsEn: [...new Set(foodsEn)],
  };
}
