import { useLiveQuery } from "dexie-react-hooks";
import { useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { db } from "../../db/db.ts";
import { FixInput } from "../config/NameFixesCard.tsx";
import { Card } from "../../components/Card.tsx";
import { formatTime } from "../../components/format.ts";
import { GameIcon } from "../../components/GameIcon.tsx";
import { itemName } from "../../components/ItemChip.tsx";
import { SeasonChip } from "../../components/SeasonChip.tsx";
import { bundles, cropByHarvestId, crops, fishByItemId, items, itemsById, pagePt, universalGifts, villagers, villagersById } from "../../data/index.ts";
import { craftingByKey, craftingEntryByKey, craftingRecipes, recipeByItemId, recipes } from "../../data/extra.ts";
import type { CraftingRecipe, Item, RecipeUnlock } from "../../data/schema.ts";
import { useAppState } from "../../db/AppState.tsx";
import { bundleStatus, QUALITY_LABEL } from "../../lib/bundles.ts";
import { SEASON_LABEL } from "../../lib/calendar.ts";
import { growthDays } from "../../lib/crops.ts";
import { WEATHER_NEED_LABEL } from "../../lib/fish.ts";
import { itemSeasons } from "../../lib/items.ts";
import { isFishVisible, isItemVisible, isVillagerVisible } from "../../lib/spoilers.ts";

/** Sem acentos e minúsculo, para "cha" achar "Chá" e "parsnip" achar "Chirívia". */
export const normalize = (s: string) =>
  s
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();

const CATEGORY_LABEL: Record<Item["category"], string> = {
  fish: "Peixe",
  crop: "Cultivo",
  seed: "Semente",
  cooking: "Prato",
  other: "Item",
};

const SKILL_LABEL: Record<string, string> = {
  farming: "Cultivo",
  foraging: "Coleta",
  fishing: "Pesca",
  mining: "Mineração",
  combat: "Combate",
};

/** Páginas que não ajudam como "onde conseguir" (as estações já aparecem como chips). */
const SKIP_SOURCES = new Set(["Spring", "Summer", "Fall", "Winter", "Crops", "Cooking"]);

export function SearchPage() {
  const [params, setParams] = useSearchParams();
  const q = params.get("q") ?? "";
  const itemId = params.get("item");
  const item = itemId ? itemsById.get(itemId) : undefined;
  const craftKey = params.get("craft");
  const craft = craftKey ? craftingByKey.get(craftKey) : undefined;

  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-bold text-leaf-dark">Buscar</h1>
      <input
        type="search"
        autoFocus={!item}
        aria-label="Buscar item, aldeão, peixe ou cultivo"
        placeholder="Item, aldeão, peixe ou cultivo (pt ou inglês)"
        className="min-h-12 w-full rounded-2xl bg-parchment px-4 text-lg text-bark ring-1 ring-soil/20 focus:outline-none focus:ring-2 focus:ring-leaf"
        value={q}
        onChange={(e) => setParams(e.target.value ? { q: e.target.value } : {}, { replace: true })}
      />
      {item ? (
        <ItemDetail item={item} back={() => setParams(q ? { q } : {})} />
      ) : craft ? (
        <CraftDetail recipeKey={craft.key} back={() => setParams(q ? { q } : {})} />
      ) : (
        <Results q={q} />
      )}
    </div>
  );
}

/** Pré-indexação dos nomes normalizados para evitar recomputar a cada tecla digitada. */
const ITEM_SEARCH_NAMES = new Map(items.map((i) => [i.id, [i.namePt, i.nameEn].filter((n): n is string => !!n).map(normalize)]));
const VILLAGER_SEARCH_NAMES = new Map(villagers.map((v) => [v.id, [v.namePt, v.nameEn].filter((n): n is string => !!n).map(normalize)]));
const CRAFT_ENTRIES = craftingRecipes
  .filter((r) => !r.itemId)
  .map((r) => {
    const entry = craftingEntryByKey.get(r.key)!;
    return {
      entry,
      names: [entry.namePt, entry.nameEn].filter((n): n is string => !!n).map(normalize),
    };
  });

