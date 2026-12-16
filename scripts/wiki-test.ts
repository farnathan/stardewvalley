/**
 * Fase 0 — teste mínimo de coleta da Stardew Valley Wiki.
 *
 * Extrai 1 aldeão (Abigail), 1 pacote (Pacote de Coleta da Primavera)
 * e 1 peixe (Sardinha) pela API do MediaWiki e imprime o JSON.
 *
 * Fontes na wiki:
 *  - páginas em inglês (infobox e tabelas) para os dados;
 *  - Template:Description para mapear nome em inglês -> ID do objeto, (O)<n>;
 *  - Modding:Gift_taste_data (dados brutos do jogo) para conferir os presentes;
 *  - langlinks (pt) para os nomes em português.
 *
 * Uso: node scripts/wiki-test.ts   (Node >= 22.18, sem dependências)
 * Respostas ficam em scripts/cache/ para não bater na wiki de novo.
 */
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { execFile } from "node:child_process";
import { promisify } from "node:util";

const API = "https://stardewvalleywiki.com/mediawiki/api.php";
const CACHE_DIR = join(import.meta.dirname, "cache");
const OUT_FILE = join(import.meta.dirname, "out", "phase0-sample.json");

// ---------------------------------------------------------------- wiki + cache

async function api(params: Record<string, string>): Promise<any> {
  const query = new URLSearchParams({ format: "json", formatversion: "2", ...params });
  const key = query.toString().replace(/[^a-zA-Z0-9]+/g, "_").slice(0, 180);
  const file = join(CACHE_DIR, `${key}.json`);
  try {
    return JSON.parse(await readFile(file, "utf8"));
  } catch {
    /* cache miss */
  }
  // curl em vez de fetch: o Cloudflare da wiki bloqueia o fetch do Node.
  const { stdout } = await promisify(execFile)(
    "curl",
    ["-sS", "--fail", "-A", "stardew-companion-data-script/0.1 (personal, non-commercial)", `${API}?${query}`],
    { maxBuffer: 64 * 1024 * 1024 },
  );
  const json = JSON.parse(stdout);
  if (json.error) throw new Error(`Wiki: ${json.error.info}`);
  await mkdir(CACHE_DIR, { recursive: true });
  await writeFile(file, JSON.stringify(json));
  return json;
}

async function wikitext(page: string): Promise<string> {
  const json = await api({ action: "parse", prop: "wikitext", page, redirects: "1" });
  return json.parse.wikitext as string;
}

/** Nomes em português pelos langlinks (até 50 títulos por chamada). */
async function ptNames(titles: string[]): Promise<Map<string, string>> {
  const result = new Map<string, string>();
  const unique = [...new Set(titles)];
  for (let i = 0; i < unique.length; i += 50) {
    const batch = unique.slice(i, i + 50);
    const json = await api({
      action: "query",
      prop: "langlinks",
      lllang: "pt",
      lllimit: "max",
      redirects: "1",
      titles: batch.join("|"),
    });
    // título pedido -> título final (normalizações e redirecionamentos)
    const alias = new Map<string, string>();
    const toSection = new Set<string>(); // redirecionou para uma seção de outra página: o langlink não é do item
    for (const r of [...(json.query.normalized ?? []), ...(json.query.redirects ?? [])]) {
      alias.set(r.from, r.to);
      if (r.tofragment) toSection.add(r.from);
    }
    const byTitle = new Map<string, string>();
    for (const p of json.query.pages) if (p.langlinks?.[0]) byTitle.set(p.title, p.langlinks[0].title);
    for (const t of batch) {
      let final = t;
      let skip = false;
      while (alias.has(final)) {
        if (toSection.has(final)) skip = true;
        final = alias.get(final)!;
      }
      if (skip) continue;
      const pt = byTitle.get(final);
      if (pt) result.set(t, pt);
    }
  }
  return result;
}

// ---------------------------------------------------------------- helpers de wikitext

const SEASONS: Record<string, string> = { spring: "spring", summer: "summer", fall: "fall", winter: "winter" };

/** Campos de um {{Infobox ...}} no topo da página. */
function infobox(text: string): Record<string, string> {
  const start = text.indexOf("{{Infobox");
  const end = text.indexOf("\n}}", start);
  const fields: Record<string, string> = {};
  for (const line of text.slice(start, end).split("\n")) {
    const m = line.match(/^\|\s*([\w ]+?)\s*=\s*(.*)$/);
    if (m) fields[m[1]] = m[2].trim();
  }
  return fields;
}

