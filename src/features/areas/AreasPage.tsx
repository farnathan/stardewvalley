import { Link } from "react-router-dom";
import { GameIcon } from "../../components/GameIcon.tsx";
import { itemName } from "../../components/ItemChip.tsx";
import { itemsById } from "../../data/index.ts";
import { areasData } from "../../data/areas.ts";
import type { Item } from "../../data/schema.ts";
import { useAppState } from "../../db/AppState.tsx";
import { setStat } from "../../db/actions.ts";
import {
  AREA_BUFFS,
  BUFF_LABEL,
  buffFoods,
  formatDuration,
  healingFoods,
  MINES_FLOOR_KEY,
  minesFloor,
  minesWeapons,
  nextReward,
  weaponReady,
  strongestWeapons,
  weaponAreas,
  type AreaKey,
  type Food,
  type Weapon,
} from "../../lib/areas.ts";
import { AREAS, isAreaVisible, isItemVisible } from "../../lib/spoilers.ts";

const card = "space-y-3 rounded-2xl bg-parchment p-4 shadow-sm ring-1 ring-soil/10";
const gold = (n: number) => `${n.toLocaleString("pt-BR")}g`;
const areaName = (id: AreaKey) => {
  const a = areasData.areas.find((x) => x.id === id);
  return a?.namePt ?? a?.page ?? id;
};
const weaponName = (w: Weapon) => w.namePt ?? w.nameEn;

/** Onde conseguir a arma, montado com os nomes em português dos lugares. */
function weaponWhere(w: Weapon): string {
  const out: string[] = [];
  const guild = areasData.guildNamePt ?? "Guilda dos Aventureiros";
  if (w.guild) {
    const galaxy = areasData.weapons.find((x) => x.desert);
    const after = w.afterGalaxy && galaxy ? ` depois da ${weaponName(galaxy)}` : w.guild.afterFloor ? ` depois do andar ${w.guild.afterFloor}` : "";
    out.push(`${guild}, ${gold(w.guild.price)}${after}`);
  }
  if (w.minesChest !== null) out.push(`baú do andar ${w.minesChest}`);
  if (w.minesFloors) out.push(`${areaName("mines")}, andares ${w.minesFloors[0]}${w.minesFloors[1] ? `–${w.minesFloors[1]}` : "+"}`);
  if (w.skullCavern) out.push(areaName("skullCavern"));
  if (w.volcano) out.push(`baús da ${areaName("volcano")}`);
  if (w.desert) out.push(areaName("desert"));
  return out.join(" · ");
}

