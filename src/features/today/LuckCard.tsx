import { Card } from "../../components/Card.tsx";
import { GameIcon } from "../../components/GameIcon.tsx";
import { ItemList } from "../../components/ItemChip.tsx";
import { itemsById } from "../../data/index.ts";
import { luckData } from "../../data/luck.ts";
import type { Item } from "../../data/schema.ts";
import { useAppState } from "../../db/AppState.tsx";
import { setTodayLuck } from "../../db/actions.ts";
import { toIndex } from "../../lib/calendar.ts";
import { LUCK_CHOICES, LUCK_LABEL, luckTips, luckToday } from "../../lib/luck.ts";
import { isAreaVisible, isItemVisible } from "../../lib/spoilers.ts";

const levelById = new Map(luckData.levels.map((l) => [l.id, l]));

/** Sorte do dia: toque na previsão do Vidente e veja o que fazer. */
export function LuckCard() {
  const { farm, players, activePlayer, spoilers } = useAppState();
  const today = toIndex(farm.date);
  const mine = luckToday(activePlayer?.luck, today);
  const level = mine ? levelById.get(mine) : undefined;
  const tips = mine ? luckTips(mine, (a) => isAreaVisible(spoilers, a)) : [];
  const foods = luckData.foods.map((id) => itemsById.get(id)).filter((i): i is Item => !!i && isItemVisible(spoilers, i));
  const others = players.filter((p) => p.id !== activePlayer?.id && luckToday(p.luck, today));
  return (
    <Card title={`Sorte do dia${players.length > 1 && activePlayer ? ` · ${activePlayer.name}` : ""} (Vidente da TV)`}>
      <div role="radiogroup" aria-label="Sorte do dia" className="flex flex-wrap gap-2">
        {LUCK_CHOICES.map((c) => {
          const on = mine === c;
          const img = levelById.get(c)?.images.at(-1) ?? null;
          return (
            <button
              key={c}
              type="button"
              role="radio"
              aria-checked={on}
              onClick={() => void setTodayLuck(farm.id, activePlayer?.id ?? null, on ? null : c)}
              className={`flex min-h-12 items-center gap-1.5 rounded-xl px-3 font-semibold ring-1 transition active:scale-95 ${
                on ? "bg-leaf text-cream ring-leaf" : "bg-cream text-soil ring-soil/15"
              }`}
            >
              <GameIcon src={img} size={24} />
              {LUCK_LABEL[c]}
            </button>
          );
        })}
      </div>
      {!mine && <p className="mt-2 text-sm text-soil-light">Ligue a TV e escolha o Vidente; toque aqui no que ele disser.</p>}
      {level && (
        <div className="mt-3 space-y-2" data-testid="luck-today">
          <blockquote className="border-l-4 border-wheat pl-3 text-sm italic text-soil">“{level.messagePt ?? level.messageEn}”</blockquote>
          <ul className="list-disc space-y-1 pl-5 text-soil">
            {tips.map((t) => (
              <li key={t.id}>{t.text}</li>
            ))}
          </ul>
        </div>
      )}
      {others.length > 0 && (
        <p className="mt-2 text-sm text-soil">
          {others.map((p) => `${p.name}: ${LUCK_LABEL[luckToday(p.luck, today)!].toLowerCase()}`).join(" · ")}.{" "}
          <span className="text-soil-light">No co-op, cada um tem a sua sorte e o jogo usa a média dos jogadores.</span>
        </p>
      )}
      {foods.length > 0 && (
        <div className="mt-3">
          <p className="mb-1 text-sm font-semibold text-soil">Comidas e bebidas com sorte</p>
          <ItemList items={foods} />
        </div>
      )}
      <details className="mt-3 text-sm text-soil">
        <summary className="min-h-10 cursor-pointer py-2 font-semibold text-leaf">O que a sorte afeta</summary>
        <ul className="list-disc space-y-1 pl-5">
          {luckData.effectsPt.map((e) => (
            <li key={e}>{e}</li>
          ))}
        </ul>
        <p className="mt-1 text-xs text-soil-light">Lista da Stardew Valley Wiki em português.</p>
      </details>
    </Card>
  );
}
