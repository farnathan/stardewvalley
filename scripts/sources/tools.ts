/**
 * Melhorias de ferramentas no Ferreiro (Clint): níveis de cada ferramenta, barras e preço.
 * Lido da página Blacksmith ("Upgrade Tools"): uma tabela para as quatro ferramentas e a
 * peneira, outra para a lixeira. Os nomes em português vêm das páginas de cada ferramenta
 * na wiki em português ("Enxada de Cobre"...).
 */
import { ptTitles, wikitext } from "../lib/wiki.ts";
import { tables } from "../lib/wikitext.ts";

export interface RawToolLevel {
  nameEn: string;
  namePt: string | null;
  /** null quando a wiki não tem imagem (lixeira inicial). */
  file: string | null;
  /** Melhoria que leva a este nível (null no nível inicial). */
  upgrade: { barEn: string; bars: number; price: number } | null;
}

export interface RawTool {
  id: string;
  pageEn: string;
  levels: RawToolLevel[];
}

export interface RawTools {
  upgradeDays: number;
  tools: RawTool[];
}

/** Ferramentas que o Clint melhora: id, página na wiki, nome do item inicial e como se chamam as versões. */
const TOOLS = [
  { id: "hoe", page: "Hoes", base: "Hoe", tier: (t: string) => `${t} Hoe` },
  { id: "pickaxe", page: "Pickaxes", base: "Pickaxe", tier: (t: string) => `${t} Pickaxe` },
  { id: "axe", page: "Axes", base: "Axe", tier: (t: string) => `${t} Axe` },
  { id: "watering-can", page: "Watering Cans", base: "Watering Can", tier: (t: string) => `${t} Watering Can` },
  { id: "pan", page: "Pans", base: "Copper Pan", tier: (t: string) => `${t} Pan` },
  { id: "trash-can", page: "Trash Cans", base: "Trash Can", tier: (t: string) => `${t} Trash Can` },
] as const;

const TIER_PT: Record<string, string> = { Copper: "Cobre", Steel: "Aço", Gold: "Ouro", Iridium: "Irídio" };

/** "{{Name|Copper Bar|5}}" -> { barEn, bars }; "{{Price|2000}}" -> 2000. */
function rowUpgrade(cells: string[]) {
  const bar = cells.join(" ").match(/\{\{Name\|([^|}]+)\|(\d+)\}\}/);
  const price = cells.join(" ").match(/\{\{Price\|(\d+)\}\}/);
  if (!bar || !price) return null;
  return { barEn: bar[1].trim(), bars: Number(bar[2]), price: Number(price[1]) };
}

/** Arquivos de imagem citados numa célula ("[[File:Copper Hoe.png]]"). */
const files = (cell: string) => [...cell.matchAll(/\[\[File:([^|\]]+)/g)].map((m) => m[1].trim());

export async function buildTools(): Promise<RawTools> {
  const text = await wikitext("Blacksmith");
  const start = text.indexOf("==Upgrade Tools==");
  const end = text.indexOf("\n==", start + 5);
  if (start < 0) throw new Error("Blacksmith: seção Upgrade Tools não encontrada");
  const body = text.slice(start, end);
  const days = body.match(/takes (\d+) days to upgrade/);
  if (!days) throw new Error("Blacksmith: dias da melhoria não encontrados");
  const [toolTable, trashTable] = tables(body);
  if (!toolTable || !trashTable) throw new Error("Blacksmith: tabelas de melhoria não encontradas");

  // nível de cada linha: Copper, Steel, Gold, Iridium (coluna Name: "Copper Tool" / "Copper Trash Can")
  const rowsOf = (t: typeof toolTable) =>
    t.rows
      .filter((r) => !r[0].startsWith("Image") && rowUpgrade(r))
      .map((r) => ({ tier: r[1].trim().split(/\s+/)[0], files: files(r[0]), upgrade: rowUpgrade(r)! }));
  const toolRows = rowsOf(toolTable);
  const trashRows = rowsOf(trashTable);
  if (toolRows.length !== 4 || trashRows.length !== 4) throw new Error("Blacksmith: esperava 4 níveis de melhoria");

  const pt = await ptTitles(TOOLS.map((t) => t.page));
  const tools: RawTool[] = [];
  for (const t of TOOLS) {
    const ptPage = pt.get(t.page);
    const ptText = ptPage ? await wikitext(ptPage, "pt") : "";
    const ptName = (tier: string) => {
      const m = ptText.match(new RegExp(`^\\|\\s*([^|\\n\\[\\]{}]+? de ${TIER_PT[tier]})\\s*$`, "m"));
      return m ? m[1].trim() : null;
    };
    const rows = t.id === "trash-can" ? trashRows : toolRows;
    const levels: RawToolLevel[] = [];
    // nível inicial: a peneira já começa de cobre
    const baseTier = t.id === "pan" ? "Copper" : null;
    const basePt = ptName("Copper")?.replace(/ de Cobre$/, "") ?? null;
    levels.push({
      nameEn: t.base,
      namePt: baseTier ? ptName(baseTier) : basePt,
      file: t.id === "trash-can" ? null : `${t.base}.png`,
      upgrade: null,
    });
    for (const r of rows) {
      if (baseTier && r.tier === baseTier) continue;
      const nameEn = t.tier(r.tier);
      // imagem: a da linha com o nome da ferramenta, ou "Trash Can Copper.png"
      const file = r.files.find((f) => f === `${nameEn}.png`) ?? r.files.find((f) => f.includes(r.tier)) ?? `${nameEn}.png`;
      levels.push({ nameEn, namePt: ptName(r.tier), file, upgrade: r.upgrade });
    }
    tools.push({ id: t.id, pageEn: t.page, levels });
  }
  return { upgradeDays: Number(days[1]), tools };
}
