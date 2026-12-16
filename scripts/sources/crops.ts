/**
 * Cultivos: página Crops (fases, rebrota, sementes e preço da semente, ouro por dia),
 * estações da infobox de cada cultivo e dias de crescimento com fertilizante e
 * Agricultor da página Crop Growth Calendars.
 */
import { wikitext } from "../lib/wiki.ts";
import { allTables, infobox, plain, season, sections, SEASONS, slug, type Season } from "../lib/wikitext.ts";

/** Aumentos de velocidade da página Crop Growth Calendars ("10%*" vale também para o Agricultor). */
export const SPEED_STEPS = [0, 10, 20, 25, 33, 35, 43] as const;

export interface RawCrop {
  id: string;
  nameEn: string;
  seedNameEn: string;
  seasons: Season[];
  /** Dias de cada fase, sem a colheita. */
  stageDays: number[];
  /** Dias até colher, por aumento de velocidade (0, 10, 20, 25, 33, 35, 43). */
  growthDays: Record<string, number>;
  regrowDays: number | null;
  sellPrice: number | null;
  seedPrice: number | null;
  /** Páginas citadas como fonte da semente (lojas): "Pierre's General Store", "Oasis"... */
  seedSources: string[];
  harvestYield: number;
  trellis: boolean;
}

// Chá: arbusto (muda), não cultivo de canteiro
const SKIP = new Set(["Fiber", "Mixed Flower Seeds", "Mixed Seeds", "Tea Leaves"]);

function days(cell: string): number | null {
  const m = plain(cell).match(/(\d+)\s*days?/i);
  return m ? Number(m[1]) : null;
}

