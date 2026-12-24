import { useLiveQuery } from "dexie-react-hooks";
import { Link } from "react-router-dom";
import { GameIcon } from "../../components/GameIcon.tsx";
import { itemName } from "../../components/ItemChip.tsx";
import { bundles, crops, itemsById, pagePt } from "../../data/index.ts";
import { layouts } from "../../data/layouts.ts";
import { toolsData } from "../../data/tools.ts";
import { useAppState } from "../../db/AppState.tsx";
import { db } from "../../db/db.ts";
import { communityCenterComplete, pendingEntries, roomStatus } from "../../lib/bundles.ts";
import { SEASON_LABEL } from "../../lib/calendar.ts";
import { bundleSeeds, areasMaterial } from "../../lib/shopping.ts";
import { isCropVisible, isRoomVisible, isToolVisible } from "../../lib/spoilers.ts";
import { nextLevel, toolAtKey, toolLevelKey } from "../../lib/tools.ts";
import { useToolStats } from "../tools/useToolStats.ts";

const card = "space-y-3 rounded-2xl bg-parchment p-4 shadow-sm ring-1 ring-soil/10";
const gold = (n: number) => `${n.toLocaleString("pt-BR")}g`;
const chip = "inline-flex min-h-10 items-center gap-1.5 rounded-full border border-soil/15 bg-cream px-3 py-1 text-soil";

