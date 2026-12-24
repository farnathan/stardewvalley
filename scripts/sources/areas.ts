/**
 * Guia das áreas: o que é cada lugar (primeiro parágrafo da wiki em português), a loja do
 * Oásis, armas (página Weapons) e comidas para levar (infobox dos pratos: edibility e buffs).
 */
import { ptTitles, wikitext } from "../lib/wiki.ts";
import { infobox, plain, tables } from "../lib/wikitext.ts";

export type AreaId = "mines" | "skullCavern" | "desert" | "oasis" | "sewers" | "island" | "volcano";

/** Página da wiki de cada área; `area` é a área do modo sem spoilers (spoilers.ts). */
export const AREA_PAGES: { id: AreaId; page: string; area: "mines" | "skullCavern" | "desert" | "sewers" | "island" }[] = [
  { id: "mines", page: "The Mines", area: "mines" },
  { id: "desert", page: "Calico Desert", area: "desert" },
  { id: "oasis", page: "Oasis", area: "desert" },
  { id: "skullCavern", page: "Skull Cavern", area: "skullCavern" },
  { id: "sewers", page: "The Sewers", area: "sewers" },
  { id: "island", page: "Ginger Island", area: "island" },
  { id: "volcano", page: "Volcano Dungeon", area: "island" },
];

export interface RawWeapon {
  nameEn: string;
  file: string | null;
  type: "sword" | "dagger" | "club";
  level: number;
  damage: [number, number];
  /** Guilda dos Aventureiros: preço e andar das Minas que libera a venda. */
  guild: { price: number; afterFloor: number | null } | null;
  /** Baú de recompensa do andar (sem os "remixed mine rewards"). */
  minesChest: number | null;
  /** Andares das Minas onde aparece (de monstros e caixas). */
  minesFloors: [number, number | null] | null;
  skullCavern: boolean;
  volcano: boolean;
  /** No deserto (Galaxy Sword, nos Três Pilares). */
  desert: boolean;
  /** Só depois de conseguir a Galaxy Sword (Guilda). */
  afterGalaxy: boolean;
}

export interface RawFood {
  dishEn: string;
  edibility: number;
  buffs: { stat: string; value: number }[];
  /** Duração dos buffs em segundos do jogo (ex.: "7m" = 420). */
  duration: number | null;
}

export interface RawAreas {
  /** Baús de recompensa das Minas (tabela "Reward Floors", sem os "remixed"). */
  minesRewards: { floor: number; nameEn: string; file: string }[];
  /** O elevador para nos andares múltiplos de N. */
  elevatorStep: number;
  areas: { id: AreaId; area: string; page: string; titlePt: string | null; introPt: string | null; introEn: string }[];
  weapons: RawWeapon[];
  oasis: { nameEn: string; price: number }[];
}

