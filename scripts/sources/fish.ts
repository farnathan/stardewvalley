/**
 * Peixes: tabelas da página Fish (vara, Mercado Noturno, lendários, covo),
 * com rótulos de local em português tirados da página Peixes da wiki em português.
 */
import { wikitext } from "../lib/wiki.ts";
import { allTables, plain, season, sections, SEASONS, slug, to24h, type Season, type WikiTable } from "../lib/wikitext.ts";

export type FishKind = "pole" | "nightMarket" | "legendary" | "legendary2" | "crabPot";

export interface FishLocation {
  /** Nome do local em inglês, sem detalhes entre parênteses ("Mines", "Town River"). */
  key: string;
  labelEn: string;
  labelPt: string | null;
  /** Página da wiki do local (para o modo sem spoilers), ex.: "The Mines". */
  page: string | null;
}

export interface RawFish {
  nameEn: string;
  namePtPage: string | null;
  image: string;
  kind: FishKind;
  price: number | null;
  locations: FishLocation[];
  seasons: Season[];
  times: { start: number; end: number }[];
  weather: "sun" | "rain" | "any";
  difficulty: number | null;
  behaviorEn: string | null;
  behaviorPt: string | null;
}

const KIND_BY_SECTION: Record<string, FishKind> = {
  "Fishing Pole Fish": "pole",
  "Night Market Fish": "nightMarket",
  "Legendary Fish": "legendary",
  "Legendary Fish II": "legendary2",
  "Crab Pot Fish": "crabPot",
};

function column(table: WikiTable, name: RegExp): number {
  return table.rows[0].findIndex((c) => name.test(plain(c)));
}

