import { useState } from "react";
import { useSearchParams } from "react-router-dom";
import { GameIcon } from "../../components/GameIcon.tsx";
import { itemName } from "../../components/ItemChip.tsx";
import { SeasonChip } from "../../components/SeasonChip.tsx";
import { bundles as data, itemsById } from "../../data/index.ts";
import type { Bundle, Room } from "../../data/schema.ts";
import { completeBundle, resetBundle, toggleBundleItem } from "../../db/actions.ts";
import { useAppState } from "../../db/AppState.tsx";
import { bundleStatus, communityCenterComplete, QUALITY_LABEL, roomStatus } from "../../lib/bundles.ts";
import { SEASON_LABEL } from "../../lib/calendar.ts";
import { isInSeason, itemSeasons } from "../../lib/items.ts";
import { isItemVisible, isRoomVisible } from "../../lib/spoilers.ts";

const bundleById = new Map(data.bundles.map((b) => [b.id, b]));

function rewardText(b: Bundle): string | null {
  if (!b.reward) return null;
  const item = itemsById.get(b.reward.itemId);
  return item ? `${b.reward.quantity > 1 ? `${b.reward.quantity}× ` : ""}${itemName(item)}` : null;
}

export function BundlesPage() {
  const { bundleProgress, spoilers } = useAppState();
  const [params, setParams] = useSearchParams();
  const ccDone = communityCenterComplete(data, bundleProgress);
  const rooms = data.rooms.filter((r) => isRoomVisible(spoilers, r.id, ccDone));
  const firstOpen = rooms.find((r) => !roomStatus(r, data, bundleProgress).complete) ?? rooms[0];
  const room = rooms.find((r) => r.id === params.get("sala")) ?? firstOpen;
  const totals = rooms.reduce(
    (acc, r) => {
      const s = roomStatus(r, data, bundleProgress);
      return { done: acc.done + s.done, total: acc.total + s.total };
    },
    { done: 0, total: 0 },
  );

  return (
    <div className="space-y-4">
      <div className="flex items-baseline justify-between">
        <h1 className="text-2xl font-bold text-leaf-dark">Pacotes</h1>
        <span className="text-sm font-semibold text-soil-light">
          {totals.done}/{totals.total} concluídos
        </span>
      </div>

      <div role="tablist" aria-label="Salas" className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1">
        {rooms.map((r) => {
          const s = roomStatus(r, data, bundleProgress);
          const sel = r.id === room.id;
          return (
            <button
              key={r.id}
              type="button"
              role="tab"
              aria-selected={sel}
              onClick={() => setParams({ sala: r.id }, { replace: true })}
              className={`min-h-11 shrink-0 rounded-full px-4 text-sm font-semibold ring-1 ${
                sel ? "bg-leaf text-cream ring-leaf" : s.complete ? "bg-leaf/10 text-leaf ring-leaf/40" : "bg-parchment text-soil ring-soil/15"
              }`}
            >
              {s.complete && "✓ "}
              {r.namePt ?? r.nameEn}{" "}
              <span className="opacity-75">
                {s.done}/{s.total}
              </span>
            </button>
          );
        })}
      </div>

      <RoomView room={room} />
    </div>
  );
}

function RoomView({ room }: { room: Room }) {
  const { bundleProgress } = useAppState();
  const s = roomStatus(room, data, bundleProgress);
  return (
    <div className="space-y-4">
      <div className={`rounded-2xl p-4 ${s.complete ? "bg-leaf text-cream" : "bg-parchment text-soil ring-1 ring-soil/10"}`}>
        <p className="text-sm font-semibold opacity-80">{s.complete ? "Sala concluída! Recompensa:" : "Recompensa da sala:"}</p>
        <p className="text-lg font-bold">{room.rewardPt ?? room.rewardEn}</p>
      </div>
      {room.bundleIds.map((id) => (
        <BundleCard key={id} bundle={bundleById.get(id)!} />
      ))}
    </div>
  );
}

