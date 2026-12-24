/**
 * Gera os dados do jogo em src/data/<versão>/ a partir da Stardew Valley Wiki.
 *
 *   npm run data               usa o cache em scripts/cache/
 *   npm run data -- --refresh  busca tudo de novo na wiki
 *
 * Fontes:
 *  - Villagers, páginas dos aldeões     aniversário, casável, presentes por gosto
 *  - Modding:Gift_taste_data            dados brutos do jogo, para conferir e completar os presentes
 *  - Friendship                         presentes universais
 *  - Spring/Summer/Fall/Winter          datas dos festivais e aniversários (conferência)
 *  - Festivals                          local e horário dos festivais
 *  - Bundles (en) e Conjuntos (pt)      pacotes padrão do Centro Comunitário
 *  - Template:Description               nome em inglês -> ID do objeto, (O)<n>
 *  - langlinks (pt)                     nomes em português
 *
 * Correções à mão ficam em scripts/overrides.json. O relatório sai em scripts/report.md.
 * Nada é gravado se algum JSON não passar no schema (src/data/schema.ts).
 */
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { z } from "zod";
import {
  GameData,
  TASTES,
  type Bundle,
  type BundleItem,
  type Crop,
  type Fish,
  type ItemCategory,
  type Recipe,
  type Festival,
  type Room,
  type Taste,
  type UniversalGifts,
  type Villager,
} from "../src/data/schema.ts";
import { imageUrls, ptTitles, wikitext } from "./lib/wiki.ts";
import { buildCrops, buildFertilizers } from "./sources/crops.ts";
import { buildFish } from "./sources/fish.ts";
import { buildCollections, craftingRows } from "./sources/collections.ts";
import { buildLayouts } from "./sources/layouts.ts";
import { buildTools } from "./sources/tools.ts";
import { buildLuck } from "./sources/luck.ts";
import { buildAreas, buildFoods } from "./sources/areas.ts";
import { buildFestivalExtras } from "./sources/festivalShops.ts";
import { buildArtisan } from "./sources/artisan.ts";
import { buildFruitTrees } from "./sources/fruitTrees.ts";
import { buildRecipes, ingredientsOf, unlocksOf } from "./sources/recipes.ts";
import { allTables, plain, section, sections, season, SEASONS, slug, tables, to24h, type Season } from "./lib/wikitext.ts";

const GAME_VERSION = "1.6";
const ROOT = join(import.meta.dirname, "..");
const OUT_DIR = join(ROOT, "src", "data", GAME_VERSION);
const REPORT_FILE = join(import.meta.dirname, "report.md");

interface Overrides {
  itemIds: Record<string, string>;
  itemNamesPt: Record<string, string>;
  villagers: Record<string, Partial<Villager>>;
  festivals: Record<string, Partial<Festival>>;
  bundles: Record<string, Partial<Bundle>>;
  rooms: Record<string, Partial<Room>>;
}
const overrides: Overrides = JSON.parse(await readFile(join(import.meta.dirname, "overrides.json"), "utf8"));

// ---------------------------------------------------------------- relatório

const report = {
  warnings: [] as string[],
  giftsAddedFromGameData: [] as string[],
  idsLearnedFromGameData: [] as string[],
  itemsWithoutId: new Map<string, Set<string>>(),
};
const warn = (msg: string) => report.warnings.push(msg);

// ---------------------------------------------------------------- itens

/** nome em inglês (minúsculo) -> ID qualificado */
const idByName = new Map<string, string>();
/** nome sem pontuação ("warptotembeach") -> ID qualificado */
const idByNorm = new Map<string, string>();
/** ID qualificado -> nome em inglês (como aparece nas páginas) */
const nameById = new Map<string, string>();
/** ID qualificado -> nome do Template:Description (minúsculo, com maiúsculas reconstruídas) */
const descriptionName = new Map<string, string>();

const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, "");
const lookupId = (name: string) => idByName.get(name.toLowerCase().trim()) ?? idByNorm.get(norm(name));

async function loadItemIds() {
  const text = await wikitext("Template:Description");
  for (const line of text.split("\n")) {
    const m = line.match(/^\|([^=]+)=/);
    if (!m) continue;
    const alts = m[1].split("|").map((a) => a.trim());
    if (alts.length < 2 || !/^\d+$/.test(alts[0])) continue;
    // "|126|127|strange doll|...": dois IDs numa linha não dá para parear com os nomes; vai para overrides
    if (/^\d+$/.test(alts[1])) continue;
    const id = `(O)${alts[0]}`;
    for (const name of alts.slice(1)) {
      if (!idByName.has(name)) idByName.set(name, id);
      if (!idByNorm.has(norm(name))) idByNorm.set(norm(name), id);
    }
    if (!descriptionName.has(id)) descriptionName.set(id, titleCase(alts[1]));
  }
  for (const [name, id] of Object.entries(overrides.itemIds)) {
    if (name.startsWith("_")) continue;
    idByName.set(name.toLowerCase(), id);
    idByNorm.set(norm(name), id);
    nameById.set(id, name);
  }
}

/** Itens usados nos dados: só estes entram em items.json. */
const usedItems = new Map<string, string>(); // id -> nome em inglês

function itemId(nameEn: string, usedIn: string): string | null {
  const id = lookupId(nameEn);
  if (!id) {
    if (!report.itemsWithoutId.has(nameEn)) report.itemsWithoutId.set(nameEn, new Set());
    report.itemsWithoutId.get(nameEn)!.add(usedIn);
    return null;
  }
  if (!usedItems.has(id)) usedItems.set(id, nameById.get(id) ?? nameEn);
  if (!nameById.has(id)) nameById.set(id, nameEn);
  return id;
}

/** Parâmetros posicionais de {{Name|X|5|link=...}} -> ["X", "5"]. */
function templateArgs(t: string): string[] {
  return t
    .replace(/^\{\{|\}\}$/g, "")
    .split("|")
    .slice(1)
    .filter((p) => !p.includes("="))
    .map((p) => p.trim());
}

// ---------------------------------------------------------------- aldeões

async function giftTasteData(): Promise<Map<string, Record<Taste, string[]>>> {
  const text = await wikitext("Modding:Gift_taste_data");
  const out = new Map<string, Record<Taste, string[]>>();
  // formato do jogo: fala/IDs/fala/IDs/... na ordem amado, apreciado, desgostado, odiado, neutro
  const order: Taste[] = ["love", "like", "dislike", "hate", "neutral"];
  for (const m of text.matchAll(/^\s*"([^"]+)":\s*"([^"]*)"/gm)) {
    if (m[1].startsWith("Universal_")) continue;
    const parts = m[2].split("/");
    const tastes = {} as Record<Taste, string[]>;
    order.forEach((t, i) => (tastes[t] = (parts[i * 2 + 1] ?? "").split(" ").filter(Boolean)));
    out.set(m[1], tastes);
  }
  return out;
}

async function villagerNames(): Promise<{ name: string; marriageable: boolean }[]> {
  const text = await wikitext("Villagers");
  const list: { name: string; marriageable: boolean }[] = [];
  for (const s of sections(text, 2)) {
    if (/Non-giftable/i.test(s.title)) continue;
    const marriageable = /Marriage/i.test(s.title) && !/Non-marriage/i.test(s.title);
    for (const m of s.body.matchAll(/^File:[^|]+\|\[\[([^\]|]+)\]\]/gm)) list.push({ name: m[1], marriageable });
  }
  return list;
}

/** Itens da tabela de um gosto na página do aldeão. */
/** Páginas citadas como fonte de cada item (nome em inglês, minúsculo -> títulos), para o modo sem spoilers. */
const sourcesByName = new Map<string, Set<string>>();

