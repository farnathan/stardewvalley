import { Link } from "react-router-dom";
import { Card } from "../../components/Card.tsx";
import { GameIcon } from "../../components/GameIcon.tsx";
import { itemName } from "../../components/ItemChip.tsx";
import { crops, itemsById } from "../../data/index.ts";
import { deletePlanting, deletePlantings, harvestPlanting } from "../../db/actions.ts";
import { useAppState } from "../../db/AppState.tsx";
import { formatDay, relativeDays, toIndex } from "../../lib/calendar.ts";
import { plantingStatus, sortByHarvest } from "../../lib/plantings.ts";

const cropById = new Map(crops.map((c) => [c.id, c]));

/** Plantios registrados em Cultivos: o que dá para colher hoje e quando vem o resto. */
export function HarvestsCard() {
  const { farm, plantings } = useAppState();
  if (!plantings.length) return null;
  const list = sortByHarvest(plantings, (p) => cropById.get(p.cropId), farm.date);
  const ready = list.filter((p) => {
    const c = cropById.get(p.cropId);
    return c && plantingStatus(p, c, farm.date).kind === "ready";
  }).length;
  const dead = list.filter((p) => {
    const c = cropById.get(p.cropId);
    return !c || plantingStatus(p, c, farm.date).kind === "dead";
  });
  return (
    <Card
      title={ready ? `Colheitas · ${ready} pronta${ready > 1 ? "s" : ""}` : "Colheitas"}
      className={ready ? "ring-2 ring-leaf-light" : ""}
      action={<Link to="/cultivos" className="text-sm font-semibold text-leaf">Cultivos →</Link>}
    >
      <ul className="divide-y divide-soil/10" aria-label="Plantios">
        {list.map((p) => {
          const crop = cropById.get(p.cropId);
          if (!crop) return null;
          const item = itemsById.get(crop.harvestItemId);
          const name = item ? itemName(item) : crop.id;
          const s = plantingStatus(p, crop, farm.date);
          return (
            <li key={p.id} className="flex items-center gap-2 py-2">
              <GameIcon src={item?.image} size={28} />
              <div className="min-w-0 flex-1">
                <p className="font-semibold text-bark">
                  {name} <span className="text-sm font-normal text-soil-light">× {p.tiles}</span>
                  {p.greenhouse && <span className="ml-1 text-xs font-semibold text-leaf">estufa</span>}
                </p>
                <p className={`text-sm ${s.kind === "ready" ? "font-bold text-leaf" : s.kind === "dead" ? "text-berry" : "text-soil"}`}>
                  {s.kind === "ready"
                    ? s.since === 0
                      ? "Pronto para colher hoje"
                      : `Pronto ${s.since === 1 ? "desde ontem" : `há ${s.since} dias`}`
                    : s.kind === "growing"
                      ? `Colhe em ${formatDay(s.on)} (${relativeDays(s.days)})`
                      : `Não dá colheita antes de ${formatDay(s.diedOn)}: a estação acaba`}
                </p>
              </div>
              {s.kind === "ready" && (
                <button
                  type="button"
                  className="min-h-11 shrink-0 rounded-xl bg-leaf px-3 text-sm font-bold text-cream active:scale-95"
                  aria-label={`Colhi ${name}`}
                  onClick={() => void harvestPlanting(p.id, toIndex(farm.date), !!crop.regrowDays)}
                >
                  Colhi
                </button>
              )}
              <button
                type="button"
                className="flex h-11 w-9 shrink-0 items-center justify-center rounded-lg text-soil-light"
                aria-label={`Apagar plantio de ${name}`}
                onClick={() => void deletePlanting(p.id)}
              >
                ✕
              </button>
            </li>
          );
        })}
      </ul>
      {dead.length > 0 && (
        <button
          type="button"
          onClick={() => void deletePlantings(dead.map((p) => p.id))}
          className="mt-2 min-h-11 w-full rounded-xl bg-cream text-sm font-semibold text-soil ring-1 ring-soil/20"
        >
          Limpar {dead.length === 1 ? "o que morreu" : `os ${dead.length} que morreram`} na virada da estação
        </button>
      )}
    </Card>
  );
}