function Results({ q }: { q: string }) {
  const { spoilers } = useAppState();
  const [params, setParams] = useSearchParams();
  const term = normalize(q);
  if (term.length < 2) return <p className="text-sm text-soil-light">Digite pelo menos 2 letras. Vale o nome em português ou em inglês.</p>;

  const matchPre = (names: string[], fixedName?: string) =>
    names.some((n) => n.includes(term)) || (fixedName ? normalize(fixedName).includes(term) : false);

  const found = items.filter((i) => matchPre(ITEM_SEARCH_NAMES.get(i.id) ?? [], itemName(i)) && isItemVisible(spoilers, i));
  const fishFound = found.filter((i) => {
    const f = fishByItemId.get(i.id);
    return i.category === "fish" && (!f || isFishVisible(spoilers, f));
  });
  const groups: { title: string; list: Item[] }[] = [
    { title: "Peixes", list: fishFound },
    { title: "Cultivos", list: found.filter((i) => i.category === "crop") },
    { title: "Itens", list: found.filter((i) => i.category !== "fish" && i.category !== "crop") },
  ];
  const people = villagers.filter((v) => isVillagerVisible(spoilers, v) && matchPre(VILLAGER_SEARCH_NAMES.get(v.id) ?? []));
  // máquinas e outros criáveis sem ID de item (ex.: Barril) só aparecem pela receita
  const crafted = CRAFT_ENTRIES.filter(({ entry, names }) => matchPre(names, itemName(entry))).map(({ entry }) => entry);
  const open = (id: string) => setParams({ q: params.get("q") ?? "", item: id });
  const openCraft = (key: string) => setParams({ q: params.get("q") ?? "", craft: key });

  if (!people.length && !crafted.length && groups.every((g) => !g.list.length)) return <p className="text-soil-light">Nada encontrado para “{q}”.</p>;
  return (
    <div className="space-y-4">
      {people.length > 0 && (
        <Card title="Aldeões">
          <ul className="flex flex-wrap gap-2">
            {people.map((v) => (
              <li key={v.id}>
                <Link to={`/aldeoes/${v.id}`} className="inline-flex min-h-10 items-center gap-1.5 rounded-full bg-cream px-4 font-semibold text-bark ring-1 ring-soil/15">
                  <GameIcon src={v.image} size={24} className="-ml-2" />
                  {v.namePt}
                </Link>
              </li>
            ))}
          </ul>
        </Card>
      )}
      {crafted.length > 0 && (
        <Card title={`Criação (${crafted.length})`}>
          <ul className="divide-y divide-soil/10">
            {crafted.map((e) => (
              <li key={e.key}>
                <button type="button" onClick={() => openCraft(e.key)} className="flex min-h-12 w-full items-center justify-between gap-2 text-left">
                  <span className="flex items-center gap-2 font-semibold text-bark">
                    <GameIcon src={e.image} size={28} />
                    {itemName(e)}
                  </span>
                  {e.namePt && <span className="truncate text-xs text-soil-light">{e.nameEn}</span>}
                </button>
              </li>
            ))}
          </ul>
        </Card>
      )}
      {groups
        .filter((g) => g.list.length)
        .map((g) => (
          <Card key={g.title} title={`${g.title} (${g.list.length})`}>
            <ul className="divide-y divide-soil/10">
              {g.list.slice(0, 40).map((i) => (
                <li key={i.id}>
                  <button type="button" onClick={() => open(i.id)} className="flex min-h-12 w-full items-center justify-between gap-2 text-left">
                    <span className="flex items-center gap-2 font-semibold text-bark">
                      <GameIcon src={i.image} size={28} />
                      {itemName(i)}
                    </span>
                    {i.namePt && <span className="truncate text-xs text-soil-light">{i.nameEn}</span>}
                  </button>
                </li>
              ))}
            </ul>
            {g.list.length > 40 && (
              <p className="mt-2 text-xs text-soil-light">
                Mostrando 40 de {g.list.length} resultados — digite mais letras para refinar a busca.
              </p>
            )}
          </Card>
        ))}
    </div>
  );
}

