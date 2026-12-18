/** Presentes e corações de um jogador com um aldeão (marcação em um toque). */
import { useLiveQuery } from "dexie-react-hooks";
import { useState } from "react";
import { ConfirmDialog } from "../../components/ConfirmDialog.tsx";
import { GameIcon } from "../../components/GameIcon.tsx";
import { itemName } from "../../components/ItemChip.tsx";
import { itemsById } from "../../data/index.ts";
import type { Item, Villager } from "../../data/schema.ts";
import { giveGiftTo, setHearts, setSpouse, undoGift } from "../../db/actions.ts";
import { useAppState } from "../../db/AppState.tsx";
import { db } from "../../db/db.ts";
import { isBirthday } from "../../lib/calendar.ts";
import { canGive, canLiveWith, ROOMMATE_IDS, GIFT_BLOCK_MESSAGE, giftsThisWeek, GIFTS_PER_WEEK, giftToday, heartsAfterTap, maxHearts } from "../../lib/gifts.ts";

/**
 * Presentes de um jogador com o aldeão: o jogador ativo por padrão, ou outro
 * (ex.: marcar o presente de aniversário do outro jogador sem trocar o ativo).
 */
export function useGifting(villager: Villager, playerId?: number) {
  const { farm, activePlayer: active, players, friendships } = useAppState();
  const activePlayer = (playerId !== undefined ? players.find((p) => p.id === playerId) : active) ?? active;
  const isActive = activePlayer?.id === active?.id;
  const other = useLiveQuery(
    () => (isActive || !activePlayer ? undefined : db.friendships.get([farm.id, activePlayer.id, villager.id])),
    [isActive, activePlayer?.id, farm.id, villager.id],
  );
  const friendship = isActive ? friendships.get(villager.id) : other;
  const log = friendship?.gifts ?? [];
  const week = giftsThisWeek(log, farm.date);
  const today = giftToday(log, farm.date);
  const isSpouse = activePlayer?.spouseId === villager.id;
  const check = canGive(log, farm.date, villager, { isSpouse });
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
  const roommate = ROOMMATE_IDS.includes(villager.id);
  return { friendship, hearts: friendship?.hearts ?? 0, week, today, check, birthday, isSpouse, roommate, message, give, undo, activePlayer };
}

type Gifting = ReturnType<typeof useGifting>;

/** "Presentes da semana ●○ · Hoje: Pudim de Banana [desfazer]" */
export function GiftStatus({ g }: { g: Gifting }) {
  const todayItem = g.today ? itemsById.get(g.today.itemId) : null;
  return (
    <div className="space-y-1.5">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
        {g.isSpouse ? (
          <span className="font-semibold text-berry">💍 {g.roommate ? "Colega de quarto" : "Cônjuge"}: um presente por dia, todos os dias</span>
        ) : (
          <span className="flex items-center gap-1.5 font-semibold text-soil" aria-label={`${g.week.length} de ${GIFTS_PER_WEEK} presentes nesta semana`}>
            Semana
            <span aria-hidden className="flex gap-1">
              {Array.from({ length: GIFTS_PER_WEEK }, (_, i) => (
                <span key={i} className={`h-3 w-3 rounded-full ${i < g.week.length ? "bg-berry" : "bg-soil/15"}`} />
              ))}
            </span>
            {g.week.length > GIFTS_PER_WEEK && <span className="text-xs text-berry">+{g.week.length - GIFTS_PER_WEEK} no aniversário</span>}
          </span>
        )}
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
              className={`inline-flex min-h-10 items-center gap-1.5 rounded-full border px-3 py-1 text-[0.95rem] font-medium active:scale-95 ${
                given ? "border-leaf bg-leaf text-cream" : base
              } ${!g.check.ok && !given ? "opacity-60" : ""}`}
            >
              {given ? "✓ " : <GameIcon src={i.image} size={20} className="-ml-1" />}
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
  const max = maxHearts({ isSpouse: activePlayer?.spouseId === villager.id });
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

/**
 * Casamento (ou colega de quarto, no caso do Krobus) do jogador ativo.
 * Cada aldeão mora com um jogador só.
 */
export function MarriageToggle({ villager }: { villager: Villager }) {
  const { farm, players, activePlayer } = useAppState();
  if (!canLiveWith(villager) || !activePlayer) return null;
  const roommate = ROOMMATE_IDS.includes(villager.id);
  const what = roommate ? "Colega de quarto" : "Casado(a)";
  const married = activePlayer.spouseId === villager.id;
  const other = players.find((p) => p.id !== activePlayer.id && p.spouseId === villager.id);
  if (other)
    return (
      <p className="mt-3 text-sm font-semibold text-soil">
        💍 {what} {roommate ? "de" : "com"} {other.name}
      </p>
    );
  const [confirmSwap, setConfirmSwap] = useState(false);
  const current = activePlayer.spouseId && !married ? activePlayer.spouseId : null;
  return (
    <>
      <button
        type="button"
        role="switch"
        aria-checked={married}
        onClick={() => {
          if (current && !married) setConfirmSwap(true);
          else void setSpouse(farm.id, activePlayer.id, married ? null : villager);
        }}
        className={`mt-3 flex min-h-11 items-center gap-2 rounded-xl px-3 text-sm font-semibold ring-1 ${
          married ? "bg-berry/10 text-berry ring-berry/40" : "bg-cream text-soil ring-soil/20"
        }`}
      >
        💍 {married ? `${what} ${roommate ? "de" : "com"} ${activePlayer.name}` : roommate ? `Marcar como colega de quarto de ${activePlayer.name}` : `Marcar casamento com ${activePlayer.name}`}
      </button>
      <ConfirmDialog
        open={confirmSwap}
        title="Trocar cônjuge?"
        description={`${activePlayer.name} já mora com outro aldeão. Deseja trocar para ${villager.namePt ?? villager.nameEn}?`}
        confirmLabel="Trocar"
        onCancel={() => setConfirmSwap(false)}
        onConfirm={() => {
          setConfirmSwap(false);
          void setSpouse(farm.id, activePlayer.id, villager);
        }}
      />
    </>
  );
}
