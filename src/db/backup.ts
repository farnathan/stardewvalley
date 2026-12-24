/**
 * Backup e restauração do progresso em JSON.
 *
 * O arquivo leva a versão do esquema. Backups de versões antigas são aceitos:
 * tabelas que não existiam ainda (ex.: pacotes na versão 1) entram vazias.
 */
import { z } from "zod";
import { DAYS_PER_SEASON } from "../lib/calendar.ts";
import { AREAS } from "../lib/spoilers.ts";
import { COLLECTION_KINDS, db as defaultDb, SCHEMA_VERSION, type CollectionKind, type CompanionDB } from "./db.ts";

export const BACKUP_APP = "stardew-companion";

const Season = z.enum(["spring", "summer", "fall", "winter"]);
const Weather = z.enum(["sun", "rain", "storm", "wind", "snow", "greenRain"]);
const Area = z.enum(AREAS.map((a) => a.id) as [string, ...string[]]);
const Id = z.number().int().positive();

const FarmRow = z.object({
  id: Id,
  name: z.string(),
  date: z.object({ year: z.number().int().min(1), season: Season, day: z.number().int().min(1).max(DAYS_PER_SEASON) }),
  forecasts: z.record(z.string(), Weather),
  unlockedAreas: z.array(Area),
  createdAt: z.number(),
  time: z.number().int().min(600).max(2600).nullable().optional(),
});
const PlayerRow = z.object({
  id: Id,
  farmId: Id,
  name: z.string(),
  color: z.string(),
  isMe: z.boolean(),
  order: z.number(),
  spouseId: z.string().nullable().optional(),
  luck: z
    .object({ day: z.number().int().min(0), level: z.enum(["veryGood", "good", "neutral", "bad", "veryBad"]) })
    .nullable()
    .optional(),
});
const SettingsRow = z.object({
  key: z.literal("app"),
  language: z.literal("pt-BR"),
  spoilerFree: z.boolean(),
  activeFarmId: Id.nullable(),
  activePlayerId: Id.nullable(),
  showImages: z.boolean().optional(),
  theme: z.enum(["auto", "light", "dark"]).optional(),
});
const BundleProgressRow = z.object({
  farmId: Id,
  bundleId: z.string(),
  delivered: z.array(z.number().int().min(0)),
  paid: z.boolean(),
});
const FriendshipRow = z.object({
  farmId: Id,
  playerId: Id,
  villagerId: z.string(),
  hearts: z.number().int().min(0).max(14),
  gifts: z.array(z.object({ day: z.number().int().min(0), itemId: z.string() })),
  heartsLog: z.array(z.object({ day: z.number().int().min(0), hearts: z.number().int().min(0).max(14) })),
});
const NoteRow = z.object({
  id: Id,
  farmId: Id,
  day: z.number().int().min(0),
  text: z.string(),
  playerId: Id.nullable(),
  done: z.boolean(),
  createdAt: z.number(),
  repeat: z.enum(["daily", "weekly"]).nullable().optional(),
  doneOn: z.array(z.number().int().min(0)).optional(),
});

const CollectionRow = z.object({
  farmId: Id,
  playerId: z.number().int().min(0),
  kind: z.enum(COLLECTION_KINDS as unknown as [CollectionKind, ...CollectionKind[]]),
  itemId: z.string(),
  quantity: z.number().int().min(0),
});

const NameFixRow = z.object({ key: z.string().min(1), namePt: z.string().min(1) });

const PlantingRow = z.object({
  id: Id,
  farmId: Id,
  cropId: z.string().min(1),
  tiles: z.number().int().min(1),
  plantedDay: z.number().int().min(0),
  fertilizer: z.string(),
  agriculturist: z.boolean(),
  greenhouse: z.boolean(),
  lastHarvestDay: z.number().int().min(0).nullable(),
  createdAt: z.number(),
});

const LayoutAreaRow = z.object({
  id: Id,
  farmId: Id,
  name: z.string().min(1),
  width: z.number().int().min(1).max(60),
  height: z.number().int().min(1).max(60),
  border: z.boolean(),
  sprinklerId: z.enum(["sprinkler", "quality", "iridium"]),
  nozzle: z.boolean(),
  scarecrowId: z.string().nullable(),
  sprinklers: z.number().int().min(0),
  plants: z.number().int().min(0),
  scarecrows: z.number().int().min(0),
  createdAt: z.number(),
});

const FruitTreeRow = z.object({
  id: Id,
  farmId: Id,
  treeId: z.string().min(1),
  plantedDay: z.number().int().min(0),
  quality: z.union([z.literal(0), z.literal(1), z.literal(2), z.literal(4)]),
  count: z.number().int().min(1).max(99),
  greenhouse: z.boolean(),
  createdAt: z.number(),
});

export const Backup = z.object({
  app: z.literal(BACKUP_APP),
  schemaVersion: z.number().int().min(1).max(SCHEMA_VERSION),
  exportedAt: z.string(),
  data: z.object({
    farms: z.array(FarmRow).min(1),
    players: z.array(PlayerRow).min(1),
    settings: z.array(SettingsRow).max(1),
    bundleProgress: z.array(BundleProgressRow).default([]),
    friendships: z.array(FriendshipRow).default([]),
    notes: z.array(NoteRow).default([]),
    collections: z.array(CollectionRow).default([]),
    nameFixes: z.array(NameFixRow).default([]),
    plantings: z.array(PlantingRow).default([]),
    layoutAreas: z.array(LayoutAreaRow).default([]),
    fruitTrees: z.array(FruitTreeRow).default([]),
  }),
});
export type Backup = z.infer<typeof Backup>;

