import { useState } from "react";
import { GameIcon } from "../../components/GameIcon.tsx";
import { itemName } from "../../components/ItemChip.tsx";
import { SEASON_TAB, SEASON_TEXT } from "../../components/SeasonChip.tsx";
import { artisanData } from "../../data/artisan.ts";
import { crops, itemsById } from "../../data/index.ts";
import type { Item, Season } from "../../data/schema.ts";
import { useAppState } from "../../db/AppState.tsx";
import { artisanChoice, breakEven, formatDays, KIND_LABEL, MINUTES_PER_DAY, withArtisan, type MachineResult } from "../../lib/artisan.ts";
import { setStat } from "../../db/actions.ts";
import { SEASON_LABEL, SEASONS } from "../../lib/calendar.ts";
import { isCropVisible, isItemVisible } from "../../lib/spoilers.ts";

const card = "space-y-3 rounded-2xl bg-parchment p-4 shadow-sm ring-1 ring-soil/10";
const gold = (n: number) => `${Math.round(n).toLocaleString("pt-BR")}g`;
const a = artisanData;
export const ARTISAN_KEY = "profession:artisan";
const rule = (r: typeof a.wine) => `${r.mult.toLocaleString("pt-BR")}× o preço${r.add ? ` + ${r.add}g` : ""}, ${formatDays(r.minutes / MINUTES_PER_DAY)}`;

