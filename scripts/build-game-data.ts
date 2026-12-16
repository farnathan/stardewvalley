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
  type Festival,
  type Room,
  type Taste,
  type UniversalGifts,
  type Villager,
} from "../src/data/schema.ts";
import { ptTitles, wikitext } from "./lib/wiki.ts";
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

async function buildFestivals(): Promise<{ festivals: Festival[]; birthdays: Map<string, { season: Season; day: number }> }> {
  const page = await wikitext("Festivals");
  const bodies = new Map(sections(page, 3).map((s) => [s.title, s.body]));
  const festivals: Festival[] = [];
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
      });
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

// ---------------------------------------------------------------- main

async function main() {
  await loadItemIds();
  const villagersRaw = await buildVillagers();
  const universalGifts = await buildUniversalGifts();
  const { festivals: festivalsRaw, birthdays } = await buildFestivals();
  const bundlesRaw = await buildBundles();

  // nomes em português
  const pt = await ptTitles([
    ...villagersRaw.map((v) => v.nameEn),
    ...festivalsRaw.map((f) => f.nameEn),
    ...festivalsRaw.flatMap((f) => [f.location, `The ${f.location}`]),
    ...usedItems.values(),
    // título da página pode ser o do Template:Description ("Warp Totem: Desert")
    ...[...usedItems.keys()].map((id) => descriptionName.get(id) ?? ""),
  ]);
  const villagers = applyOverrides(
    villagersRaw.map((v) => ({ ...v, namePt: pt.get(v.nameEn) ?? v.nameEn })),
    overrides.villagers,
    "villagers",
  );
  const festivals = applyOverrides(
    festivalsRaw.map((f) => ({
      ...f,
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
      namePt: overrides.itemNamesPt[id] ?? pt.get(nameEn) ?? pt.get(descriptionName.get(id) ?? "") ?? null,
      sources: [...(sourcesByName.get(nameEn.toLowerCase()) ?? [])].sort(),
    }))
    .sort((a, b) => a.nameEn.localeCompare(b.nameEn));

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
  const files = { items, villagers, universalGifts, festivals, bundles, meta };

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
    ...items.filter((i) => !i.namePt).map((i) => `item ${i.id} ${i.nameEn}`),
    ...festivals.filter((f) => !f.namePt).map((f) => `festival ${f.id} ${f.nameEn}`),
    ...bundles.bundles.filter((b) => !b.namePt).map((b) => `pacote ${b.id} ${b.nameEn}`),
    ...bundles.rooms.filter((r) => !r.namePt).map((r) => `sala ${r.id} ${r.nameEn}`),
  ];
  const byPt = new Map<string, string[]>();
  for (const i of items) if (i.namePt) byPt.set(i.namePt, [...(byPt.get(i.namePt) ?? []), `${i.id} ${i.nameEn}`]);
  const duplicatePt = [...byPt].filter(([, xs]) => xs.length > 1).map(([n, xs]) => `${n}: ${xs.join(", ")}`);
  await writeReport({ items, villagers, festivals, bundles, errors, missingPt, duplicatePt });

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