function BundleCard({ bundle }: { bundle: Bundle }) {
  const { farm, bundleProgress, spoilers } = useAppState();
  const progress = bundleProgress.get(bundle.id);
  const status = bundleStatus(bundle, progress);
  const [justDone, setJustDone] = useState(false);
  const reward = rewardText(bundle);
  const choice = bundle.items.length > bundle.slots;
  const delivered = new Set(progress?.delivered ?? []);

  async function tap(index: number) {
    const r = await toggleBundleItem(farm.id, bundle, index);
    if (r.completedNow) setJustDone(true);
  }

  return (
    <section
      className={`overflow-hidden rounded-2xl bg-parchment shadow-sm ring-1 ${status.complete ? "ring-leaf" : "ring-soil/10"}`}
      aria-label={bundle.namePt ?? bundle.nameEn}
    >
      <header className="p-4 pb-2">
        <div className="flex items-start justify-between gap-2">
          <h2 className="flex items-center gap-2 text-lg font-bold text-bark">
            <GameIcon src={bundle.image} size={32} />
            {bundle.namePt ?? bundle.nameEn}
          </h2>
          <span className={`shrink-0 text-sm font-bold ${status.complete ? "text-leaf" : "text-soil-light"}`}>
            {status.complete ? "✓ Concluído" : `${status.filled}/${status.slots}`}
          </span>
        </div>
        {choice && !status.complete && (
          <p className="text-xs text-soil-light">
            Quaisquer {bundle.slots} de {bundle.items.length} itens
          </p>
        )}
        <div className="mt-2 h-2 overflow-hidden rounded-full bg-soil/10" aria-hidden>
          <div className="h-full rounded-full bg-leaf transition-all" style={{ width: `${(status.filled / status.slots) * 100}%` }} />
        </div>
      </header>

      {status.complete && reward && (
        <p
          role={justDone ? "status" : undefined}
          className={`mx-4 mb-2 rounded-xl px-3 py-2 text-sm font-semibold ${justDone ? "bg-wheat/60 text-bark" : "bg-leaf/10 text-leaf-dark"}`}
        >
          {justDone ? "🎉 Pacote concluído! " : ""}Recompensa: {reward}
        </p>
      )}

      {bundle.goldCost ? (
        <div className="px-4 pb-4">
          <button
            type="button"
            aria-pressed={status.complete}
            onClick={() => void (status.complete ? resetBundle(farm.id, bundle.id) : completeBundle(farm.id, bundle))}
            className={`flex min-h-14 w-full items-center justify-center gap-2 rounded-xl text-lg font-bold ring-1 active:scale-[0.99] ${
              status.complete ? "bg-leaf/10 text-leaf ring-leaf" : "bg-cream text-bark ring-soil/20"
            }`}
          >
            {status.complete ? "✓ Pago" : "Paguei"} {bundle.goldCost.toLocaleString("pt-BR")}g
          </button>
          {!status.complete && reward && <p className="mt-2 text-xs text-soil-light">Recompensa: {reward}</p>}
        </div>
      ) : (
        <>
          <ul className="divide-y divide-soil/10 border-t border-soil/10">
            {bundle.items.map((bi, index) => {
              const item = itemsById.get(bi.itemId)!;
              const on = delivered.has(index);
              const blocked = !on && !status.canDeliverMore;
              const visible = isItemVisible(spoilers, item);
              const seasons = itemSeasons(item);
              const inSeason = isInSeason(item, farm.date.season);
              const source = visible ? (bi.sourcePt ?? bi.sourceEn) : "De uma área ainda não liberada";
              return (
                <li key={index}>
                  <button
                    type="button"
                    role="checkbox"
                    aria-checked={on}
                    aria-disabled={blocked}
                    onClick={() => !blocked && void tap(index)}
                    className={`flex min-h-14 w-full items-start gap-3 px-4 py-2.5 text-left active:bg-cream ${blocked ? "opacity-45" : ""}`}
                  >
                    <span
                      aria-hidden
                      className={`mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border-2 text-base font-bold ${
                        on ? "border-leaf bg-leaf text-cream" : "border-soil/30 bg-cream"
                      }`}
                    >
                      {on && "✓"}
                    </span>
                    <GameIcon src={visible || on ? item.image : null} size={28} className={on ? "opacity-50" : ""} />
                    <span className="min-w-0 flex-1">
                      <span className={`block font-semibold ${on ? "text-soil-light line-through" : "text-bark"}`} title={item.nameEn}>
                        {itemName(item)}
                        {bi.quantity > 1 && <span className="font-bold"> ×{bi.quantity}</span>}
                        {bi.minQuality > 0 && (
                          <span className="ml-1 rounded bg-wheat/50 px-1.5 text-xs font-bold text-bark">
                            {QUALITY_LABEL[bi.minQuality]}
                          </span>
                        )}
                      </span>
                      {!on && (
                        <span className="mt-0.5 block text-xs text-soil-light">
                          {source}
                          {inSeason === true && <span className="ml-1 font-semibold text-leaf">· dá para pegar agora</span>}
                          {inSeason === false && seasons.length > 0 && (
                            <span className="ml-1">· {seasons.map((s) => SEASON_LABEL[s]).join(", ")}</span>
                          )}
                        </span>
                      )}
                    </span>
                    {!on && inSeason === true && <SeasonChip season={farm.date.season}>agora</SeasonChip>}
                  </button>
                </li>
              );
            })}
          </ul>
          {!status.complete && (
            <div className="flex items-center justify-between gap-2 border-t border-soil/10 px-4 py-2">
              {reward ? <p className="text-xs text-soil-light">Recompensa: {reward}</p> : <span />}
              <button
                type="button"
                onClick={() => void completeBundle(farm.id, bundle)}
                className="min-h-10 shrink-0 rounded-lg px-3 text-sm font-semibold text-leaf ring-1 ring-leaf/40"
              >
                Concluir pacote
              </button>
            </div>
          )}
        </>
      )}
    </section>
  );
}