function unlockText(u: RecipeUnlock): string {
  switch (u.kind) {
    case "starter":
      return "Já vem aprendida";
    case "mail":
      return `Carta de ${villagersById.get(u.villagerId)?.namePt ?? u.villagerId} com ${u.hearts}+ corações`;
    case "event":
      return `Evento de ${u.hearts} corações com ${villagersById.get(u.villagerId)?.namePt ?? u.villagerId}`;
    case "tv":
      return `${pagePt("The Queen of Sauce")} (TV): ${SEASON_LABEL[u.season]} ${u.day}, Ano ${u.year}`;
    case "skill":
      return `Nível ${u.level} de ${SKILL_LABEL[u.skill] ?? u.skill}`;
    case "mastery":
      return `Maestria de ${SKILL_LABEL[u.skill] ?? u.skill}`;
    case "shop":
      return `Comprar em ${u.placePt ?? u.placeEn} por ${u.price.toLocaleString("pt-BR")}g`;
    case "other":
      return `${u.textEn} (texto da wiki em inglês)`;
  }
}

function ItemDetail({ item, back }: { item: Item; back: () => void }) {
  const { spoilers, bundleProgress } = useAppState();
  if (!isItemVisible(spoilers, item))
    return (
      <Card>
        <p className="text-soil">Este item vem de uma área ainda não liberada (modo sem spoilers).</p>
      </Card>
    );
  const fish = fishByItemId.get(item.id);
  const crop = cropByHarvestId.get(item.id);
  const seedOf = crops.find((c) => c.seedItemId === item.id && c.harvestItemId !== item.id);
  const recipe = recipeByItemId.get(item.id);
  const seasons = itemSeasons(item);
  const shownPages = new Set([
    ...(fish?.locations.map((l) => l.page ?? "") ?? []),
    ...(crop ? ["Farming"] : []),
    ...(seedOf?.seedSources ?? []),
  ]);
  const otherSources = item.sources.filter((s) => !SKIP_SOURCES.has(s) && !shownPages.has(s));
  const visibleVillagers = villagers.filter((v) => isVillagerVisible(spoilers, v));
  const loves = visibleVillagers.filter((v) => v.gifts.love.items.includes(item.id));
  const likes = visibleVillagers.filter((v) => v.gifts.like.items.includes(item.id));
  const universalLove = universalGifts.love.items.includes(item.id);
  const inBundles = bundles.bundles.flatMap((b) =>
    b.items.map((bi, index) => ({ b, bi, index })).filter((x) => x.bi.itemId === item.id),
  );
  const usedIn = recipes.filter((r) => r.ingredients.some((i) => i.itemId === item.id));
  const craftRecipe = craftingByKey.get(item.id);
  const usedInCrafting = craftingRecipes.filter((r) => r.ingredients.some((i) => i.itemId === item.id));
  const wiki = item.namePt
    ? `https://pt.stardewvalleywiki.com/${encodeURIComponent(item.namePt.replace(/ /g, "_"))}`
    : `https://stardewvalleywiki.com/${encodeURIComponent(item.nameEn.replace(/ /g, "_"))}`;

  return (
    <div className="space-y-4">
      <button type="button" onClick={back} className="py-1 text-sm font-semibold text-leaf">
        ← Resultados
      </button>
      <header>
        <h2 className="flex items-center gap-3 text-3xl font-extrabold text-bark">
          <GameIcon src={item.image} size={48} />
          {itemName(item)}
        </h2>
        <FixName item={item} />
        <p className="text-sm text-soil-light">
          {item.nameEn} · {CATEGORY_LABEL[item.category]}
          {item.price !== null && ` · vende por ${item.price}g`}
        </p>
        {seasons.length > 0 && (
          <div className="mt-2 flex flex-wrap gap-1">
            {seasons.map((s) => (
              <SeasonChip key={s} season={s} />
            ))}
          </div>
        )}
      </header>

      <Card title="Onde conseguir">
        <div className="space-y-2 text-soil">
          {fish && isFishVisible(spoilers, fish) && (
            <div>
              <p className="font-semibold">Pesca: {fish.locations.map((l) => l.labelPt ?? l.labelEn).join(" · ")}</p>
              <p className="text-sm">
                {fish.seasons.length === 4 ? "Todas as estações" : fish.seasons.map((s) => SEASON_LABEL[s]).join(", ")} ·{" "}
                {fish.times.map((t) => `${formatTime(t.start)}–${formatTime(t.end)}`).join(", ")} · {WEATHER_NEED_LABEL[fish.weather]}
              </p>
            </div>
          )}
          {crop && (
            <p>
              <span className="font-semibold">Plantar:</span> {itemName(itemsById.get(crop.seedItemId)!)} ({growthDays(crop)} dias
              {crop.regrowDays ? `, rebrota a cada ${crop.regrowDays}` : ""}) · {crop.seasons.map((s) => SEASON_LABEL[s]).join(", ")}
            </p>
          )}
          {seedOf && (
            <p>
              <span className="font-semibold">Semente de {itemName(itemsById.get(seedOf.harvestItemId)!)}</span>
              {seedOf.seedSources.length > 0 && ` · ${[...new Set(seedOf.seedSources.map(pagePt))].join(", ")}`}
              {seedOf.seedPrice && ` · ${seedOf.seedPrice}g`}
            </p>
          )}
          {recipe && (
            <div>
              <p className="font-semibold">Cozinhar com:</p>
              <ul className="ml-4 list-disc text-sm">
                {recipe.ingredients.map((ing, i) => (
                  <li key={i}>
                    {ing.quantity}× {ing.itemId ? itemName(itemsById.get(ing.itemId)!) : (ing.labelPt ?? ing.labelEn)}
                  </li>
                ))}
              </ul>
              <p className="mt-1 text-sm">
                <span className="font-semibold">Receita:</span> {recipe.unlocks.map(unlockText).join(" · ") || "—"}
              </p>
            </div>
          )}
          {craftRecipe && <CraftingInfo recipe={craftRecipe} />}
          {otherSources.length > 0 && (
            <ul className="flex flex-wrap gap-1.5">
              {otherSources.map((s) => (
                <li key={s} className="rounded-full bg-cream px-3 py-1 text-sm ring-1 ring-soil/15">
                  {pagePt(s)}
                </li>
              ))}
            </ul>
          )}
          {!fish && !crop && !seedOf && !recipe && otherSources.length === 0 && <p className="text-sm">A wiki não lista a origem aqui.</p>}
        </div>
      </Card>

      {(loves.length > 0 || likes.length > 0 || universalLove) && (
        <Card title="Presente">
          {universalLove && <p className="mb-2 font-semibold text-berry">Todos amam (presente universal)</p>}
          {loves.length > 0 && <PeopleLine label="Amam" people={loves} />}
          {likes.length > 0 && <PeopleLine label="Gostam" people={likes} />}
        </Card>
      )}

      {inBundles.length > 0 && (
        <Card title="Pacotes">
          <ul className="space-y-1.5">
            {inBundles.map(({ b, bi, index }) => {
              const done = (bundleProgress.get(b.id)?.delivered ?? []).includes(index);
              const room = bundles.rooms.find((r) => r.id === b.roomId)!;
              return (
                <li key={`${b.id}-${index}`}>
                  <Link to={`/pacotes?sala=${room.id}`} className="flex items-start justify-between gap-2">
                    <span>
                      <span className="font-semibold text-bark">{b.namePt ?? b.nameEn}</span>
                      <span className="block text-xs text-soil-light">
                        {room.namePt ?? room.nameEn} · {bi.quantity}×{bi.minQuality ? ` ${QUALITY_LABEL[bi.minQuality]}` : ""}
                      </span>
                    </span>
                    <span className={`shrink-0 text-sm font-semibold ${done ? "text-leaf" : "text-soil-light"}`}>
                      {done ? "✓ entregue" : bundleStatus(b, bundleProgress.get(b.id)).complete ? "pacote completo" : "falta"}
                    </span>
                  </Link>
                </li>
              );
            })}
          </ul>
        </Card>
      )}

      {usedIn.length > 0 && (
        <Card title={`Receitas que usam (${usedIn.length})`}>
          <ItemLinks list={usedIn.map((r) => itemsById.get(r.itemId)!)} />
        </Card>
      )}

      {usedInCrafting.length > 0 && (
        <Card title={`Criação que usa (${usedInCrafting.length})`}>
          <CraftLinks keys={usedInCrafting.map((r) => r.key)} />
        </Card>
      )}

      <a href={wiki} target="_blank" rel="noreferrer" className="inline-block text-sm font-semibold text-leaf underline">
        Ver na Stardew Valley Wiki
      </a>
    </div>
  );
}

