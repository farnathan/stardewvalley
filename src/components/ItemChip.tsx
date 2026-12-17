import type { Item } from "../data/schema.ts";
import { displayName } from "../lib/names.ts";
import { GameIcon } from "./GameIcon.tsx";

/** Nome do item como aparece no jogo (com a correção do usuário, se houver). */
export const itemName = (i: { id?: string; key?: string; namePt: string | null; nameEn: string }) => displayName(i);

/** Nome do item como aparece no jogo; o nome em inglês fica no title (busca alternativa). */
export function ItemChip({ item, tone = "default" }: { item: Item; tone?: "default" | "love" }) {
  const cls = tone === "love" ? "bg-berry/10 text-berry border-berry/30" : "bg-cream text-soil border-soil/15";
  return (
    <li className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-[0.95rem] font-medium ${cls}`} title={item.nameEn}>
      <GameIcon src={item.image} size={20} className="-ml-1" />
      {itemName(item)}
    </li>
  );
}

export function ItemList({ items, tone }: { items: Item[]; tone?: "default" | "love" }) {
  return (
    <ul className="flex flex-wrap gap-1.5">
      {items.map((i) => (
        <ItemChip key={i.id} item={i} tone={tone} />
      ))}
    </ul>
  );
}

/** "3 itens ocultos pelo modo sem spoilers" */
export function HiddenNote({ count, singular = "item", plural = "itens" }: { count: number; singular?: string; plural?: string }) {
  if (count === 0) return null;
  return (
    <p className="mt-1.5 text-xs text-soil-light">
      {count} {count === 1 ? `${singular} oculto` : `${plural} ocultos`} pelo modo sem spoilers
    </p>
  );
}