export function ShoppingPage() {
  const { farm, spoilers, bundleProgress } = useAppState();
  const { stat, activePlayer } = useToolStats();

  // sementes para os pacotes
  const ccDone = communityCenterComplete(bundles, bundleProgress);
  const roomIds = bundles.rooms.filter((r) => isRoomVisible(spoilers, r.id, ccDone)).map((r) => r.id);
  const seeds = bundleSeeds(pendingEntries(bundles, roomIds, bundleProgress), crops.filter((c) => isCropVisible(spoilers, c))).sort(
    (a, b) => Number(!a.crop.seasons.includes(farm.date.season)) - Number(!b.crop.seasons.includes(farm.date.season)),
  );
  const seedGold = seeds.reduce((t, s) => t + s.quantity * (s.crop.seedPrice ?? 0), 0);

  // próxima melhoria de cada ferramenta (do jogador ativo)
  const boiler = bundles.rooms.find((r) => r.id === "boiler-room");
  const boilerDone = !!boiler && roomStatus(boiler, bundles, bundleProgress).complete;
  const upgrades = toolsData.tools
    .filter((t) => isToolVisible(spoilers, t.id, boilerDone, stat(toolLevelKey(t.id)) > 0 || stat(toolAtKey(t.id)) > 0))
    .flatMap((t) => {
      const level = stat(toolLevelKey(t.id));
      const next = nextLevel(t, level);
      return next?.upgrade && !stat(toolAtKey(t.id)) ? [{ tool: t, next, upgrade: next.upgrade }] : [];
    });
  const toolGold = upgrades.reduce((t, u) => t + u.upgrade.price, 0);

  // material das áreas salvas
  const areas = useLiveQuery(() => db.layoutAreas.where("farmId").equals(farm.id).toArray(), [farm.id]) ?? [];
  const material = areasMaterial(areas, layouts.sprinklers);

  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-bold text-leaf-dark">Lista de compras</h1>
      <p className="text-sm text-soil">
        Tudo o que falta comprar ou juntar, num lugar só: <strong>{gold(seedGold + toolGold)}</strong> em sementes e melhorias.
      </p>

      <section className={card} aria-labelledby="buy-seeds">
        <div className="flex items-baseline justify-between gap-2">
          <h2 id="buy-seeds" className="font-bold text-bark">
            Sementes para os pacotes
          </h2>
          <Link to="/pacotes" className="text-sm font-semibold text-leaf">
            Pacotes →
          </Link>
        </div>
        {seeds.length ? (
          <ul className="space-y-2" data-testid="buy-seeds">
            {seeds.map((s) => {
              const seed = itemsById.get(s.crop.seedItemId ?? "");
              const harvest = itemsById.get(s.crop.harvestItemId);
              const now = s.crop.seasons.includes(farm.date.season);
              return (
                <li key={s.crop.id} className="flex items-start gap-2">
                  <GameIcon src={seed?.image ?? harvest?.image} size={28} className="mt-0.5" />
                  <span className="min-w-0 flex-1 leading-tight">
                    <span className="font-semibold text-bark">
                      {s.quantity}× {seed ? itemName(seed) : harvest ? itemName(harvest) : s.crop.id}
                    </span>{" "}
                    <span className="text-sm text-soil">· {gold(s.quantity * (s.crop.seedPrice ?? 0))}</span>
                    <span className="block text-xs text-soil-light">
                      {s.crop.seedSources.map(pagePt).join(" ou ")} · {now ? "dá para plantar agora" : s.crop.seasons.map((x) => SEASON_LABEL[x]).join(", ")} ·{" "}
                      {s.bundles.join(", ")}
                    </span>
                  </span>
                </li>
              );
            })}
          </ul>
        ) : (
          <p className="text-sm text-soil-light">Nenhum cultivo que falta nos pacotes tem semente à venda.</p>
        )}
      </section>

      <section className={card} aria-labelledby="buy-tools">
        <div className="flex items-baseline justify-between gap-2">
          <h2 id="buy-tools" className="font-bold text-bark">
            Próximas melhorias{activePlayer ? ` de ${activePlayer.name}` : ""}
          </h2>
          <Link to="/ferramentas" className="text-sm font-semibold text-leaf">
            Ferramentas →
          </Link>
        </div>
        {upgrades.length ? (
          <ul className="space-y-1.5" data-testid="buy-tools">
            {upgrades.map(({ tool, next, upgrade }) => {
              const bar = upgrade.barItemId ? itemsById.get(upgrade.barItemId) : undefined;
              return (
                <li key={tool.id} className="text-sm">
                  <span className="flex items-center gap-2 font-semibold text-bark">
                    <GameIcon src={next.image} size={24} />
                    {next.namePt ?? next.nameEn}
                  </span>
                  <span className="flex flex-wrap items-center gap-1 pl-8 text-soil">
                    {gold(upgrade.price)}
                    {bar && (
                      <>
                        {" + "}
                        {upgrade.bars}× <GameIcon src={bar.image} size={18} />
                        {itemName(bar)}
                      </>
                    )}
                  </span>
                </li>
              );
            })}
          </ul>
        ) : (
          <p className="text-sm text-soil-light">Nenhuma melhoria pendente (ou a ferramenta está com o Clint).</p>
        )}
      </section>

      <section className={card} aria-labelledby="buy-areas">
        <div className="flex items-baseline justify-between gap-2">
          <h2 id="buy-areas" className="font-bold text-bark">
            Material das áreas salvas
          </h2>
          <Link to="/guia" className="text-sm font-semibold text-leaf">
            Guia →
          </Link>
        </div>
        {areas.length ? (
          <ul className="flex flex-wrap gap-1.5" data-testid="buy-areas">
            {[...material.items].map(([id, q]) => {
              const item = itemsById.get(id);
              return (
                <li key={id} className={chip}>
                  <GameIcon src={item?.image} size={20} className="-ml-1" />
                  {q}× {item ? itemName(item) : id}
                </li>
              );
            })}
            {material.nozzles > 0 && (
              <li className={chip}>
                <GameIcon src={layouts.nozzle.image} size={20} className="-ml-1" />
                {material.nozzles}× {layouts.nozzle.namePt ?? "Bico de pressão"}
              </li>
            )}
            {material.scarecrows > 0 && <li className={chip}>{material.scarecrows}× espantalho</li>}
          </ul>
        ) : (
          <p className="text-sm text-soil-light">Salve uma área no Guia de layout para ver o material aqui.</p>
        )}
      </section>
    </div>
  );
}