/** Primeiro parágrafo de texto da página (sem infobox, imagens e avisos), até ~420 caracteres. */
export function firstParagraph(text: string, title = ""): string {
  const body = text
    .replace(/\{\{Infobox[\s\S]*?\n\}\}/, "")
    .replace(/^\[\[File:[^\n]*\]\]\s*$/gm, "")
    .replace(/^:[^\n]*$/gm, "")
    .replace(/\{\{PAGENAME\}\}/g, title)
    .replace(/^==[^\n]*==\s*$/gm, "");
  const paras = body
    .split(/\n\s*\n/)
    .map((p) => p.trim())
    .filter((p) => /^'''|^[A-ZÀ-Ú]/.test(p) && !p.startsWith("{{") && !p.startsWith("[[File") && !p.startsWith(":"))
    .map((p) => plain(p).replace(/\s+/g, " ").trim());
  // parágrafo curto (só "fica em tal lugar"): junta o seguinte
  const first = paras[0] ?? "";
  const txt = first.length < 200 && paras[1] ? `${first} ${paras[1]}` : first;
  if (txt.length <= 420) return txt;
  const cut = txt.slice(0, 420);
  const end = Math.max(cut.lastIndexOf(". "), cut.lastIndexOf(".\u00a0"));
  return end > 120 ? cut.slice(0, end + 1) : cut;
}

function weaponSources(loc: string): Omit<RawWeapon, "nameEn" | "file" | "type" | "level" | "damage"> {
  const parts = loc.split(/<br\s*\/?>/i);
  let guild: RawWeapon["guild"] = null;
  let minesChest: number | null = null;
  let minesFloors: RawWeapon["minesFloors"] = null;
  for (const p of parts) {
    if (/remixed/i.test(p)) continue;
    const chest = p.match(/floor (\d+) chest reward/i);
    if (chest) minesChest = Number(chest[1]);
    const floors = p.match(/\(Floors (\d+)(?:-(\d+)|\+)/i) ?? p.match(/after level (\d+)/i);
    if (floors && /The Mines/.test(p) && !minesFloors) minesFloors = [Number(floors[1]), floors[2] ? Number(floors[2]) : null];
    if (/\[\[Adventurer's Guild\]\]/.test(p) && !/reward for/i.test(p)) {
      const after = p.match(/after unlocking \[\[the Mines\]\] floor (\d+)/i);
      guild = { price: 0, afterFloor: after ? Number(after[1]) : null };
    }
  }
  return {
    guild,
    minesChest,
    minesFloors,
    skullCavern: /\[\[Skull Cavern\]\]/.test(loc),
    volcano: /\[\[Volcano Dungeon\]\]/.test(loc),
    desert: /\[\[The Desert\]\]/.test(loc),
    afterGalaxy: /after obtaining the \[\[Galaxy Sword\]\]/i.test(loc),
  };
}

export async function buildWeapons(): Promise<RawWeapon[]> {
  const w = await wikitext("Weapons");
  const sections: [RawWeapon["type"], string][] = [
    ["sword", "==Sword=="],
    ["dagger", "==Dagger=="],
    ["club", "==Club=="],
  ];
  const out: RawWeapon[] = [];
  for (const [type, head] of sections) {
    const start = w.indexOf(head);
    const t = tables(w.slice(start))[0];
    if (start < 0 || !t) throw new Error(`Armas: tabela ${head} não encontrada`);
    for (const r of t.rows) {
      if (r.length < 9 || !/^\d+$/.test(r[2]?.trim() ?? "")) continue;
      const dmg = r[4].match(/(\d+)-(\d+)/);
      if (!dmg) continue;
      const src = weaponSources(r[7]);
      const price = Number(plain(r[8]).replace(/\D/g, "")) || 0;
      if (src.guild) src.guild.price = price;
      if (src.guild && !price) src.guild = null;
      // só armas que dá para conseguir nas áreas do guia (sem forja, festival, pesca...)
      if (!src.guild && !src.minesChest && !src.minesFloors && !src.skullCavern && !src.volcano && !src.desert) continue;
      out.push({
        nameEn: plain(r[1]).trim(),
        file: r[0].match(/\[\[File:([^|\]]+)/)?.[1].trim() ?? null,
        type,
        level: Number(r[2]),
        damage: [Number(dmg[1]), Number(dmg[2])],
        ...src,
      });
    }
  }
  if (out.length < 20) throw new Error(`Armas: esperava 20 ou mais, achei ${out.length}`);
  return out;
}

const DURATION = /(?:(\d+)m)?\s*(?:(\d+)s)?/;

/** Edibility, buffs e duração dos pratos (infobox), para "comidas para levar". */
export async function buildFoods(dishes: string[]): Promise<RawFood[]> {
  const out: RawFood[] = [];
  for (const dish of dishes) {
    const box = infobox(await wikitext(dish));
    const edibility = Number(box.edibility);
    // edibility 0 ou menos: não cura (ou é especial, como o Elixir da Vida)
    if (!Number.isFinite(edibility) || edibility <= 0) continue;
    const buffs = [...(box.buff ?? "").matchAll(/\{\{Name\|([^|}]+)\|([+-]?\d+)/g)].map((m) => ({ stat: m[1].trim(), value: Number(m[2]) }));
    const d = (box.duration ?? "").match(DURATION);
    const duration = d && (d[1] || d[2]) ? Number(d[1] ?? 0) * 60 + Number(d[2] ?? 0) : null;
    out.push({ dishEn: dish, edibility, buffs, duration });
  }
  return out;
}

export async function buildAreas(): Promise<RawAreas> {
  const pt = await ptTitles(AREA_PAGES.map((a) => a.page));
  const areas: RawAreas["areas"] = [];
  for (const a of AREA_PAGES) {
    const en = await wikitext(a.page);
    const titlePt = pt.get(a.page) ?? null;
    const introPt = titlePt ? firstParagraph(await wikitext(titlePt, "pt"), titlePt) || null : null;
    areas.push({ id: a.id, area: a.area, page: a.page, titlePt, introPt, introEn: firstParagraph(en, a.page) });
  }

  const oasisPage = await wikitext("Oasis");
  const shop = tables(oasisPage).find((t) => /!Price/.test(t.raw));
  if (!shop) throw new Error("Oásis: tabela da loja não encontrada");
  const oasis = shop.rows
    .map((r) => ({ nameEn: plain(r[1] ?? "").trim(), price: Number(plain(r[3] ?? "").replace(/\D/g, "")) }))
    .filter((x) => x.nameEn && x.price > 0);

  const mines = await wikitext("The Mines");
  const step = mines.match(/previously visited floors which are a multiple of (\d+)/);
  const rewardTable = tables(mines.slice(mines.indexOf("===Reward Floors==="))).find((t) => /! ?Floor/.test(t.raw));
  if (!step || !rewardTable) throw new Error("Minas: elevador ou baús de recompensa não encontrados");
  const minesRewards = rewardTable.rows.flatMap((r) => {
    const floor = Number(r[0]?.trim());
    const name = r[1]?.match(/\{\{Name\|([^|}]+)/)?.[1].trim();
    return floor && name ? [{ floor, nameEn: name, file: `${name.replace(/:/g, "")}.png` }] : [];
  });
  return { areas, weapons: await buildWeapons(), oasis, minesRewards, elevatorStep: Number(step[1]) };
}