export function AreasPage() {
  const { spoilers } = useAppState();
  const open = (id: AreaKey) => {
    const a = areasData.areas.find((x) => x.id === id);
    return !!a && isAreaVisible(spoilers, a.area);
  };
  const weapons = areasData.weapons.filter((w) => weaponAreas(w).some((a) => isAreaVisible(spoilers, a)));
  const foods = areasData.foods.filter((f) => {
    const item = itemsById.get(f.itemId);
    return item && isItemVisible(spoilers, item);
  });
  const locked = AREAS.filter((a) => !isAreaVisible(spoilers, a.id));

  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-bold text-leaf-dark">Áreas</h1>
      <p className="text-sm text-soil">O que é cada lugar, o que levar e quais armas valem a pena. Textos e números da Stardew Valley Wiki.</p>

      {areasData.areas
        .filter((a) => open(a.id))
        .map((a) => (
          <section key={a.id} className={card} aria-labelledby={`area-${a.id}`} data-testid={`area-${a.id}`}>
            <h2 id={`area-${a.id}`} className="text-lg font-bold text-bark">
              {a.namePt ?? a.page}
            </h2>
            <p className="text-soil">{a.introPt ?? a.introEn}</p>
            {a.id === "oasis" && <OasisShop />}
            {a.id === "mines" && <MinesProgress />}
            {a.id === "mines" && <MinesWeapons weapons={weapons} />}
            {(a.id === "skullCavern" || a.id === "volcano") && (
              <WeaponList
                title={a.id === "volcano" ? "Armas dos baús daqui" : "Armas mais fortes"}
                weapons={
                  a.id === "volcano"
                    ? strongestWeapons(weapons, 5, true)
                    : // a Caverna da Caveira vem antes da ilha: sem as armas que só saem do Vulcão
                      strongestWeapons(weapons.filter((w) => !weaponAreas(w).every((x) => x === "island")))
                }
              />
            )}
            {AREA_BUFFS[a.id] && <FoodTips foods={foods} area={a.id} />}
            {a.id === "skullCavern" && (
              <p className="text-sm text-soil-light">
                A sorte do dia pesa aqui: veja a previsão no{" "}
                <Link to="/" className="font-semibold text-leaf underline">
                  Hoje
                </Link>
                .
              </p>
            )}
          </section>
        ))}

      {locked.length > 0 && (
        <section className={card} aria-label="Áreas ainda fechadas">
          <h2 className="font-bold text-bark">Ainda fechadas</h2>
          <ul className="space-y-1 text-sm text-soil">
            {locked.map((a) => (
              <li key={a.id}>
                <span aria-hidden>🔒 </span>
                <strong>{a.label}</strong>: {a.hint}
              </li>
            ))}
          </ul>
          <p className="text-xs text-soil-light">
            Ocultas pelo modo sem spoilers. Marque as áreas liberadas em{" "}
            <Link to="/config" className="font-semibold text-leaf underline">
              Configurações
            </Link>
            .
          </p>
        </section>
      )}
    </div>
  );
}