/** Ingredientes e como aprender uma receita de criação. */
function CraftingInfo({ recipe }: { recipe: CraftingRecipe }) {
  return (
    <div>
      <p className="font-semibold">Criar com:</p>
      <ul className="ml-4 list-disc text-sm">
        {recipe.ingredients.map((ing, i) => (
          <li key={i}>
            {ing.quantity}× {ing.itemId ? itemName(itemsById.get(ing.itemId)!) : (ing.labelPt ?? ing.labelEn)}
          </li>
        ))}
      </ul>
      {recipe.unlocks.length > 0 && (
        <p className="mt-1 text-sm">
          <span className="font-semibold">Receita:</span> {recipe.unlocks.map(unlockText).join(" · ")}
        </p>
      )}
    </div>
  );
}

/** Detalhe de um criável sem ID de item (ex.: máquinas). */
function CraftDetail({ recipeKey, back }: { recipeKey: string; back: () => void }) {
  const recipe = craftingByKey.get(recipeKey)!;
  const entry = craftingEntryByKey.get(recipeKey)!;
  const wiki = `https://stardewvalleywiki.com/${encodeURIComponent(entry.nameEn.replace(/ /g, "_"))}`;
  return (
    <div className="space-y-4">
      <button type="button" onClick={back} className="py-1 text-sm font-semibold text-leaf">
        ← Resultados
      </button>
      <header>
        <h2 className="flex items-center gap-3 text-3xl font-extrabold text-bark">
          <GameIcon src={entry.image} size={48} />
          {itemName(entry)}
        </h2>
        <p className="text-sm text-soil-light">{entry.nameEn} · Criação</p>
      </header>
      <Card title="Como fazer">
        <div className="text-soil">
          <CraftingInfo recipe={recipe} />
        </div>
      </Card>
      <a href={wiki} target="_blank" rel="noreferrer" className="inline-block text-sm font-semibold text-leaf underline">
        Ver na Stardew Valley Wiki
      </a>
    </div>
  );
}