function imageOf(row: string[]): string {
  return row[0]?.match(/\[\[File:([^|\]]+?)\.png/)?.[1] ?? "";
}

/** "[[Pelican Town|Town]] River, <br />[[Cindersap Forest|Forest]] Pond" -> entradas */
function splitLocations(cell: string): { text: string; page: string | null }[] {
  return cell
    .split(/,?\s*<br\s*\/?>\s*/i)
    .map((part) => {
      const page = part.match(/\[\[(?!File:)([^\]|#]+)/)?.[1]?.trim() ?? null;
      // lendários: frase descritiva; fica só a primeira frase
      const text = plain(part).replace(/,\s*$/, "").split(/\.\s/)[0].replace(/\.$/, "").trim();
      return { text, page };
    })
    .filter((e) => e.text && e.page); // "Ghost Drops", "Requires fishing level 4"...
}

function locationKey(text: string): string {
  return text.replace(/\s*\([^)]*\)/g, "").trim();
}

/** "6am – 11am 7pm – 2am", "Anytime" */
function parseTimes(cell: string): { start: number; end: number }[] {
  const text = plain(cell);
  const ranges = [...text.matchAll(/(\d{1,2}(?::\d\d)?\s*[ap]m)\s*[–-]\s*(\d{1,2}(?::\d\d)?\s*[ap]m)/gi)].map((m) => ({
    start: to24h(m[1])!,
    end: to24h(m[2], true)!,
  }));
  // "6am – 12am": meia-noite fecha o dia (2400)
  for (const r of ranges) if (r.end <= r.start) r.end += 2400;
  return ranges.length ? ranges : [{ start: 600, end: 2600 }];
}

/** Estações principais (ignora observações entre parênteses e "com Totem da Chuva"). */
function parseSeasons(cell: string): Season[] {
  const parts = cell.split(/<br\s*\/?>/i).filter((p) => !/^\s*\(|with \[\[/i.test(p));
  const joined = parts.join(" ");
  if (/All Seasons/i.test(joined.replace(/\([^)]*\)/g, ""))) return [...SEASONS];
  const out = new Set<Season>();
  for (const m of joined.replace(/\([^)]*\)/g, "").matchAll(/\{\{Season\|(\w+)\}\}/gi)) {
    const s = season(m[1]);
    if (s) out.add(s);
  }
  return SEASONS.filter((s) => out.has(s));
}

function parseWeather(cell: string): "sun" | "rain" | "any" {
  const w = [...cell.matchAll(/\{\{Weather inline\|(\w+)\}\}/gi)].map((m) => m[1].toLowerCase());
  if (w.includes("rain") && !w.includes("sun")) return "rain";
  if (w.includes("sun") && !w.includes("rain")) return "sun";
  return "any";
}

function parseDifficulty(cell: string): { difficulty: number | null; behavior: string | null } {
  const m = plain(cell).match(/(\d+)\s+(\S+)/);
  return m ? { difficulty: Number(m[1]), behavior: m[2] } : { difficulty: null, behavior: null };
}

function priceOf(cell: string): number | null {
  const m = cell.match(/\{\{Qualityprice\|[^|]+\|(\d+)/i);
  return m ? Number(m[1]) : null;
}

interface PtRow {
  name: string | null;
  locations: string[];
  behavior: string | null;
}

/** Linhas da página Peixes (pt), por nome do arquivo de imagem. */
async function ptRows(): Promise<Map<string, PtRow>> {
  const text = await wikitext("Peixes", "pt");
  const out = new Map<string, PtRow>();
  for (const t of allTables(text)) {
    if (!t.rows.length) continue;
    const loc = t.rows[0].findIndex((c) => /Local/i.test(plain(c)));
    const diff = t.rows[0].findIndex((c) => /Dificuldade/i.test(plain(c)));
    for (const r of t.rows) {
      const img = imageOf(r);
      if (!img || out.has(img)) continue;
      out.set(img, {
        name: r[1]?.match(/\[\[([^\]|]+)/)?.[1] ?? null,
        locations: loc >= 0 ? splitLocations(r[loc] ?? "").map((e) => e.text) : [],
        behavior: diff >= 0 ? parseDifficulty(r[diff] ?? "").behavior : null,
      });
    }
  }
  return out;
}

export async function buildFish(): Promise<RawFish[]> {
  const text = await wikitext("Fish");
  const pt = await ptRows();
  const fish: RawFish[] = [];
  for (const s of sections(text, 3)) {
    const kind = KIND_BY_SECTION[s.title];
    if (!kind) continue;
    const table = allTables(s.body).find((t) => t.rows.length > 1 && /Name/.test(plain(t.rows[0].join(" "))));
    if (!table) continue;
    const col = {
      name: column(table, /^Name$/),
      price: column(table, /^Price$/),
      location: column(table, /^Location$/),
      time: column(table, /^Time$/),
      season: column(table, /^Season$/),
      weather: column(table, /^Weather$/),
      difficulty: column(table, /Difficulty/),
    };
    for (const r of table.rows) {
      const image = imageOf(r);
      const nameEn = r[col.name]?.match(/\[\[([^\]|]+)/)?.[1]?.trim();
      if (!image || !nameEn) continue;
      const d = col.difficulty >= 0 ? parseDifficulty(r[col.difficulty] ?? "") : { difficulty: null, behavior: null };
      let locations: FishLocation[];
      let seasons: Season[];
      let times: { start: number; end: number }[];
      let weather: RawFish["weather"];
      if (kind === "nightMarket") {
        // submarino do Mercado Noturno: Inverno 15–17, das 17h às 2h
        locations = [{ key: "Night Market", labelEn: "Night Market", labelPt: null, page: "Night Market" }];
        seasons = ["winter"];
        times = [{ start: 1700, end: 2600 }];
        weather = "any";
      } else if (kind === "crabPot") {
        const place = plain(r[col.location] ?? "");
        locations = [{ key: place, labelEn: place, labelPt: null, page: null }];
        seasons = [...SEASONS];
        times = [{ start: 600, end: 2600 }];
        weather = "any";
      } else {
        locations = splitLocations(r[col.location] ?? "").map((e) => ({
          key: locationKey(e.text),
          labelEn: e.text,
          labelPt: null,
          page: e.page,
        }));
        seasons = parseSeasons(r[col.season] ?? "");
        times = parseTimes(r[col.time] ?? "");
        weather = parseWeather(r[col.weather] ?? "");
      }
      const ptRow = pt.get(image);
      fish.push({
        nameEn,
        namePtPage: ptRow?.name ?? null,
        image,
        kind,
        price: col.price >= 0 ? priceOf(r[col.price] ?? "") : null,
        locations,
        seasons,
        times,
        weather,
        difficulty: d.difficulty,
        behaviorEn: d.behavior,
        behaviorPt: ptRow?.behavior ?? null,
      });
    }
  }

  // rótulos em português. A página em português é mais antiga e às vezes junta ou ordena
  // os locais de outro jeito, então só aprende com certeza:
  // 1) peixes com um único local nas duas páginas;
  // 2) por eliminação: sobra um local sem rótulo de cada lado.
  const ptLabel = new Map<string, string>();
  const pairs = fish
    .filter((f) => f.kind === "pole" || f.kind === "legendary" || f.kind === "legendary2")
    .map((f) => ({ en: f.locations.map((l) => l.key), pt: (pt.get(f.image)?.locations ?? []).map(locationKey) }))
    .filter((p) => p.pt.length > 0);
  for (let changed = true; changed; ) {
    changed = false;
    const used = new Set(ptLabel.values());
    for (const p of pairs) {
      const en = p.en.filter((k) => !ptLabel.has(k));
      const ptLeft = p.pt.filter((x) => !used.has(x));
      if (en.length === 1 && ptLeft.length === 1 && p.en.length === p.pt.length) {
        ptLabel.set(en[0], ptLeft[0]);
        used.add(ptLeft[0]);
        changed = true;
      }
    }
  }
  for (const f of fish) for (const l of f.locations) l.labelPt = ptLabel.get(l.key) ?? null;

  // comportamento: "mixed" -> "misto", aprendido dos peixes que têm as duas versões
  const behavior = new Map<string, string>();
  for (const f of fish) if (f.behaviorEn && f.behaviorPt) behavior.set(f.behaviorEn, f.behaviorPt);
  for (const f of fish) if (f.behaviorEn && !f.behaviorPt) f.behaviorPt = behavior.get(f.behaviorEn) ?? null;
  return fish;
}

export const fishId = (nameEn: string) => slug(nameEn);