export async function exportBackup(db: CompanionDB = defaultDb): Promise<Backup> {
  return db.transaction("r", [db.farms, db.players, db.settings, db.bundleProgress, db.friendships, db.notes, db.collections, db.nameFixes, db.plantings, db.layoutAreas, db.fruitTrees], async () => ({
    app: BACKUP_APP,
    schemaVersion: SCHEMA_VERSION,
    exportedAt: new Date().toISOString(),
    data: {
      farms: await db.farms.toArray(),
      players: await db.players.toArray(),
      settings: await db.settings.toArray(),
      bundleProgress: await db.bundleProgress.toArray(),
      friendships: await db.friendships.toArray(),
      notes: await db.notes.toArray(),
      collections: await db.collections.toArray(),
      nameFixes: await db.nameFixes.toArray(),
      plantings: await db.plantings.toArray(),
      layoutAreas: await db.layoutAreas.toArray(),
      fruitTrees: await db.fruitTrees.toArray(),
    },
  }));
}

export type ParseResult = { ok: true; backup: Backup } | { ok: false; error: string };

/** Lê e confere um backup sem gravar nada. */
export function parseBackup(text: string): ParseResult {
  let json: unknown;
  try {
    json = JSON.parse(text);
  } catch {
    return { ok: false, error: "O arquivo não é um JSON válido." };
  }
  if ((json as { app?: string })?.app !== BACKUP_APP) return { ok: false, error: "Este arquivo não é um backup do Stardew Companion." };
  const version = (json as { schemaVersion?: number }).schemaVersion;
  if (typeof version === "number" && version > SCHEMA_VERSION)
    return { ok: false, error: "Backup de uma versão mais nova do site. Atualize o site e tente de novo." };
  const r = Backup.safeParse(json);
  if (!r.success) {
    const issue = r.error.issues[0];
    return { ok: false, error: `Backup com dados inválidos (${issue.path.join(".")}: ${issue.message}).` };
  }
  // referências: jogadores e progresso apontam para fazendas que existem
  const farmIds = new Set(r.data.data.farms.map((f) => f.id));
  const playerIds = new Set(r.data.data.players.map((p) => p.id));
  const d = r.data.data;
  if (
    d.players.some((p) => !farmIds.has(p.farmId)) ||
    d.bundleProgress.some((b) => !farmIds.has(b.farmId)) ||
    d.friendships.some((f) => !farmIds.has(f.farmId) || !playerIds.has(f.playerId)) ||
    d.notes.some((n) => !farmIds.has(n.farmId) || (n.playerId !== null && !playerIds.has(n.playerId))) ||
    d.collections.some((c) => !farmIds.has(c.farmId) || (c.playerId !== 0 && !playerIds.has(c.playerId))) ||
    d.plantings.some((p) => !farmIds.has(p.farmId)) ||
    d.layoutAreas.some((a) => !farmIds.has(a.farmId)) ||
    d.fruitTrees.some((t) => !farmIds.has(t.farmId))
  )
    return { ok: false, error: "Backup incompleto: há progresso de fazenda ou jogador que não está no arquivo." };
  return { ok: true, backup: r.data };
}

/** Troca todo o progresso deste aparelho pelo do backup (tudo ou nada). */
export async function restoreBackup(backup: Backup, db: CompanionDB = defaultDb): Promise<void> {
  const d = backup.data;
  await db.transaction("rw", [db.farms, db.players, db.settings, db.bundleProgress, db.friendships, db.notes, db.collections, db.nameFixes, db.plantings, db.layoutAreas, db.fruitTrees], async () => {
    await Promise.all([
      db.nameFixes.clear(),
      db.plantings.clear(),
      db.layoutAreas.clear(),
      db.fruitTrees.clear(),
      db.collections.clear(),
      db.farms.clear(),
      db.players.clear(),
      db.settings.clear(),
      db.bundleProgress.clear(),
      db.friendships.clear(),
      db.notes.clear(),
    ]);
    await db.farms.bulkAdd(d.farms as never[]);
    await db.players.bulkAdd(d.players as never[]);
    await db.bundleProgress.bulkAdd(d.bundleProgress);
    await db.friendships.bulkAdd(d.friendships);
    await db.notes.bulkAdd(d.notes as never[]);
    await db.collections.bulkAdd(d.collections);
    await db.nameFixes.bulkAdd(d.nameFixes);
    await db.plantings.bulkAdd(d.plantings as never[]);
    await db.layoutAreas.bulkAdd(d.layoutAreas as never[]);
    await db.fruitTrees.bulkAdd(d.fruitTrees as never[]);
    const s = d.settings[0];
    const farmId = s?.activeFarmId && d.farms.some((f) => f.id === s.activeFarmId) ? s.activeFarmId : d.farms[0].id;
    const players = d.players.filter((p) => p.farmId === farmId);
    await db.settings.put({
      key: "app",
      language: "pt-BR",
      spoilerFree: s?.spoilerFree ?? true,
      ...(s?.showImages !== undefined ? { showImages: s.showImages } : {}),
      ...(s?.theme !== undefined ? { theme: s.theme } : {}),
      activeFarmId: farmId,
      activePlayerId:
        s?.activePlayerId && players.some((p) => p.id === s.activePlayerId)
          ? s.activePlayerId
          : ((players.find((p) => p.isMe) ?? players[0])?.id ?? null),
    });
  });
}

export function backupFileName(farmName: string, date = new Date()): string {
  const stamp = date.toISOString().slice(0, 10);
  const name = farmName
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-zA-Z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .toLowerCase();
  return `stardew-companion-${name || "fazenda"}-${stamp}.json`;
}