function CraftLinks({ keys }: { keys: string[] }) {
  const [params, setParams] = useSearchParams();
  return (
    <ul className="flex flex-wrap gap-1.5">
      {keys.map((k) => {
        const e = craftingEntryByKey.get(k)!;
        const target: Record<string, string> = e.itemId && itemsById.has(e.itemId) ? { item: e.itemId } : { craft: k };
        return (
          <li key={k}>
            <button
              type="button"
              onClick={() => setParams({ q: params.get("q") ?? "", ...target })}
              className="inline-flex min-h-10 items-center gap-1.5 rounded-full bg-cream px-3 text-sm font-semibold text-bark ring-1 ring-soil/15"
            >
              <GameIcon src={e.image} size={20} className="-ml-1" />
              {itemName(e)}
            </button>
          </li>
        );
      })}
    </ul>
  );
}

/** "Corrigir nome": quando o nome não bate com o do Switch. */
function FixName({ item }: { item: Item }) {
  const [open, setOpen] = useState(false);
  const fix = useLiveQuery(() => db.nameFixes.get(item.id), [item.id]);
  if (!open)
    return (
      <button type="button" onClick={() => setOpen(true)} className="text-xs font-semibold text-leaf underline">
        {fix ? "Nome corrigido por você · editar" : "Corrigir nome"}
      </button>
    );
  return (
    <div className="mt-1">
      <FixInput itemKey={item.id} value={fix?.namePt ?? ""} label="Nome como aparece no Switch" />
      <p className="mt-1 text-xs text-soil-light">Deixe vazio para voltar ao nome da wiki ({item.namePt ?? item.nameEn}).</p>
    </div>
  );
}

function PeopleLine({ label, people }: { label: string; people: { id: string; namePt: string }[] }) {
  return (
    <p className="mb-1 text-soil">
      <span className="font-semibold">{label}:</span>{" "}
      {people.map((v, i) => (
        <span key={v.id}>
          {i > 0 && ", "}
          <Link to={`/aldeoes/${v.id}`} className="underline underline-offset-2">
            {v.namePt}
          </Link>
        </span>
      ))}
    </p>
  );
}

function ItemLinks({ list }: { list: Item[] }) {
  const [params, setParams] = useSearchParams();
  return (
    <ul className="flex flex-wrap gap-1.5">
      {list.map((i) => (
        <li key={i.id}>
          <button
            type="button"
            onClick={() => setParams({ q: params.get("q") ?? "", item: i.id })}
            className="min-h-10 rounded-full bg-cream px-3 text-sm font-semibold text-bark ring-1 ring-soil/15"
          >
            {itemName(i)}
          </button>
        </li>
      ))}
    </ul>
  );
}