/** "[[The Beach|Ocean]]" -> "Ocean"; remove marcação simples. */
function plain(s: string): string {
  return s
    .replace(/\[\[(?:[^\]|]*\|)?([^\]]*)\]\]/g, "$1")
    .replace(/<[^>]+>/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

function section(text: string, heading: RegExp): string {
  const m = heading.exec(text);
  if (!m) return "";
  const level = m[0].match(/^=+/)![0].length;
  const rest = text.slice(m.index + m[0].length);
  const next = rest.search(new RegExp(`\\n={1,${level}}[^=]`));
  return next === -1 ? rest : rest.slice(0, next);
}

// ---------------------------------------------------------------- IDs dos itens

/**
 * Template:Description é um #switch com linhas "|131|sardine=A common ocean fish."
 * Quando a primeira alternativa é numérica, ela é o ID do objeto: (O)131.
 */
async function itemIdIndex(): Promise<Map<string, string>> {
  const text = await wikitext("Template:Description");
  const index = new Map<string, string>();
  for (const line of text.split("\n")) {
    const m = line.match(/^\|([^=]+)=/);
    if (!m) continue;
    const alts = m[1].split("|").map((a) => a.trim());
    if (alts.length < 2 || !/^\d+$/.test(alts[0])) continue;
    for (const name of alts.slice(1)) if (!index.has(name)) index.set(name, `(O)${alts[0]}`);
  }
  return index;
}

// ---------------------------------------------------------------- aldeão

type Taste = "love" | "like" | "neutral" | "dislike" | "hate";
const TASTES: Taste[] = ["love", "like", "neutral", "dislike", "hate"];

async function villager(name: string) {
  const text = await wikitext(name);
  const box = infobox(text);
  const bday = box.birthday.match(/\{\{Season\|(\w+)\|(\d+)\}\}/i)!;

  const gifts = {} as Record<Taste, { names: string[]; includesUniversal: boolean }>;
  const gifSection = section(text, /^==Gifts==$/m);
  for (const taste of TASTES) {
    const body = section(gifSection, new RegExp(`^===${taste}===$`, "mi"));
    const names: string[] = [];
    // linha de item da tabela: "|[[File:X.png|center]]" seguida de "|[[X]]"
    const rows = body.matchAll(/^\|\s*\[\[File:[^\]]+\]\]\s*\n\|\s*\[\[([^\]|]+)(?:\|[^\]]*)?\]\]/gm);
    for (const r of rows) names.push(r[1].trim());
    gifts[taste] = { names, includesUniversal: /Universal (Loves|Likes|Neutrals|Dislikes|Hates)/i.test(body) };
  }

  return {
    id: name,
    birthday: { season: SEASONS[bday[1].toLowerCase()], day: Number(bday[2]) },
    marriageable: /^yes/i.test(box.marriage ?? ""),
    gifts,
  };
}

/** Presentes do jogo (Data/NPCGiftTastes) publicados em Modding:Gift_taste_data. */
async function rawGiftTastes(name: string): Promise<Record<Taste, string[]>> {
  const text = await wikitext("Modding:Gift_taste_data");
  const line = text.match(new RegExp(`"${name}":\\s*"([^"]*)"`))![1];
  const parts = line.split("/");
  // formato: fala/IDs/fala/IDs/... na ordem amado, apreciado, desgostado, odiado, neutro
  const order: Taste[] = ["love", "like", "dislike", "hate", "neutral"];
  const out = {} as Record<Taste, string[]>;
  order.forEach((t, i) => (out[t] = (parts[i * 2 + 1] ?? "").split(" ").filter(Boolean)));
  return out;
}

// ---------------------------------------------------------------- pacote

const QUALITY: Record<string, number> = { silver: 1, gold: 2, iridium: 4 };

async function bundle(bundleName: string) {
  const text = await wikitext("Bundles");
  const standard = section(text, /^==Standard Bundles==$/m);
  const anchor = standard.indexOf(`id="${bundleName}"`);
  const room = [...standard.slice(0, anchor).matchAll(/^===([^=]+)===$/gm)].pop()![1];
  const table = standard.slice(anchor, standard.indexOf("\n|}", anchor));
  const [itemsPart, rewardPart] = table.split(/Reward:/);

  const items = [];
  for (const row of itemsPart.split("\n|-")) {
    const name = row.match(/\{\{Name\|([^|}]+)(?:\|(\d+))?[^}]*\}\}/);
    const quality = row.match(/\{\{Quality\|([^|}]+)\|(\w+)[^}]*\}\}.*?\((\d+)\)/);
    if (quality) items.push({ name: quality[1], quantity: Number(quality[3]), minQuality: QUALITY[quality[2]] ?? 0 });
    else if (name) items.push({ name: name[1], quantity: Number(name[2] ?? 1), minQuality: 0 });
  }
  const sourceLines = itemsPart.split("\n|-").map((r) => r.trim().split("\n").pop()!);
  items.forEach((it, i) => Object.assign(it, { source: plain(sourceLines[i + 1]?.replace(/^\|\s*/, "") ?? "") }));

  const reward = rewardPart.match(/\{\{Name\|([^|}]+)(?:\|(\d+))?/)!;
  return {
    id: bundleName,
    room: room.trim(),
    items,
    slots: (table.match(/Bundle Slot\.png/g) ?? []).length,
    reward: { name: reward[1], quantity: Number(reward[2] ?? 1) },
  };
}