export function ArtisanPage() {
  const { farm, spoilers, quantities, activePlayer } = useAppState();
  const [season, setSeason] = useState<Season>(farm.date.season);
  // profissão Artesão do jogador ativo (cada jogador escolhe a sua)
  const artisan = (quantities.get(`playerStat|${ARTISAN_KEY}`) ?? 0) > 0;
  const keg = a.kegItemId ? itemsById.get(a.kegItemId) : undefined;
  const jar = a.jarItemId ? itemsById.get(a.jarItemId) : undefined;
  const kegName = keg ? itemName(keg) : "Barril";
  const jarName = jar ? itemName(jar) : "Jarra";

  const rows = crops
    .filter((c) => c.seasons.includes(season) && isCropVisible(spoilers, c))
    .flatMap((c) => {
      const item = itemsById.get(c.harvestItemId);
      if (!item?.price) return [];
      const choice = artisanChoice(a, item.id, item.price, artisan);
      return choice ? [{ item, choice }] : [];
    })
    .sort((x, y) => Math.max(y.choice.keg.price, y.choice.jar.price) - Math.max(x.choice.keg.price, x.choice.jar.price));

  const fixed = a.kegFixed.flatMap((k) => {
    const product = itemsById.get(k.productItemId);
    const ingredient = itemsById.get(k.ingredientItemId);
    return product && ingredient && isItemVisible(spoilers, ingredient) ? [{ ...k, product, ingredient }] : [];
  });

  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-bold text-leaf-dark">
        {kegName} ou {jarName.toLowerCase()}?
      </h1>

      <section className={card} aria-label="Regras">
        <ul className="space-y-1.5 text-soil">
          <li className="flex items-start gap-2">
            <GameIcon src={keg?.image} size={28} />
            <span>
              <strong>{kegName}:</strong> {KIND_LABEL.wine} de fruta ({rule(a.wine)}); {KIND_LABEL.juice} de legume ({rule(a.juice)}).
            </span>
          </li>
          <li className="flex items-start gap-2">
            <GameIcon src={jar?.image} size={28} />
            <span>
              <strong>{jarName}:</strong> {KIND_LABEL.jelly} de fruta ou {KIND_LABEL.pickles} de legume ({rule(a.jelly)}).
            </span>
          </li>
        </ul>
        <button
          type="button"
          role="switch"
          aria-checked={artisan}
          disabled={!activePlayer}
          onClick={() => activePlayer && void setStat(farm.id, activePlayer.id, "playerStat", ARTISAN_KEY, artisan ? 0 : 1)}
          className={`min-h-11 rounded-full px-4 text-sm font-semibold ring-1 ${artisan ? "bg-leaf text-cream ring-leaf" : "bg-cream text-soil ring-soil/20"}`}
        >
          {artisan ? "✓ " : ""}Profissão Artesão (+{a.artisanPercent}%){activePlayer ? ` · ${activePlayer.name}` : ""}
        </button>
        <BreakEven kegName={kegName} jarName={jarName} artisan={artisan} />
        <p className="text-xs text-soil-light">
          Preço base e qualidade normal{artisan ? `, com o Artesão (+${a.artisanPercent}%)` : ""}. Regras da Stardew Valley Wiki.
        </p>
      </section>

      <div role="tablist" aria-label="Estação" className="grid grid-cols-4 gap-1 rounded-2xl bg-parchment p-1 ring-1 ring-soil/10">
        {SEASONS.map((s) => (
          <button
            key={s}
            type="button"
            role="tab"
            aria-selected={season === s}
            onClick={() => setSeason(s)}
            className={`min-h-11 rounded-xl text-sm font-bold ${season === s ? `${SEASON_TAB[s]} shadow` : SEASON_TEXT[s]}`}
          >
            {SEASON_LABEL[s]}
          </button>
        ))}
      </div>

      <section className={card} aria-label={`Cultivos de ${SEASON_LABEL[season]}`}>
        <h2 className="font-bold text-bark">Cultivos de {SEASON_LABEL[season].toLowerCase()}</h2>
        <ul className="divide-y divide-soil/10" data-testid="artisan-rows">
          {rows.map(({ item, choice }) => (
            <li key={item.id} className="py-2">
              <div className="flex items-center justify-between gap-2">
                <span className="flex items-center gap-2 font-semibold text-bark">
                  <GameIcon src={item.image} size={24} />
                  {itemName(item)}
                </span>
                <span className="text-sm text-soil-light">cru {gold(item.price!)}</span>
              </div>
              <div className="mt-1 grid grid-cols-2 gap-2 text-sm">
                <Machine label={kegName} r={choice.keg} item={choice.bestItem === "keg"} day={choice.bestDay === "keg"} />
                <Machine label={jarName} r={choice.jar} item={choice.bestItem === "jar"} day={choice.bestDay === "jar"} />
              </div>
            </li>
          ))}
        </ul>
        {rows.length === 0 && <p className="text-sm text-soil-light">Nenhuma fruta ou legume liberado nesta estação.</p>}
      </section>

      {fixed.length > 0 && (
        <section className={card} aria-label={`Outros produtos do ${kegName.toLowerCase()}`}>
          <h2 className="font-bold text-bark">Outros produtos do {kegName.toLowerCase()}</h2>
          <ul className="space-y-1.5">
            {fixed.map((k) => (
              <li key={k.productItemId} className="text-sm">
                <span className="flex flex-wrap items-center gap-1.5 text-soil">
                  <GameIcon src={k.ingredient.image} size={20} />
                  {k.quantity > 1 ? `${k.quantity}× ` : ""}
                  {itemName(k.ingredient)} →
                  <GameIcon src={k.product.image} size={20} />
                  <strong className="text-bark">{itemName(k.product as Item)}</strong>
                </span>
                <span className="block text-xs text-soil-light">
                  {gold(withArtisan(a, k.price, k.productItemId, artisan))} · {formatDays(k.minutes / MINUTES_PER_DAY)}
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}

function BreakEven({ kegName, jarName, artisan }: { kegName: string; jarName: string; artisan: boolean }) {
  const keg = kegName.toLowerCase();
  const jar = jarName.toLowerCase();
  const fruitItem = breakEven(a, true, "item", artisan);
  const vegItem = breakEven(a, false, "item", artisan);
  const fruitDay = breakEven(a, true, "day", artisan);
  const vegDay = breakEven(a, false, "day", artisan);
  return (
    <div className="space-y-1.5 text-sm text-soil" data-testid="artisan-breakeven">
      <p>
        <strong>Sobrando máquina</strong> (vale o preço de cada item):{" "}
        {fruitItem !== null && `frutas a partir de ${gold(fruitItem)}`}
        {fruitItem !== null && vegItem !== null && " e "}
        {vegItem !== null && `legumes a partir de ${gold(vegItem)}`} valem mais no {keg}; os mais baratos, na {jar}.
      </p>
      <p>
        <strong>Faltando máquina</strong> (vale o ganho por dia):{" "}
        {fruitDay === null && vegDay === null
          ? `a ${jar} rende mais, porque fica pronta antes.`
          : `o ${keg} passa a render mais a partir de ${gold(Math.min(fruitDay ?? Infinity, vegDay ?? Infinity))}.`}
      </p>
    </div>
  );
}

function Machine({ label, r, item, day }: { label: string; r: MachineResult; item: boolean; day: boolean }) {
  return (
    <div className={`rounded-lg px-2 py-1 ring-1 ${item ? "bg-leaf/10 ring-leaf/40" : "ring-soil/10"}`}>
      <span className="block text-xs text-soil-light">
        {label} · {KIND_LABEL[r.kind]}
      </span>
      <span className="font-semibold text-bark">{gold(r.price)}</span>{" "}
      <span className={`text-xs ${day ? "font-bold text-leaf-dark" : "text-soil"}`}>+{gold(r.gainPerDay)}/dia</span>
      {item && <span className="block text-xs font-bold text-leaf-dark">mais por item</span>}
    </div>
  );
}
