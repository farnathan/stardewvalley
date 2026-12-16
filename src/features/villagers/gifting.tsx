/** Presentes e corações do jogador ativo com um aldeão (marcação em um toque). */
import { useState } from "react";
import { itemName } from "../../components/ItemChip.tsx";
import { itemsById } from "../../data/index.ts";
import type { Item, Villager } from "../../data/schema.ts";
import { giveGiftTo, setHearts, undoGift } from "../../db/actions.ts";
import { useAppState } from "../../db/AppState.tsx";
import { isBirthday } from "../../lib/calendar.ts";
import { canGive, GIFT_BLOCK_MESSAGE, giftsThisWeek, GIFTS_PER_WEEK, giftToday, heartsAfterTap, maxHearts } from "../../lib/gifts.ts";

export function useGifting(villager: Villager) {
  const { farm, activePlayer, friendships } = useAppState();
  const friendship = friendships.get(villager.id);
  const log = friendship?.gifts ?? [];
  const week = giftsThisWeek(log, farm.date);
  const today = giftToday(log, farm.date);
  const check = canGive(log, farm.date, villager);
  const birthday = isBirthday(villager, farm.date);
  const [message, setMessage] = useState<{ tone: "ok" | "error"; text: string } | null>(null);

  async function give(item: Item) {
    const r = await giveGiftTo(farm.id, activePlayer?.id ?? null, villager, item.id);
    setMessage(
      r.ok
        ? { tone: "ok", text: `${itemName(item)} marcado para ${activePlayer?.name ?? "o jogador"}.` }
        : { tone: "error", text: GIFT_BLOCK_MESSAGE[r.reason] },
    );
  }
  async function undo() {
    await undoGift(farm.id, activePlayer?.id ?? null, villager.id);
    setMessage(null);
  }
  return { friendship, hearts: friendship?.hearts ?? 0, week, today, check, birthday, message, give, undo, activePlayer };
}

type Gifting = ReturnType<typeof useGifting>;

/** "Presentes da semana ●○ · Hoje: Pudim de Banana [desfazer]" */
export function GiftStatus({ g }: { g: Gifting }) {
  const todayItem = g.today ? itemsById.get(g.today.itemId) : null;
  return (
    <div className="space-y-1.5">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
        <span className="flex items-center gap-1.5 font-semibold text-soil" aria-label={`${g.week.length} de ${GIFTS_PER_WEEK} presentes nesta semana`}>
          Semana
          <span aria-hidden className="flex gap-1">
            {Array.from({ length: GIFTS_PER_WEEK }, (_, i) => (
              <span key={i} className={`h-3 w-3 rounded-full ${i < g.week.length ? "bg-berry" : "bg-soil/15"}`} />
            ))}
          </span>
          {g.week.length > GIFTS_PER_WEEK && <span className="text-xs text-berry">+{g.week.length - GIFTS_PER_WEEK} no aniversário</span>}
        </span>
        {g.birthday && <span className="font-semibold text-berry">🎂 aniversário: sempre pode</span>}
      </div>
      {todayItem && (
        <p className="flex items-center gap-2 text-sm text-soil">
          Hoje: <strong>{itemName(todayItem)}</strong>
          <button type="button" onClick={() => void g.undo()} className="min-h-9 rounded-lg px-2 text-sm font-semibold text-leaf underline">
            desfazer
          </button>
        </p>
      )}
      {!g.check.ok && !g.message && g.check.reason === "week" && (
        <p className="text-sm text-soil-light">{GIFT_BLOCK_MESSAGE.week}</p>
      )}
      {g.message && (
        <p role="status" className={`text-sm font-semibold ${g.message.tone === "ok" ? "text-leaf" : "text-berry"}`}>
          {g.message.text}
        </p>
      )}
    </div>
  );
}

/** Itens que viram presente com um toque. Bloqueados quando a regra não deixa. */
export function GiftChips({ items, g, tone = "default" }: { items: Item[]; g: Gifting; tone?: "default" | "love" }) {
  const base = tone === "love" ? "bg-berry/10 text-berry border-berry/30" : "bg-cream text-soil border-soil/15";
  return (
    <ul className="flex flex-wrap gap-1.5">
      {items.map((i) => {
        const given = g.today?.itemId === i.id;
        return (
          <li key={i.id}>
            <button
              type="button"
              title={i.nameEn}
              aria-label={`Dar ${itemName(i)}`}
              aria-disabled={!g.check.ok}
              onClick={() => void g.give(i)}
              className={`min-h-10 rounded-full border px-3 py-1 text-[0.95rem] font-medium active:scale-95 ${
                given ? "border-leaf bg-leaf text-cream" : base
              } ${!g.check.ok && !given ? "opacity-60" : ""}`}
            >
              {given && "✓ "}
              {itemName(i)}
            </button>
          </li>
        );
      })}
    </ul>
  );
}

/** Corações do jogador ativo: tocar no coração n marca n; tocar no último cheio tira um. */
export function HeartsBar({ villager, hearts }: { villager: Villager; hearts: number }) {
  const { farm, activePlayer } = useAppState();
  const max = maxHearts(villager);
  return (
    <div role="group" aria-label={`Corações: ${hearts} de ${max}`} className="flex flex-wrap gap-0.5">
      {Array.from({ length: max }, (_, i) => i + 1).map((n) => (
        <button
          key={n}
          type="button"
          aria-label={`${n} ${n === 1 ? "coração" : "corações"}`}
          aria-pressed={n <= hearts}
          onClick={() => void setHearts(farm.id, activePlayer?.id ?? null, villager, heartsAfterTap(hearts, n))}
          className={`flex h-10 w-[1.9rem] items-center justify-center text-2xl leading-none active:scale-90 ${n > 10 ? "opacity-90" : ""}`}
        >
          <span aria-hidden className={n <= hearts ? "text-berry" : "text-soil/25"}>
            {n <= hearts ? "♥" : "♡"}
          </span>
        </button>
      ))}
    </div>
  );
}