// ---------------------------------------------------------------- peixe

async function fish(name: string) {
  const box = infobox(await wikitext(name));
  const [start, end] = box.time.split(/\s*[–-]\s*/);
  return {
    name,
    locations: plain(box.location).split(/\s*,\s*/),
    seasons: [...box.season.matchAll(/\{\{Season\|(\w+)\}\}/gi)].map((m) => SEASONS[m[1].toLowerCase()]),
    weather: plain(box.weather).toLowerCase(),
    time: { start: to24h(start), end: to24h(end) },
    difficulty: Number(box.difficulty),
    behavior: box.behavior,
    price: Number(box.price),
  };
}

function to24h(t: string): number {
  const m = t.trim().match(/^(\d+)(?::(\d+))?\s*(am|pm)$/i);
  if (!m) return NaN;
  let h = Number(m[1]) % 12;
  if (m[3].toLowerCase() === "pm") h += 12;
  return h * 100 + Number(m[2] ?? 0);
}

// ---------------------------------------------------------------- main

async function main() {
  const ids = await itemIdIndex();
  const v = await villager("Abigail");
  const raw = await rawGiftTastes("Abigail");
  const b = await bundle("Spring Foraging Bundle");
  const f = await fish("Sardine");

  const allNames = [
    "Abigail",
    "Sardine",
    "Spring Foraging Bundle",
    f.name,
    ...TASTES.flatMap((t) => v.gifts[t].names),
    ...b.items.map((i) => i.name),
    b.reward.name,
  ];
  const pt = await ptNames(allNames);
  const missingId = new Set<string>();
  const missingPt = new Set<string>();
  const item = (en: string) => {
    const id = ids.get(en.toLowerCase()) ?? null;
    if (!id) missingId.add(en);
    if (!pt.has(en)) missingPt.add(en);
    return { id, nameEn: en, namePt: pt.get(en) ?? null };
  };

  const gifts = Object.fromEntries(
    TASTES.map((t) => [t, { includesUniversal: v.gifts[t].includesUniversal, items: v.gifts[t].names.map(item) }]),
  );

  // conferência: IDs da página do aldeão x dados brutos do jogo
  const check = Object.fromEntries(
    TASTES.map((t) => {
      const pageIds = new Set(v.gifts[t].names.map((n) => ids.get(n.toLowerCase())?.slice(3)).filter(Boolean));
      const rawIds = raw[t].filter((x) => !x.startsWith("-")); // negativos = categorias
      return [
        t,
        {
          onlyInGameData: rawIds.filter((x) => !pageIds.has(x)),
          onlyOnWikiPage: [...pageIds].filter((x) => !raw[t].includes(x!)),
          categories: raw[t].filter((x) => x.startsWith("-")),
        },
      ];
    }),
  );

  const out = {
    meta: { gameVersion: "1.6", source: "stardewvalleywiki.com (CC BY-NC-SA 3.0)", generatedAt: new Date().toISOString() },
    villager: { id: v.id, namePt: pt.get("Abigail") ?? v.id, birthday: v.birthday, marriageable: v.marriageable, gifts },
    bundle: {
      id: b.id,
      namePt: pt.get(b.id) ?? null,
      room: b.room,
      slots: b.slots,
      items: b.items.map((i) => ({ ...item(i.name), quantity: i.quantity, minQuality: i.minQuality, source: (i as any).source })),
      reward: { ...item(b.reward.name), quantity: b.reward.quantity },
    },
    fish: { ...item(f.name), ...f, name: undefined },
    report: {
      giftCheckAgainstGameData: check,
      itemsWithoutId: [...missingId],
      itemsWithoutPtName: [...missingPt],
    },
  };

  if (!out.bundle.namePt) out.report.itemsWithoutPtName.push(b.id);
  const json = JSON.stringify(out, null, 2);
  await mkdir(join(import.meta.dirname, "out"), { recursive: true });
  await writeFile(OUT_FILE, json + "\n");
  console.log(json);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
