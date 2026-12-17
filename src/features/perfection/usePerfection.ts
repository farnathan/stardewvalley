/** Progresso de todos os jogadores da fazenda para a Perfeição (lido do Dexie). */
import { useLiveQuery } from "dexie-react-hooks";
import { villagers } from "../../data/index.ts";
import { collections as data, perfection } from "../../data/extra.ts";
import { useAppState } from "../../db/AppState.tsx";
import { db, FARM_OWNER } from "../../db/db.ts";
import { friendsAtMax, perfectionScore, SKILLS, type FarmProgress, type PlayerProgress } from "../../lib/perfection.ts";

const keys = {
  shipped: new Set(data.shipped.map((e) => e.key)),
  fish: new Set(data.fish.map((e) => e.key)),
  cooked: new Set(data.cooking.map((e) => e.key)),
  crafted: new Set(data.crafting.map((e) => e.key)),
};

export function usePerfection() {
  const { farm, players } = useAppState();
  const rows = useLiveQuery(
    async () => ({
      collections: await db.collections.where("farmId").equals(farm.id).toArray(),
      friendships: await db.friendships.where("farmId").equals(farm.id).toArray(),
    }),
    [farm.id],
  );
  if (!rows) return null;

  const count = (playerId: number, kind: keyof typeof keys) =>
    rows.collections.filter((c) => c.playerId === playerId && c.kind === kind && keys[kind].has(c.itemId)).length;
  const stat = (playerId: number, kind: "farmStat" | "playerStat", key: string) =>
    rows.collections.find((c) => c.playerId === playerId && c.kind === kind && c.itemId === key)?.quantity ?? 0;

  const progress: PlayerProgress[] = players.map((p) => ({
    playerId: p.id,
    shipped: count(p.id, "shipped"),
    fish: count(p.id, "fish"),
    cooked: count(p.id, "cooked"),
    crafted: count(p.id, "crafted"),
    friends: friendsAtMax(
      villagers,
      new Map(rows.friendships.filter((f) => f.playerId === p.id).map((f) => [f.villagerId, f.hearts])),
    ),
    skillLevels: SKILLS.reduce((a, s) => a + stat(p.id, "playerStat", `skill:${s}`), 0),
    stardrops: stat(p.id, "playerStat", "stardrops"),
    monsterSlayer: stat(p.id, "playerStat", "monsterSlayer") > 0,
  }));
  const farmProgress: FarmProgress = {
    obelisks: stat(FARM_OWNER, "farmStat", "obelisks"),
    goldClock: stat(FARM_OWNER, "farmStat", "goldClock") > 0,
    walnuts: stat(FARM_OWNER, "farmStat", "walnuts"),
  };
  return { ...perfectionScore(perfection, progress, farmProgress), progress, farmProgress };
}