/** "[[Ginger Island#Beach Resort|Ginger Island]] [[Fishing]]" -> ["Ginger Island", "Fishing"] */
function linkTargets(s: string): string[] {
  return [...s.matchAll(/\[\[(?!File:)([^\]|#]+)/gi)].map((m) => m[1].trim()).filter(Boolean);
}

function addSources(nameEn: string, cellText: string) {
  const key = nameEn.toLowerCase();
  if (!sourcesByName.has(key)) sourcesByName.set(key, new Set());
  for (const t of linkTargets(cellText)) sourcesByName.get(key)!.add(t);
}

/** Acrescenta páginas (títulos) como fonte de um item. */
function addSourcePages(nameEn: string, pages: string[]) {
  const key = nameEn.toLowerCase();
  if (!sourcesByName.has(key)) sourcesByName.set(key, new Set());
  for (const p of pages) if (p) sourcesByName.get(key)!.add(p);
}

function giftTable(body: string): { names: string[]; includesUniversal: boolean } {
  const names: string[] = [];
  let includesUniversal = false;
  for (const t of tables(body)) {
    for (const row of t.rows) {
      if (row.some((c) => /All \[\[Friendship#Universal/i.test(c))) includesUniversal = true;
      const i = row.findIndex((c) => /^\[\[File:/.test(c));
      const link = i >= 0 ? row[i + 1]?.match(/^\[\[([^\]|]+)/) : null;
      if (link) {
        names.push(link[1].trim());
        // colunas: Imagem, Nome, Descrição, Fonte[, Ingredientes]
        addSources(link[1].trim(), row[i + 3] ?? "");
      }
    }
  }
  return { names, includesUniversal };
}

async function buildVillagers(): Promise<Villager[]> {
  const raw = await giftTasteData();

  // 1ª passada: o que a página de cada aldeão lista e o que os dados do jogo dizem
  const pages: {
    name: string;
    marriageable: boolean;
    birthday: Villager["birthday"] | null;
    page: Record<Taste, { names: string[]; includesUniversal: boolean }>;
    raw: Record<Taste, string[]>;
  }[] = [];
  for (const { name, marriageable } of await villagerNames()) {
    const text = await wikitext(name);
    const start = text.indexOf("{{Infobox");
    const box = text.slice(start, text.indexOf("\n}}", start));
    // "{{Season|Fall|13}}" ou "{{Season|Summer}} 13"
    const bday = box.match(/\|\s*birthday\s*=\s*\{\{Season\|(\w+)(?:\|(\d+))?\}\}\s*(\d+)?/i);
    if (!bday) warn(`${name}: aniversário não encontrado na infobox`);
    const giftsSection = section(text, /^==\s*Gifts\s*==\s*$/m);
    const page = {} as Record<Taste, { names: string[]; includesUniversal: boolean }>;
    for (const taste of TASTES)
      page[taste] = giftTable(section(giftsSection, new RegExp(`^===\\s*${taste}\\s*===\\s*$`, "mi")));
    if (!raw.has(name)) warn(`${name}: sem entrada em Modding:Gift_taste_data`);
    pages.push({
      name,
      marriageable,
      birthday: bday ? { season: season(bday[1])!, day: Number(bday[2] ?? bday[3]) } : null,
      page,
      raw: raw.get(name) ?? { love: [], like: [], neutral: [], dislike: [], hate: [] },
    });
  }

  // 2ª passada: aprende IDs de texto (Book_Void, BasiliskPaw...) comparando página e dados do jogo
  const isTextId = (x: string) => !/^-?\d+$/.test(x) && !/^(book_item|category_)/i.test(x);
  const known = () => new Set(idByName.values());
  const occurrences: { names: string[]; ids: string[]; where: string }[] = [];
  for (const v of pages)
    for (const taste of TASTES)
      occurrences.push({
        names: v.page[taste].names.filter((n) => !lookupId(n)),
        ids: v.raw[taste].filter(isTextId).map((x) => `(O)${x}`),
        where: `${v.name}, ${taste}`,
      });
  const learn = (n: string, id: string, why: string) => {
    idByName.set(n.toLowerCase(), id);
    idByNorm.set(norm(n), id);
    report.idsLearnedFromGameData.push(`${n} = ${id} (${why})`);
  };
  for (const o of occurrences)
    for (const n of o.names) {
      const id = o.ids.find((x) => norm(x.slice(3)) === norm(n));
      if (id && !lookupId(n)) learn(n, id, `nome igual ao ID, ${o.where}`);
    }
  for (let changed = true; changed; ) {
    changed = false;
    const taken = known();
    const candidates = new Map<string, Set<string> | null>();
    for (const o of occurrences) {
      const names = o.names.filter((n) => !lookupId(n));
      const ids = o.ids.filter((x) => !taken.has(x));
      for (const n of names) {
        const prev = candidates.get(n);
        candidates.set(n, prev === undefined ? new Set(ids) : new Set([...(prev ?? [])].filter((x) => ids.includes(x))));
      }
    }
    for (const [n, c] of candidates)
      if (c && c.size === 1) {
        learn(n, [...c][0], "única opção nos dados do jogo");
        changed = true;
        break;
      }
  }

  // 3ª passada: monta os presentes e completa com o que só os dados do jogo têm
  const villagers: Villager[] = [];
  for (const v of pages) {
    const gifts = {} as Villager["gifts"];
    const onPage = new Set<string>();
    for (const taste of TASTES) {
      const ids: string[] = [];
      for (const n of v.page[taste].names) {
        const id = itemId(n, `presentes de ${v.name}`);
        if (id) ids.push(id);
      }
      ids.forEach((id) => onPage.add(id));
      gifts[taste] = { items: ids, includesUniversal: v.page[taste].includesUniversal };
    }
    for (const taste of TASTES)
      for (const x of v.raw[taste]) {
        if (!/^\d+$/.test(x)) continue;
        const id = `(O)${x}`;
        if (onPage.has(id)) continue;
        const nameEn = nameById.get(id) ?? descriptionName.get(id);
        if (!nameEn) {
          warn(`${v.name}: ID ${id} (${taste}) dos dados do jogo não tem nome conhecido`);
          continue;
        }
        itemId(nameEn, `presentes de ${v.name}`);
        gifts[taste].items.push(id);
        onPage.add(id);
        report.giftsAddedFromGameData.push(`${v.name} ${taste}: ${nameEn} ${id}`);
      }
    for (const taste of TASTES) gifts[taste].items = [...new Set(gifts[taste].items)];
    villagers.push({
      id: slug(v.name),
      nameEn: v.name,
      namePt: v.name,
      birthday: v.birthday as Villager["birthday"],
      marriageable: v.marriageable,
      image: null,
      gifts,
    });
  }
  return villagers;
}

function titleCase(s: string): string {
  return s
    .replace(/(^|[\s-])(\p{L})/gu, (_, a, b) => a + b.toUpperCase())
    .replace(/\b(Ii|Iii|Iv|Vi)\b/g, (r) => r.toUpperCase());
}

// ---------------------------------------------------------------- presentes universais

async function buildUniversalGifts(): Promise<UniversalGifts> {
  const text = await wikitext("Friendship");
  const names: Record<Taste, string> = {
    love: "Loves",
    like: "Likes",
    neutral: "Neutrals",
    dislike: "Dislikes",
    hate: "Hates",
  };
  const out = {} as UniversalGifts;
  for (const taste of TASTES) {
    let body = section(text, new RegExp(`^===\\s*Universal ${names[taste]}\\s*===\\s*$`, "m"));
    body = body.split(/^====/m)[0]; // sem a subseção de exceções
    const items: string[] = [];
    const groups: string[] = [];
    for (const line of body.split("\n")) {
      if (!line.startsWith("*")) continue;
      const single = line.match(/^\*\s*\{\{Name\|([^|}]+)[^}]*\}\}\s*$/);
      if (single) {
        const id = itemId(single[1], `universais (${taste})`);
        if (id) items.push(id);
      } else groups.push(plain(line.replace(/^\*+/, "")));
    }
    out[taste] = { items, groups };
  }
  return out;
}

// ---------------------------------------------------------------- calendário (estações)

interface SeasonEvents {
  festivals: { name: string; startDay: number; endDay: number; passive: boolean }[];
  birthdays: { name: string; day: number }[];
}

async function seasonEvents(s: Season): Promise<SeasonEvents> {
  const text = await wikitext(titleCase(s));
  const out: SeasonEvents = { festivals: [], birthdays: [] };
  for (const row of tables(section(text, /^===\s*Festivals\s*===\s*$/m))[0]?.rows ?? []) {
    const days = row[0]?.match(/^(\d+)(?:\s*[–-]\s*(\d+))?$/);
    const name = row[1]?.match(/\[\[([^\]|]+)(?:\|[^\]]*)?\]\]\s*<\/p>|\[\[(?!File:)([^\]|]+)/);
    if (!days || !name) continue;
    out.festivals.push({
      name: (name[1] ?? name[2]).trim(),
      startDay: Number(days[1]),
      endDay: Number(days[2] ?? days[1]),
      passive: !/Calendar Flag/.test(row[1]),
    });
  }
  for (const row of tables(section(text, /^===\s*Birthdays\s*===\s*$/m))[0]?.rows ?? []) {
    const name = row[1]?.match(/\[\[(?!File:)([^\]|]+)/);
    if (name && /^\d+$/.test(row[0])) out.birthdays.push({ name: name[1].trim(), day: Number(row[0]) });
  }
  return out;
}

// ---------------------------------------------------------------- festivais

const TIME = String.raw`\d{1,2}(?::\d\d)?\s*[ap]\.?m\.?`;
const TIME_RE = new RegExp(
  String.raw`(?:between|from|starts at|begins at|opens at)\s+(${TIME})\s*(?:and ends at|until|and|to|-|–)\s*(${TIME})`,
  "i",
);

function festivalDetails(body: string): { location: string | null; time: { start: number; end: number } | null } {
  const text = body.replace(/\[\[File:[^\]]*\]\]/g, "").replace(/\{\{Main article[^}]*\}\}/g, "");
  const t = text.match(TIME_RE);
  const time = t ? { start: to24h(t[1])!, end: to24h(t[2], true)! } : null;
  const loc =
    text.match(/(?:entering|enter)\s+(?:the\s+)?\[\[(?:[^\]|]+\|)?([^\]]+)\]\]/i) ??
    text.match(/(?:takes place|is held|occurs)[^.]*?\b(?:in|on|at)\s+(?:the\s+)?\[\[(?:[^\]|]+\|)?([^\]]+)\]\]/i) ??
    text.match(/(?:takes place|is held|occurs)\s+(?:in|on|at)\s+the\s+([A-Z]\w+)/);
  return { location: loc ? titleCase(loc[1].replace(/^the\s+/i, "")) : null, time };
}

type RawFestival = Omit<Festival, "shop" | "bring" | "grange" | "giftMultiplier">;
async function buildFestivals(): Promise<{ festivals: RawFestival[]; birthdays: Map<string, { season: Season; day: number }> }> {
  const page = await wikitext("Festivals");
  const bodies = new Map(sections(page, 3).map((s) => [s.title, s.body]));
  const festivals: RawFestival[] = [];
  const birthdays = new Map<string, { season: Season; day: number }>();
  for (const s of SEASONS) {
    const ev = await seasonEvents(s);
    for (const b of ev.birthdays) birthdays.set(b.name, { season: s, day: b.day });
    for (const f of ev.festivals) {
      const body = bodies.get(f.name);
      if (!body) warn(`Festival ${f.name}: sem seção na página Festivals`);
      const d = festivalDetails(body ?? "");
      const id = slug(f.name);
      if (!d.location && !overrides.festivals[id]?.location) warn(`Festival ${f.name}: local não encontrado`);
      if (!d.time && !overrides.festivals[id]?.time) warn(`Festival ${f.name}: horário não encontrado`);
      festivals.push({
        id,
        nameEn: f.name,
        namePt: null,
        season: s,
        startDay: f.startDay,
        endDay: f.endDay,
        passive: f.passive,
        location: d.location ?? (null as any),
        locationPt: null,
        time: d.time ?? (null as any),
      });
    }
  }
  return { festivals, birthdays };
}

// ---------------------------------------------------------------- pacotes

const QUALITY: Record<string, 0 | 1 | 2 | 4> = { silver: 1, gold: 2, iridium: 4 };

interface RawBundle {
  nameEn: string;
  image: string;
  table: ReturnType<typeof tables>[number];
}

function bundleTables(text: string): RawBundle[] {
  return allTables(text)
    .filter((t) => /id="/.test(t.header) && /Bundle (Slot|Purchase)[^|\]]*\.png/.test(t.raw))
    .map((t) => ({
      nameEn: plain(t.header.replace(/^!.*?\|(?=\[\[File:|[^|]*$)/, "")),
      image: t.raw.match(/\[\[File:([^|\]]+?)\.png\|center\]\]/)?.[1] ?? "",
      table: t,
    }));
}

/** Uma linha de item: nome, quantidade, qualidade mínima e de onde vem. */
function bundleRow(row: string[], collectSources = true): { nameEn: string; quantity: number; minQuality: 0 | 1 | 2 | 4; source: string } | null {
  const idx = row.findIndex((c) => /\{\{(Name|Quality)\|/.test(c) && !/Reward/.test(c));
  if (idx < 0 || row.some((c) => /Reward:/.test(c))) return null;
  const cell = row[idx];
  const sourceRaw = row.slice(idx + 1).join(" ");
  const source = plain(sourceRaw);
  const q = cell.match(/\{\{Quality\|[^}]+\}\}/);
  if (q) {
    const [name, quality] = templateArgs(q[0]);
    const count = plain(cell).match(/\((\d+)\)/);
    if (collectSources) addSources(name, sourceRaw);
    return { nameEn: name, quantity: count ? Number(count[1]) : 1, minQuality: QUALITY[quality.toLowerCase()] ?? 0, source };
  }
  const [name, qty] = templateArgs(cell.match(/\{\{Name\|[^}]+\}\}/)![0]);
  if (collectSources) addSources(name, sourceRaw);
  return { nameEn: name, quantity: /^\d+$/.test(qty ?? "") ? Number(qty) : 1, minQuality: 0, source };
}

/** Arquivo de imagem de cada pacote (o mesmo da tabela da wiki). */
const bundleImageFile = new Map<string, string>();

async function buildBundles() {
  const en = section(await wikitext("Bundles"), /^==\s*Standard Bundles\s*==\s*$/m);
  const ptText = await wikitext("Conjuntos", "pt");

  // pacotes em português, casados pelo nome do arquivo de imagem
  const ptByImage = new Map<string, { name: string; room: string; roomReward: string; rows: string[][] }>();
  for (const s of sections(ptText, 2)) {
    const roomReward = allTables(s.body).find((t) => /Bundle Complete Balloon/.test(t.raw) && !/id="/.test(t.raw));
    for (const b of bundleTables(s.body))
      ptByImage.set(b.image, {
        name: b.nameEn,
        room: s.title,
        roomReward: roomReward ? plain(roomReward.rows.flat().at(-1) ?? "") : "",
        rows: b.table.rows,
      });
  }

  const rooms: Room[] = [];
  const bundles: Bundle[] = [];
  for (const s of sections(en, 3)) {
    const roomId = slug(s.title);
    const rewardTable = tables(s.body).find((t) => /Bundle Complete Balloon/.test(t.raw));
    const room: Room = {
      id: roomId,
      nameEn: s.title,
      namePt: null,
      rewardEn: rewardTable ? plain(rewardTable.rows.flat().at(-1) ?? "") : "",
      rewardPt: null,
      bundleIds: [],
    };
    for (const b of bundleTables(s.body)) {
      const goldCost = b.table.raw.match(/Bundle Purchase[^|\]]*\.png[^\n]*\{\{Price\|(\d+)\}\}/);
      const id = goldCost ? `vault-${goldCost[1]}` : slug(b.nameEn.replace(/ Bundle$/, ""));
      const pt = ptByImage.get(b.image);
      if (!pt) warn(`Pacote ${b.nameEn}: sem correspondente na wiki em português (imagem ${b.image})`);
      else {
        room.namePt ??= pt.room;
        room.rewardPt ??= pt.roomReward || null;
      }
      const ptSources = new Map<string, string>();
      for (const row of pt?.rows ?? []) {
        const r = bundleRow(row, false);
        if (r) ptSources.set(r.nameEn.toLowerCase(), r.source);
      }

      const items: BundleItem[] = [];
      let reward: Bundle["reward"] = null;
      for (const [i, row] of b.table.rows.entries()) {
        if (row.some((c) => /Reward:/.test(c))) {
          const r = b.table.rows[i].join(" ").match(/\{\{Name\|[^}]+\}\}/);
          if (r) {
            const [name, qty] = templateArgs(r[0]);
            const rid = itemId(name, `recompensa de ${b.nameEn}`);
            if (rid) reward = { itemId: rid, quantity: /^\d+$/.test(qty ?? "") ? Number(qty) : 1 };
          }
          continue;
        }
        const r = bundleRow(row);
        if (!r) continue;
        const iid = itemId(r.nameEn, b.nameEn);
        if (!iid) continue;
        items.push({
          itemId: iid,
          quantity: r.quantity,
          minQuality: r.minQuality,
          sourceEn: r.source,
          sourcePt: ptSources.get(r.nameEn.toLowerCase()) ?? null,
        });
      }
      const gold = goldCost;
      bundles.push({
        id,
        roomId,
        nameEn: b.nameEn,
        namePt: pt?.name ?? null,
        items,
        slots: gold ? 1 : (b.table.raw.match(/Bundle Slot\.png/g) ?? []).length,
        goldCost: gold ? Number(gold[1]) : null,
        reward,
        image: null,
      });
      if (b.image) bundleImageFile.set(id, `${b.image}.png`);
      room.bundleIds.push(id);
    }
    if (room.bundleIds.length) rooms.push(room);
  }
  return { rooms, bundles };
}

// ---------------------------------------------------------------- overrides e nomes

function applyOverrides<T extends { id: string }>(list: T[], o: Record<string, Partial<T>>, kind: string): T[] {
  const ids = new Set(list.map((x) => x.id));
  for (const key of Object.keys(o)) if (!key.startsWith("_") && !ids.has(key)) warn(`overrides.${kind}.${key}: ID não existe`);
  return list.map((x) => ({ ...x, ...(o[x.id] ?? {}) }));
}

// ---------------------------------------------------------------- peixes e receitas: rótulos

/** Ingredientes genéricos das receitas. */
const GENERIC_INGREDIENTS: Record<string, string> = { "Any Fish": "Qualquer peixe" };

/** Tipos de água nos nomes dos locais de pesca ("Town River" = rio da cidade). */
const WATER_PT: Record<string, string> = {
  River: "Rio",
  Rivers: "Rios",
  Pond: "Lagoa",
  Lake: "Lago",
  Waterfalls: "Cachoeiras",
  Oceans: "Oceano",
  Freshwater: "Água doce",
};

/**
 * Local sem rótulo na wiki em português: monta com o nome da página em português,
 * ex.: "Town River" (página Pelican Town) -> "Rio — Vila Pelicanos".
 */
function composeLocationPt(l: { key: string; labelEn: string; page: string | null }, pt: Map<string, string>): string | null {
  if (WATER_PT[l.key]) return WATER_PT[l.key];
  const pagePt = l.page ? pt.get(l.page) : undefined;
  const water = l.key.match(/\s(\w+)$/)?.[1];
  if (pagePt && water && WATER_PT[water]) return `${WATER_PT[water]} — ${pagePt}`;
  // o próprio local é a página ("Sewers" = "The Sewers"); "Forest Farm" (página Farm Maps) não é
  const same = (x: string) => x.toLowerCase().replace(/^the\s+/, "");
  if (pagePt && l.page && same(l.key) === same(l.page)) return pagePt;
  return null;
}

// ---------------------------------------------------------------- main

const missingCollectionPt = new Set<string>();

async function main() {
  await loadItemIds();
  const villagersRaw = await buildVillagers();
  const universalGifts = await buildUniversalGifts();
  const { festivals: festivalsRaw, birthdays } = await buildFestivals();
  const bundlesRaw = await buildBundles();

  // ---- cultivos, peixes e receitas (Fase 3)
  const category = new Map<string, ItemCategory>();
  const price = new Map<string, number>();
  const setCategory = (id: string, c: ItemCategory) => {
    if (!category.has(id)) category.set(id, c);
  };
  const SEASON_PAGE: Record<string, string> = { spring: "Spring", summer: "Summer", fall: "Fall", winter: "Winter" };

  const cropResult = await buildCrops();
  cropResult.warnings.forEach(warn);
  const cropsRaw: Crop[] = [];
  for (const c of cropResult.crops) {
    const harvestItemId = itemId(c.nameEn, `cultivo ${c.nameEn}`);
    const seedItemId = itemId(c.seedNameEn, `semente de ${c.nameEn}`);
    if (!harvestItemId || !seedItemId) continue;
    setCategory(harvestItemId, "crop");
    setCategory(seedItemId, "seed");
    if (c.sellPrice) price.set(harvestItemId, c.sellPrice);
    addSourcePages(c.nameEn, ["Farming", ...c.seasons.map((x) => SEASON_PAGE[x])]);
    addSourcePages(c.seedNameEn, c.seedSources);
    cropsRaw.push({
      id: c.id,
      harvestItemId,
      seedItemId,
      seasons: c.seasons,
      stageDays: c.stageDays,
      growthDays: c.growthDays as Crop["growthDays"],
      regrowDays: c.regrowDays,
      sellPrice: c.sellPrice,
      seedPrice: c.seedPrice,
      seedSources: c.seedSources,
      harvestYield: c.harvestYield,
      trellis: c.trellis,
    });
  }

  const fertilizers = [];
  for (const f of await buildFertilizers()) {
    const id = itemId(f.nameEn, "fertilizantes");
    if (id) fertilizers.push({ id: f.id, itemId: id, speed: f.speed });
  }

  const fishResult = await buildFish();
  const fishRaw: (Fish & { namePtPage: string | null })[] = [];
  for (const f of fishResult) {
    const id = itemId(f.nameEn, `peixe ${f.nameEn}`);
    if (!id) continue;
    setCategory(id, "fish");
    if (f.price) price.set(id, f.price);
    addSourcePages(f.nameEn, [
      f.kind === "crabPot" ? "Crab Pot" : "Fishing",
      ...f.locations.map((l) => l.page ?? ""),
      ...(f.seasons.length < 4 ? f.seasons.map((x) => SEASON_PAGE[x]) : []),
    ]);
    fishRaw.push({
      id: slug(f.nameEn),
      itemId: id,
      kind: f.kind,
      locations: f.locations,
      seasons: f.seasons,
      times: f.times,
      weather: f.weather,
      difficulty: f.difficulty,
      behaviorEn: f.behaviorEn,
      behaviorPt: f.behaviorPt,
      price: f.price,
      namePtPage: f.namePtPage,
    });
  }

  const villagerIds = new Set(villagersRaw.map((v) => v.id));
  const recipesRaw: Recipe[] = [];
  for (const r of await buildRecipes()) {
    const id = itemId(r.dishEn, `receita ${r.dishEn}`);
    if (!id) continue;
    setCategory(id, "cooking");
    if (r.sellPrice) price.set(id, r.sellPrice);
    const ingredients = r.ingredients.map((i) => ({
      itemId: i.category ? null : itemId(i.nameEn, `ingrediente de ${r.dishEn}`),
      labelEn: i.nameEn,
      labelPt: i.category ? (GENERIC_INGREDIENTS[i.nameEn] ?? null) : null,
      quantity: i.quantity,
    }));
    if (ingredients.some((i) => !i.itemId && !i.labelPt)) warn(`Receita ${r.dishEn}: ingrediente sem ID ou rótulo`);
    const unlocks: Recipe["unlocks"] = [];
    for (const u of r.unlocks) {
      if (u.kind === "mail" || u.kind === "event") {
        const villagerId = slug(u.villagerEn);
        if (!villagerIds.has(villagerId)) warn(`Receita ${r.dishEn}: aldeão ${u.villagerEn} não existe`);
        unlocks.push({ kind: u.kind, villagerId, hearts: u.hearts });
      } else if (u.kind === "tv") {
        const s = season(u.season);
        if (s) unlocks.push({ kind: "tv", season: s, day: u.day, year: u.year });
      } else if (u.kind === "skill") {
        unlocks.push({ kind: "skill", skill: u.skill as "farming", level: u.level });
      } else if (u.kind === "mastery") {
        unlocks.push({ kind: "mastery", skill: u.skill as "farming" });
      } else if (u.kind === "shop") {
        unlocks.push({ kind: "shop", placeEn: u.placeEn, placePt: null, placePage: u.placePage, price: u.price });
      } else if (u.kind === "other") {
        warn(`Receita ${r.dishEn}: forma de aprender não reconhecida ("${u.textEn}")`);
        unlocks.push(u);
      } else unlocks.push(u);
    }
    recipesRaw.push({ id: r.id, itemId: id, type: "cooking", ingredients: ingredients.filter((i) => i.itemId || i.labelPt), unlocks });
  }

  // ---- guia de layout: aspersores, estufa e espantalhos
  const rawLayouts = await buildLayouts();
  const SPRINKLER_ID: Record<string, "sprinkler" | "quality" | "iridium"> = {
    Sprinkler: "sprinkler",
    "Quality Sprinkler": "quality",
    "Iridium Sprinkler": "iridium",
  };
  const layoutIds = {
    sprinklers: rawLayouts.sprinklers.map((s) => ({
      ...s,
      itemId: itemId(s.nameEn, "guia de layout"),
      ingredients: s.ingredients.map((i) => ({ itemId: itemId(i.nameEn, `ingrediente de ${s.nameEn}`), quantity: i.quantity })),
    })),
    nozzleItemId: itemId("Pressure Nozzle", "guia de layout"),
    scarecrows: rawLayouts.scarecrows.map((s) => ({ ...s, itemId: lookupId(s.nameEn) ?? null })),
  };

  // ---- ferreiro: melhorias de ferramentas
  const rawTools = await buildTools();

  // ---- sorte do dia (Vidente da TV)
  const rawLuck = await buildLuck();
  const luckFoods = rawLuck.foodsEn.map((n) => itemId(n, "comida com sorte")).filter((x): x is string => !!x);

  // ---- barril ou jarra
  const rawArtisan = await buildArtisan();
  const usedOnly = (names: string[]) => names.map((n) => lookupId(n)).filter((id): id is string => !!id && usedItems.has(id));
  const artisan = {
    wine: { ...rawArtisan.wine, productItemId: itemId("Wine", "barril") },
    juice: { ...rawArtisan.juice, productItemId: itemId("Juice", "barril") },
    jelly: { ...rawArtisan.jelly, productItemId: itemId("Jelly", "jarra") },
    pickles: { ...rawArtisan.pickles, productItemId: itemId("Pickles", "jarra") },
    kegFixed: rawArtisan.kegFixed.flatMap((k) => {
      const product = itemId(k.productEn, "barril");
      const ingredient = lookupId(k.ingredientEn) && usedItems.has(lookupId(k.ingredientEn)!) ? lookupId(k.ingredientEn)! : null;
      return product && ingredient ? [{ productItemId: product, ingredientItemId: ingredient, quantity: k.quantity, price: k.price, minutes: k.minutes }] : [];
    }),
    // só frutas e legumes que já estão nos dados (cultivos)
    fruits: usedOnly(rawArtisan.fruitsEn),
    vegetables: usedOnly(rawArtisan.vegetablesEn),
    artisanPercent: rawArtisan.artisanPercent,
    artisanExcept: rawArtisan.artisanExceptEn.map((n) => lookupId(n)).filter((id): id is string => !!id),
    kegItemId: itemId("Keg", "barril"),
    jarItemId: itemId("Preserves Jar", "jarra"),
  };

  // ---- árvores frutíferas (registro no Hoje)
  const rawTrees = await buildFruitTrees();
  const fruitTrees = {
    growDays: rawTrees.growDays,
    speed: rawTrees.speed,
    trees: rawTrees.trees.flatMap((t) => {
      const sapling = itemId(t.saplingEn, "árvore frutífera");
      const fruit = itemId(t.fruitEn, "árvore frutífera");
      // sem preço no Pierre: a muda vem da Ilha Gengibre (Banana, Manga)
      return sapling && fruit ? [{ id: slug(t.treeEn), saplingItemId: sapling, fruitItemId: fruit, season: t.season, price: t.price, area: t.price ? null : "island" }] : [];
    }),
  };

  // ---- guia das áreas: Oásis, armas e comidas para levar
  const rawAreas = await buildAreas();
  // a loja do Oásis também vende roupas e móveis; ficam as sementes e plantas
  const oasisShop = rawAreas.oasis
    .filter((o) => /Seeds$|^Seasonal Plant$/.test(o.nameEn))
    .map((o) => ({ itemId: itemId(o.nameEn, "loja do Oásis"), price: o.price }))
    .filter((o): o is { itemId: string; price: number } => !!o.itemId);
  const dishIds = new Map(recipesRaw.map((r) => [nameById.get(r.itemId) ?? r.itemId, r.itemId]));
  const rawFoods = await buildFoods((await buildRecipes()).map((r) => r.dishEn));
  const weaponPt = await ptTitles([...rawAreas.weapons.map((w) => w.nameEn), ...rawAreas.minesRewards.map((r) => r.nameEn), "Adventurer's Guild"]);
  const toolBars = new Map(
    rawTools.tools.flatMap((t) => t.levels.flatMap((l) => (l.upgrade ? [[l.upgrade.barEn, itemId(l.upgrade.barEn, "melhoria de ferramenta")] as const] : []))),
  );
  for (const t of rawTools.tools)
    for (const l of t.levels) if (!l.namePt) warn(`${l.nameEn}: sem nome em português na wiki`);

  // ---- coleções e Perfeição (Fase 4)
  const rawCollections = await buildCollections();
  const collectionLists = {
    shipped: rawCollections.shipped,
    fish: rawCollections.fish,
    artifacts: rawCollections.artifacts,
    minerals: rawCollections.minerals,
    cooking: rawCollections.cooking,
    crafting: rawCollections.crafting,
  };
  const collectionIds = Object.fromEntries(
    Object.entries(collectionLists).map(([k, names]) => [k, names.map((n) => ({ nameEn: n, itemId: itemId(n, `coleção ${k}`) }))]),
  ) as Record<keyof typeof collectionLists, { nameEn: string; itemId: string | null }[]>;
  const expected: Record<string, number | undefined> = {
    shipped: rawCollections.perfection.find((c) => c.id === "shipped")?.total,
    fish: rawCollections.perfection.find((c) => c.id === "fish")?.total,
    cooking: rawCollections.perfection.find((c) => c.id === "cooking")?.total,
    crafting: rawCollections.perfection.find((c) => c.id === "crafting")?.total,
  };
  for (const [k, total] of Object.entries(expected))
    if (total !== undefined && collectionLists[k as keyof typeof collectionLists].length !== total)
      warn(`Coleção ${k}: ${collectionLists[k as keyof typeof collectionLists].length} itens, a Perfeição pede ${total}`);

  // nomes em português
  const pt = await ptTitles([
    ...Object.values(collectionLists).flat(),
    ...rawLayouts.scarecrows.map((s) => s.nameEn),
    ...villagersRaw.map((v) => v.nameEn),
    ...festivalsRaw.map((f) => f.nameEn),
    ...festivalsRaw.flatMap((f) => [f.location, `The ${f.location}`]),
    ...usedItems.values(),
    // título da página pode ser o do Template:Description ("Warp Totem: Desert")
    ...[...usedItems.keys()].map((id) => descriptionName.get(id) ?? ""),
    // locais, lojas e fontes (para mostrar em português)
    ...[...sourcesByName.values()].flatMap((x) => [...x]),
    ...fishRaw.flatMap((f) => f.locations.map((l) => l.page ?? "")),
    ...recipesRaw.flatMap((r) => r.unlocks.map((u) => (u.kind === "shop" ? (u.placePage ?? "") : ""))),
    "Night Market",
  ]);
  const pageNames = Object.fromEntries(
    [...new Set([...sourcesByName.values()].flatMap((x) => [...x]).concat(fishRaw.flatMap((f) => f.locations.map((l) => l.page ?? ""))))]
      .filter((t) => t && pt.has(t))
      .sort()
      .map((t) => [t, pt.get(t)!]),
  );
  const crops = cropsRaw;
  const fishNamePt = new Map(fishRaw.map((f) => [f.itemId, f.namePtPage]));
  const fish: Fish[] = fishRaw.map(({ namePtPage: _drop, ...f }) => ({
    ...f,
    locations: f.locations.map((l) => ({ ...l, labelPt: l.labelPt ?? composeLocationPt(l, pt) })),
  }));
  for (const f of fish)
    for (const l of f.locations) if (!l.labelPt) warn(`Peixe ${f.id}: local "${l.labelEn}" sem nome em português`);
  const recipes: Recipe[] = recipesRaw.map((r) => ({
    ...r,
    unlocks: r.unlocks.map((u) => (u.kind === "shop" ? { ...u, placePt: u.placePage ? (pt.get(u.placePage) ?? null) : null } : u)),
  }));
  const villagers = applyOverrides(
    villagersRaw.map((v) => ({ ...v, namePt: pt.get(v.nameEn) ?? v.nameEn })),
    overrides.villagers,
    "villagers",
  );
  // lojas dos festivais e o que levar: só itens com ID (móveis e decorações ficam de fora)
  const known = (nameEn: string) => (lookupId(nameEn) ? itemId(nameEn, "festival") : null);
  const festivalExtras = new Map<string, Pick<Festival, "shop" | "bring" | "grange" | "giftMultiplier">>();
  for (const f of festivalsRaw) {
    const x = await buildFestivalExtras(f.nameEn);
    festivalExtras.set(f.id, {
      shop: x.shop.flatMap((s) => {
        const id = known(s.nameEn);
        return id ? [{ itemId: id, price: s.price, currency: s.currency, limit: s.limit }] : [];
      }),
      bring: x.bring.flatMap((b) => {
        const id = known(b.nameEn);
        return id ? [{ itemId: id, minQuality: b.minQuality }] : [];
      }),
      grange: x.grange,
      giftMultiplier: x.giftMultiplier,
    });
  }
  const festivals = applyOverrides(
    festivalsRaw.map((f) => ({
      ...f,
      ...festivalExtras.get(f.id)!,
      namePt: pt.get(f.nameEn) ?? null,
      locationPt: pt.get(f.location) ?? pt.get(`The ${f.location}`) ?? null,
    })),
    overrides.festivals,
    "festivals",
  );
  const bundles = {
    rooms: applyOverrides(bundlesRaw.rooms, overrides.rooms, "rooms"),
    bundles: applyOverrides(bundlesRaw.bundles, overrides.bundles, "bundles"),
  };
  const items = [...usedItems.entries()]
    .map(([id, nameEn]) => ({
      id,
      nameEn,
      namePt:
        overrides.itemNamesPt[id] ?? pt.get(nameEn) ?? pt.get(descriptionName.get(id) ?? "") ?? fishNamePt.get(id) ?? null,
      sources: [...(sourcesByName.get(nameEn.toLowerCase()) ?? [])].sort(),
      category: category.get(id) ?? ("other" as const),
      price: price.get(id) ?? null,
      image: null as string | null,
    }))
    .sort((a, b) => a.nameEn.localeCompare(b.nameEn));
  // itens registrados depois da busca de nomes (festivais, árvores...): busca o nome em português que faltou
  const latePt = await ptTitles(items.filter((i) => !i.namePt).map((i) => i.nameEn));
  for (const i of items) {
    const n = latePt.get(i.nameEn);
    if (!i.namePt && n) i.namePt = n;
  }

  // conferências
  for (const v of villagers) {
    const cal = birthdays.get(v.nameEn);
    if (!cal) warn(`${v.nameEn}: não aparece nos aniversários das páginas das estações`);
    else if (v.birthday && (cal.season !== v.birthday.season || cal.day !== v.birthday.day))
      warn(`${v.nameEn}: aniversário diferente entre a página (${v.birthday.season} ${v.birthday.day}) e a estação (${cal.season} ${cal.day})`);
    if (!v.gifts.love.items.length) warn(`${v.nameEn}: nenhum presente amado`);
  }
  for (const name of birthdays.keys())
    if (!villagers.some((v) => v.nameEn === name)) warn(`${name}: tem aniversário no calendário mas não está na lista de aldeões`);

  const meta = {
    gameVersion: GAME_VERSION,
    language: "pt-BR" as const,
    generatedAt: new Date().toISOString(),
    source: "Stardew Valley Wiki (stardewvalleywiki.com, pt.stardewvalleywiki.com)",
    license: "CC BY-NC-SA 3.0",
  };
  const itemPt = new Map(items.map((i) => [i.id, i.namePt]));
  const toEntries = (list: { nameEn: string; itemId: string | null }[]) =>
    list.map((e) => ({
      key: e.itemId ?? `name:${slug(e.nameEn)}`,
      itemId: e.itemId,
      nameEn: e.nameEn,
      namePt: (e.itemId ? itemPt.get(e.itemId) : null) ?? overrides.itemNamesPt[`name:${slug(e.nameEn)}`] ?? pt.get(e.nameEn) ?? null,
      image: null as string | null,
    }));
  const collections = {
    shipped: toEntries(collectionIds.shipped),
    fish: toEntries(collectionIds.fish),
    museum: { artifacts: toEntries(collectionIds.artifacts), minerals: toEntries(collectionIds.minerals) },
    cooking: toEntries(collectionIds.cooking),
    crafting: toEntries(collectionIds.crafting),
  };
  for (const [k, list] of Object.entries({ ...collections, ...collections.museum })) {
    if (!Array.isArray(list)) continue;
    const keys = list.map((e) => e.key);
    if (new Set(keys).size !== keys.length) warn(`Coleção ${k}: itens repetidos`);
    for (const e of list) if (!e.namePt) missingCollectionPt.add(`${k}: ${e.nameEn}`);
  }
  const perfection = rawCollections.perfection;

  // receitas de criação (ingredientes e como aprender), na ordem da coleção
  const craftingKey = new Map(collections.crafting.map((e) => [e.nameEn, e]));
  const craftingRecipes = [];
  for (const row of await craftingRows()) {
    const entry = craftingKey.get(row.nameEn);
    if (!entry) continue; // Anel de Casamento
    const ingredients = ingredientsOf(row.ingredients)
      .map((i) => ({
        itemId: i.category ? null : itemId(i.nameEn, `ingrediente de ${row.nameEn}`),
        labelEn: i.nameEn,
        labelPt: i.category ? (GENERIC_INGREDIENTS[i.nameEn] ?? null) : null,
        quantity: i.quantity,
      }))
      .filter((i) => i.itemId || i.labelPt);
    if (!ingredients.length) {
      warn(`Criação ${row.nameEn}: ingredientes não encontrados`);
      continue;
    }
    const unlocks: Recipe["unlocks"] = [];
    for (const u of unlocksOf(row.source)) {
      if (u.kind === "skill") unlocks.push({ kind: "skill", skill: u.skill as "farming", level: u.level });
      else if (u.kind === "mastery") unlocks.push({ kind: "mastery", skill: u.skill as "farming" });
      else if (u.kind === "shop") unlocks.push({ kind: "shop", placeEn: u.placeEn, placePt: u.placePage ? (pt.get(u.placePage) ?? null) : null, placePage: u.placePage, price: u.price });
      else if (u.kind === "mail" || u.kind === "event") unlocks.push({ kind: u.kind, villagerId: slug(u.villagerEn), hearts: u.hearts });
      else if (u.kind === "starter") unlocks.push(u);
      else if (u.kind === "other") unlocks.push(u);
    }
    craftingRecipes.push({ key: entry.key, itemId: entry.itemId, ingredients, unlocks });
  }
  // lojas citadas só nas receitas de criação: busca os nomes em português que faltam
  const shopPages = craftingRecipes.flatMap((r) => r.unlocks.flatMap((u) => (u.kind === "shop" && !u.placePt && u.placePage ? [u.placePage] : [])));
  const shopPt = await ptTitles(shopPages);
  for (const r of craftingRecipes)
    for (const u of r.unlocks) if (u.kind === "shop" && !u.placePt && u.placePage) u.placePt = shopPt.get(u.placePage) ?? null;

  // ---- imagens (arte do jogo, carregada pelo navegador direto da wiki)
  const fileOf = (name: string) => `${name.replace(/:/g, "")}.png`;
  const itemFiles = (i: { id: string; nameEn: string }) => [fileOf(i.nameEn), fileOf(descriptionName.get(i.id) ?? "")];
  const blockedImages: string[] = [];
  const urls = await imageUrls([
    ...items.flatMap(itemFiles),
    ...villagers.map((v) => `${v.nameEn} Icon.png`),
    ...bundleImageFile.values(),
    ...Object.values({ ...collections, ...collections.museum }).flatMap((l) => (Array.isArray(l) ? l.map((e) => fileOf(e.nameEn)) : [])),
    ...rawLayouts.scarecrows.map((s) => fileOf(s.nameEn)),
    ...rawTools.tools.flatMap((t) => t.levels.flatMap((l) => (l.file ? [l.file] : []))),
    ...rawLuck.levels.flatMap((l) => l.files),
    ...(rawLayouts.greenhouse.trees.referenceFile ? [rawLayouts.greenhouse.trees.referenceFile] : []),
    ...rawAreas.weapons.flatMap((w) => (w.file ? [w.file] : [])),
    ...rawAreas.minesRewards.map((r) => r.file),
  ], blockedImages);
  if (blockedImages.length) warn(`Imagens que a wiki recusou consultar (filtro do Cloudflare): ${blockedImages.join(", ")}`);
  const firstUrl = (files: string[]) => files.map((f) => urls.get(f)).find(Boolean) ?? null;
  for (const i of items) i.image = firstUrl(itemFiles(i));
  const imageById = new Map(items.map((i) => [i.id, i.image]));
  for (const v of villagers) v.image = urls.get(`${v.nameEn} Icon.png`) ?? null;
  for (const b of bundles.bundles) b.image = urls.get(bundleImageFile.get(b.id) ?? "") ?? null;
  for (const list of [collections.shipped, collections.fish, collections.cooking, collections.crafting, collections.museum.artifacts, collections.museum.minerals])
    for (const e of list) e.image = (e.itemId ? imageById.get(e.itemId) : null) ?? urls.get(fileOf(e.nameEn)) ?? null;
  const withoutImage = items.filter((i) => !i.image).map((i) => `${i.id} ${i.nameEn}`);
  if (withoutImage.length) warn(`${withoutImage.length} itens sem imagem na wiki: ${withoutImage.slice(0, 15).join(", ")}${withoutImage.length > 15 ? "…" : ""}`);
  for (const v of villagers) if (!v.image) warn(`${v.nameEn}: sem ícone na wiki`);

  const itemById = new Map(items.map((i) => [i.id, i]));
  const layouts = {
    sprinklers: layoutIds.sprinklers.map((s) => {
      const it = s.itemId ? itemById.get(s.itemId) : undefined;
      return {
        id: SPRINKLER_ID[s.nameEn],
        itemId: s.itemId,
        nameEn: s.nameEn,
        namePt: it?.namePt ?? null,
        image: it?.image ?? null,
        shape: s.shape,
        nozzleShape: s.nozzleShape,
        farmingLevel: s.farmingLevel,
        ingredients: s.ingredients.filter((i): i is { itemId: string; quantity: number } => !!i.itemId),
      };
    }),
    nozzle: {
      itemId: layoutIds.nozzleItemId,
      namePt: layoutIds.nozzleItemId ? (itemById.get(layoutIds.nozzleItemId)?.namePt ?? null) : null,
      image: layoutIds.nozzleItemId ? (itemById.get(layoutIds.nozzleItemId)?.image ?? null) : null,
    },
    greenhouse: {
      width: rawLayouts.greenhouse.width,
      height: rawLayouts.greenhouse.height,
      reference: rawLayouts.greenhouse.reference
        .filter((r) => SPRINKLER_ID[r.sprinklerEn])
        .map((r) => ({ sprinklerId: SPRINKLER_ID[r.sprinklerEn], nozzle: r.nozzle, sprinklers: r.sprinklers, plants: r.plants })),
      trees: (({ referenceFile, ...t }) => ({ ...t, referenceImage: referenceFile ? (urls.get(referenceFile) ?? null) : null }))(rawLayouts.greenhouse.trees),
    },
    scarecrows: layoutIds.scarecrows.map((s) => ({
      id: slug(s.nameEn),
      itemId: s.itemId,
      nameEn: s.nameEn,
      namePt: (s.itemId ? itemById.get(s.itemId)?.namePt : null) ?? pt.get(s.nameEn) ?? null,
      image: (s.itemId ? itemById.get(s.itemId)?.image : null) ?? urls.get(fileOf(s.nameEn)) ?? null,
      radius: s.radius,
    })),
  };

  const tools = {
    upgradeDays: rawTools.upgradeDays,
    tools: rawTools.tools.map((t) => ({
      id: t.id,
      levels: t.levels.map((l) => ({
        nameEn: l.nameEn,
        namePt: l.namePt,
        image: l.file ? (urls.get(l.file) ?? null) : null,
        upgrade: l.upgrade && { barItemId: toolBars.get(l.upgrade.barEn) ?? null, bars: l.upgrade.bars, price: l.upgrade.price },
      })),
    })),
  };

  const luck = {
    levels: rawLuck.levels.map((l) => ({
      id: l.id,
      messagePt: l.messagePt,
      messageEn: l.messageEn,
      images: l.files.map((f) => urls.get(f)).filter((u): u is string => !!u),
    })),
    effectsPt: rawLuck.effectsPt,
    foods: luckFoods,
  };
  for (const l of luck.levels) if (!l.messagePt) warn(`Sorte ${l.id}: sem mensagem em português`);

  const areas = {
    areas: rawAreas.areas.map((a) => ({ id: a.id, area: a.area, page: a.page, namePt: a.titlePt, introPt: a.introPt, introEn: a.introEn })),
    oasis: oasisShop,
    guildNamePt: weaponPt.get("Adventurer's Guild") ?? null,
    elevatorStep: rawAreas.elevatorStep,
    minesRewards: rawAreas.minesRewards.map((r) => ({
      floor: r.floor,
      nameEn: r.nameEn,
      namePt: weaponPt.get(r.nameEn) ?? null,
      image: urls.get(r.file) ?? null,
    })),
    weapons: rawAreas.weapons.map(({ file, nameEn, ...w }) => ({
      id: slug(nameEn),
      nameEn,
      namePt: weaponPt.get(nameEn) ?? null,
      image: file ? (urls.get(file) ?? null) : null,
      ...w,
    })),
    // Energia e vida como no jogo: energia = teto(edibility × 2,5); vida = energia × 0,45 (para baixo)
    foods: rawFoods.flatMap((f) => {
      const id = dishIds.get(f.dishEn) ?? lookupId(f.dishEn);
      if (!id) return [];
      const energy = Math.ceil(f.edibility * 2.5);
      return [{ itemId: id, energy, health: Math.floor(energy * 0.45), buffs: f.buffs, duration: f.duration }];
    }),
  };
  for (const a of areas.areas) if (!a.namePt || !a.introPt) warn(`Área ${a.id}: sem nome ou texto em português`);
  for (const w of areas.weapons) if (!w.namePt) warn(`Arma ${w.nameEn}: sem nome em português`);

  const files = { items, villagers, universalGifts, festivals, bundles, crops, fertilizers, fish, recipes, craftingRecipes, pageNames, collections, perfection, layouts, tools, luck, areas, artisan, fruitTrees, meta };

  // validação: nada é gravado se algo não bater com o schema
  const errors: string[] = [];
  for (const [key, schema] of Object.entries(GameData)) {
    const r = (schema as z.ZodType).safeParse(files[key as keyof typeof files]);
    if (!r.success)
      for (const issue of r.error.issues.slice(0, 30)) {
        const path = issue.path.join(".");
        const where = describePath(files[key as keyof typeof files], issue.path);
        errors.push(`${key}.${path}${where ? ` (${where})` : ""}: ${issue.message}`);
      }
  }

  const missingPt = [
    ...[...missingCollectionPt].map((x) => `coleção ${x}`),
    ...items.filter((i) => !i.namePt).map((i) => `item ${i.id} ${i.nameEn}`),
    ...festivals.filter((f) => !f.namePt).map((f) => `festival ${f.id} ${f.nameEn}`),
    ...bundles.bundles.filter((b) => !b.namePt).map((b) => `pacote ${b.id} ${b.nameEn}`),
    ...bundles.rooms.filter((r) => !r.namePt).map((r) => `sala ${r.id} ${r.nameEn}`),
  ];
  const byPt = new Map<string, string[]>();
  for (const i of items) if (i.namePt) byPt.set(i.namePt, [...(byPt.get(i.namePt) ?? []), `${i.id} ${i.nameEn}`]);
  const duplicatePt = [...byPt].filter(([, xs]) => xs.length > 1).map(([n, xs]) => `${n}: ${xs.join(", ")}`);
  await writeReport({ items, villagers, festivals, bundles, crops, fish, recipes, errors, missingPt, duplicatePt });

  if (errors.length) {
    console.error(`\n✗ ${errors.length} erro(s) de validação; nada foi gravado em src/data/${GAME_VERSION}/:\n`);
    for (const e of errors) console.error("  - " + e);
    console.error(`\nVeja scripts/report.md e corrija em scripts/overrides.json.`);
    process.exit(1);
  }

  await mkdir(OUT_DIR, { recursive: true });
  const names: Record<keyof typeof files, string> = {
    items: "items.json",
    villagers: "villagers.json",
    universalGifts: "universal-gifts.json",
    festivals: "festivals.json",
    bundles: "bundles.json",
    crops: "crops.json",
    fertilizers: "fertilizers.json",
    fish: "fish.json",
    recipes: "recipes.json",
    craftingRecipes: "crafting-recipes.json",
    layouts: "layouts.json",
    tools: "tools.json",
    luck: "luck.json",
    areas: "areas.json",
    artisan: "artisan.json",
    fruitTrees: "fruit-trees.json",
    pageNames: "page-names.json",
    collections: "collections.json",
    perfection: "perfection.json",
    meta: "meta.json",
  };
  for (const [key, file] of Object.entries(names))
    await writeFile(join(OUT_DIR, file), JSON.stringify(files[key as keyof typeof files], null, 2) + "\n");

  console.log(
    `✓ src/data/${GAME_VERSION}/: ${villagers.length} aldeões, ${festivals.length} festivais, ` +
      `${bundles.bundles.length} pacotes em ${bundles.rooms.length} salas, ${items.length} itens. ` +
      `${report.warnings.length} aviso(s), ${missingPt.length} nome(s) sem tradução — veja scripts/report.md`,
  );
}

function describePath(data: unknown, path: PropertyKey[]): string {
  let cur: any = data;
  let label = "";
  for (const p of path) {
    cur = cur?.[p as any];
    if (cur && typeof cur === "object" && "nameEn" in cur) label = cur.nameEn;
  }
  return label;
}

async function writeReport(d: {
  items: { id: string; nameEn: string; namePt: string | null }[];
  villagers: Villager[];
  festivals: Festival[];
  bundles: { rooms: Room[]; bundles: Bundle[] };
  crops: Crop[];
  fish: Fish[];
  recipes: Recipe[];
  errors: string[];
  missingPt: string[];
  duplicatePt: string[];
}) {
  const list = (xs: string[]) => (xs.length ? xs.map((x) => `- ${x}`).join("\n") : "_nenhum_");
  const md = `# Relatório dos dados do jogo (${GAME_VERSION})

Gerado por \`npm run data\` em ${new Date().toISOString()}.

## Contagens

| Dado | Quantidade |
| --- | --- |
| Aldeões | ${d.villagers.length} |
| Aldeões com aniversário | ${d.villagers.filter((v) => v.birthday).length} |
| Aldeões casáveis | ${d.villagers.filter((v) => v.marriageable).length} |
| Festivais | ${d.festivals.length} |
| Salas do Centro Comunitário | ${d.bundles.rooms.length} |
| Pacotes | ${d.bundles.bundles.length} |
| Itens referenciados | ${d.items.length} |
| Itens com nome em português | ${d.items.filter((i) => i.namePt).length} |
| Cultivos | ${d.crops.length} |
| Peixes | ${d.fish.length} |
| Receitas de cozinha | ${d.recipes.length} |

## Erros de validação (zod)

${list(d.errors)}

## Itens sem ID

Adicione em \`overrides.json\` → \`itemIds\` (nome em inglês → ID qualificado).

${list([...report.itemsWithoutId].map(([n, where]) => `${n} — usado em: ${[...where].join(", ")}`))}

## Nomes sem tradução

Complete com o nome que aparece no seu Switch: itens em \`itemNamesPt\` (por ID), festivais, pacotes e salas pelo campo \`namePt\` em \`festivals\`, \`bundles\` e \`rooms\`.

${list(d.missingPt)}

## Mesmo nome em português para itens diferentes

Geralmente a página em inglês redireciona para outro item. Corrija em \`itemNamesPt\`.

${list(d.duplicatePt)}

## Avisos

${list(report.warnings)}

## Presentes completados com os dados do jogo

Estavam em Modding:Gift_taste_data mas não na página do aldeão.

${list(report.giftsAddedFromGameData)}

## IDs aprendidos dos dados do jogo

${list(report.idsLearnedFromGameData)}
`;
  await writeFile(REPORT_FILE, md);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