function OasisShop() {
  const items = areasData.oasis.flatMap((o) => {
    const item = itemsById.get(o.itemId);
    return item ? [{ item, price: o.price }] : [];
  });
  return (
    <div>
      <h3 className="mb-1 text-sm font-semibold text-soil">Sementes da Sandy</h3>
      <ul className="flex flex-wrap gap-1.5">
        {items.map(({ item, price }) => (
          <li key={item.id} className="inline-flex min-h-10 items-center gap-1.5 rounded-full border border-soil/15 bg-cream px-3 py-1 text-soil">
            <GameIcon src={item.image} size={20} className="-ml-1" />
            {itemName(item)} <span className="text-sm text-soil-light">{gold(price)}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** Andar mais fundo das Minas (elevador, da fazenda) e o próximo baú de recompensa. */
function MinesProgress() {
  const { farm, quantities } = useAppState();
  const reached = quantities.get(`farmStat|${MINES_FLOOR_KEY}`) ?? 0;
  const step = areasData.elevatorStep;
  const bottom = Math.max(...areasData.minesRewards.map((r) => r.floor));
  const next = nextReward(areasData.minesRewards, reached);
  const set = (v: number) => void setStat(farm.id, null, "farmStat", MINES_FLOOR_KEY, Math.max(0, Math.min(bottom, v)));
  const btn = "flex h-11 w-11 items-center justify-center rounded-xl bg-cream text-xl font-bold text-soil ring-1 ring-soil/20 active:scale-95 disabled:opacity-30";
  return (
    <div className="space-y-2 rounded-xl bg-cream/60 p-3 ring-1 ring-soil/10">
      <div className="flex items-center justify-between gap-2">
        <span className="text-sm font-semibold text-soil">Elevador até o andar</span>
        <div className="flex items-center gap-2" role="group" aria-label="Andar do elevador">
          <button type="button" className={btn} aria-label={`Menos ${step} andares`} disabled={reached <= 0} onClick={() => set(reached - step)}>
            −
          </button>
          <span className="min-w-12 text-center text-lg font-bold text-bark" data-testid="mines-floor">
            {reached}
          </span>
          <button type="button" className={btn} aria-label={`Mais ${step} andares`} disabled={reached >= bottom} onClick={() => set(reached + step)}>
            +
          </button>
        </div>
      </div>
      {next ? (
        <p className="flex items-center gap-2 text-sm text-soil" data-testid="mines-next-reward">
          <GameIcon src={next.image} size={24} />
          <span>
            Próximo baú: <strong>andar {next.floor}</strong>, {next.namePt ?? next.nameEn} (cada jogador pega o seu).
          </span>
        </p>
      ) : (
        <p className="text-sm font-semibold text-leaf-dark">Fundo das Minas alcançado!</p>
      )}
    </div>
  );
}

function MinesWeapons({ weapons }: { weapons: Weapon[] }) {
  const { quantities } = useAppState();
  const reached = quantities.get(`farmStat|${MINES_FLOOR_KEY}`) ?? 0;
  return (
    <div className="space-y-2">
      <h3 className="text-sm font-semibold text-soil">Armas por andar</h3>
      {minesWeapons(weapons.filter((w) => minesFloor(w) !== null)).map(({ band, weapons: list }) => (
        <WeaponList key={band[0]} title={`Até o andar ${band[1]}`} weapons={list} small ready={(w) => weaponReady(w, reached)} />
      ))}
    </div>
  );
}

function WeaponList({
  title,
  weapons,
  small = false,
  ready,
}: {
  title: string;
  weapons: Weapon[];
  small?: boolean;
  /** Marca as armas que já dá para pegar. */
  ready?: (w: Weapon) => boolean;
}) {
  if (!weapons.length) return null;
  return (
    <div>
      <h3 className={small ? "text-xs font-semibold uppercase tracking-wide text-soil-light" : "mb-1 text-sm font-semibold text-soil"}>{title}</h3>
      <ul className="space-y-1.5">
        {weapons.map((w) => (
          <li key={w.id} className="flex items-start gap-2">
            <GameIcon src={w.image} size={28} className="mt-0.5" />
            <span className="min-w-0 flex-1 leading-tight">
              <span className="font-semibold text-bark">{weaponName(w)}</span>{" "}
              {ready?.(w) && <span className="rounded bg-leaf/15 px-1.5 text-xs font-bold text-leaf-dark">já dá</span>}{" "}
              <span className="text-sm text-soil">
                · dano {w.damage[0]}–{w.damage[1]} · nível {w.level}
              </span>
              <span className="block text-xs text-soil-light">{weaponWhere(w)}</span>
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}

function FoodTips({ foods, area }: { foods: Food[]; area: AreaKey }) {
  const heal = healingFoods(foods);
  const buffs = buffFoods(foods, AREA_BUFFS[area] ?? []).filter((b) => b.foods.length);
  const item = (f: Food) => itemsById.get(f.itemId) as Item;
  return (
    <div className="space-y-2">
      <h3 className="text-sm font-semibold text-soil">Comidas para levar</h3>
      <div>
        <p className="text-xs font-semibold uppercase tracking-wide text-soil-light">Para curar</p>
        <ul className="mt-1 flex flex-wrap gap-1.5">
          {heal.map((f) => (
            <li key={f.itemId} className="inline-flex min-h-10 items-center gap-1.5 rounded-full border border-soil/15 bg-cream px-3 py-1 text-soil">
              <GameIcon src={item(f).image} size={20} className="-ml-1" />
              {itemName(item(f))} <span className="text-sm text-berry">+{f.health} vida</span>
            </li>
          ))}
        </ul>
      </div>
      <ul className="space-y-1 text-sm">
        {buffs.map((b) => (
          <li key={b.stat} className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <span className="font-semibold text-soil">{BUFF_LABEL[b.stat]}:</span>
            {b.foods.map(({ food, value }) => (
              <span key={food.itemId} className="inline-flex items-center gap-1 text-bark">
                <GameIcon src={item(food).image} size={18} />
                {itemName(item(food))}
                <span className="text-soil-light">
                  (+{value}
                  {food.duration ? `, ${formatDuration(food.duration)}` : ""})
                </span>
              </span>
            ))}
          </li>
        ))}
      </ul>
    </div>
  );
}