/** Dias até a primeira colheita em cada tabela ("Base", "10%*", ...) do calendário do cultivo. */
function growthFromCalendar(section: string, cropName: string): Record<string, number> {
  const out: Record<string, number> = {};
  for (const t of allTables(section)) {
    const label = plain(t.rows[0]?.join(" ") ?? "");
    const key = /^Base/.test(label) ? "0" : label.match(/^(\d+)%/)?.[1];
    if (!key || key in out) continue;
    // as células com imagem são os dias seguidos a partir do plantio (dia 0)
    const cells = t.rows.slice(2).flat().filter((c) => /\[\[File:/.test(c));
    const harvest = cells.findIndex((c, i) => i > 0 && !/Stage \d/i.test(c) && new RegExp(`File:${escape(cropName)}\\.png`, "i").test(c));
    if (harvest > 0) out[key] = harvest;
  }
  return out;
}

const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

export async function buildCrops(): Promise<{ crops: RawCrop[]; warnings: string[] }> {
  const page = await wikitext("Crops");
  const calendars = await wikitext("Crop Growth Calendars");
  const warnings: string[] = [];
  const trellis = new Set(
    [...(section(page, "Trellis Crops").match(/\[\[([^\]|]+)\]\]/g) ?? [])].map((l) => l.replace(/\[\[|\]\]/g, "")),
  );

  const crops: RawCrop[] = [];
  for (const group of sections(page, 2)) {
    if (!/^(Spring|Summer|Fall|Winter|Special) Crops$/.test(group.title)) continue;
    for (const s of sections(group.body, 3)) {
      const nameEn = s.title.match(/\[\[(?!File:)([^\]|]+)\]\]/)?.[1];
      if (!nameEn || SKIP.has(nameEn)) continue;
      const table = allTables(s.body)[0];
      if (!table) continue;
      const [header, first, second] = table.rows;
      const seedCell = first?.[0] ?? "";
      const seedNameEn = seedCell.match(/\[\[(?!File:)([^\]|]+)\]\]/)?.[1];
      if (!seedNameEn) {
        warnings.push(`Cultivo ${nameEn}: semente não encontrada`);
        continue;
      }
            // só preço de loja comum: o do Carrinho de Viagem (ex.: Grão de café, 2.500g) distorce o lucro
      const shopPrice = seedCell.match(/(?:Pierre|JojaMart|Oasis|Egg Festival)[^{]*\{\{Price\|([\d,]+)/);
      const seedPrice = Number(shopPrice?.[1]?.replace(/,/g, "")) || null;
      const seedSources = [...seedCell.matchAll(/\[\[(?!File:)([^\]|#]+)/g)].map((m) => m[1].trim()).filter((p) => p !== seedNameEn);

      const stageCols = header.filter((h) => /^Stage/.test(plain(h))).length;
      const dayCells = (second ?? []).map(plain);
      const stageDays = dayCells.slice(0, stageCols).map((c) => days(c) ?? 0);
      const total = dayCells.map((c) => c.match(/Total:\s*(\d+)/i)?.[1]).find(Boolean);
      const regrow = dayCells.map((c) => c.match(/Regrowth:\s*(\d+)/i)?.[1]).find(Boolean);
      const sell = first?.map((c) => c.match(/\{\{Qualityprice\|[^|]+\|(\d+)/i)?.[1]).find(Boolean);
      const yieldMatch = s.body.match(/(?:produces|yields?) (\d+) [a-z]/i);

      // estações: infobox da página do cultivo ("Corn": Verão e Outono)
      const box = infobox(await wikitext(nameEn));
      const allSeasons = /^\s*All\b/i.test(plain(box.season ?? ""));
      const seasons = allSeasons ? [...SEASONS] : SEASONS.filter((x) =>
        [...(box.season ?? "").matchAll(/\{\{Season\|(\w+)\}\}|\b(Spring|Summer|Fall|Winter)\b/gi)].some(
          (m) => season(m[1] ?? m[2]) === x,
        ),
      );
      if (!seasons.length) warnings.push(`Cultivo ${nameEn}: sem estação na infobox (${box.season ?? "vazio"})`);

      const calendar = calendarSection(calendars, nameEn);
      const growthDays = calendar ? growthFromCalendar(calendar, nameEn) : {};
      const totalDays = Number(total) || stageDays.reduce((a, b) => a + b, 0);
      if (growthDays["0"] !== undefined && growthDays["0"] !== totalDays)
        warnings.push(`Cultivo ${nameEn}: total ${totalDays} dias na página Crops, ${growthDays["0"]} no calendário`);
      growthDays["0"] = totalDays;
      for (const step of SPEED_STEPS)
        if (growthDays[String(step)] === undefined) warnings.push(`Cultivo ${nameEn}: sem dias para +${step}% no calendário`);

      crops.push({
        id: slug(nameEn),
        nameEn,
        seedNameEn,
        seasons,
        stageDays,
        growthDays,
        regrowDays: regrow ? Number(regrow) : null,
        sellPrice: sell ? Number(sell) : null,
        seedPrice,
        seedSources,
        harvestYield: yieldMatch ? Number(yieldMatch[1]) : 1,
        trellis: trellis.has(nameEn),
      });
    }
  }
  return { crops, warnings };
}

function section(text: string, title: string): string {
  return sections(text, 3).find((s) => s.title === title)?.body ?? "";
}

function calendarSection(text: string, name: string): string | null {
  const m = text.match(new RegExp(`<section begin="?${escape(name)}"?\\s*/>([\\s\\S]*?)<section end="?${escape(name)}"?\\s*/>`));
  return m?.[1] ?? null;
}

export interface RawFertilizer {
  id: "speedGro" | "deluxe" | "hyper";
  nameEn: string;
  speed: number;
}

/** Fertilizantes de velocidade: o percentual vem da primeira frase da página de cada um. */
export async function buildFertilizers(): Promise<RawFertilizer[]> {
  const pages = [
    { id: "speedGro" as const, nameEn: "Speed-Gro" },
    { id: "deluxe" as const, nameEn: "Deluxe Speed-Gro" },
    { id: "hyper" as const, nameEn: "Hyper Speed-Gro" },
  ];
  const out: RawFertilizer[] = [];
  for (const p of pages) {
    const m = (await wikitext(p.nameEn)).match(/speeds[^.]*?growth by (\d+)%/i);
    if (!m) throw new Error(`Fertilizante ${p.nameEn}: percentual não encontrado`);
    out.push({ ...p, speed: Number(m[1]) });
  }
  return out;
}
