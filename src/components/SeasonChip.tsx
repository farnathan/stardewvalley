import type { Season } from "../data/schema.ts";
import { SEASON_LABEL } from "../lib/calendar.ts";

const STYLE: Record<Season, string> = {
  spring: "bg-spring-soft text-spring-ink border-spring",
  summer: "bg-summer-soft text-summer-ink border-summer",
  fall: "bg-fall-soft text-fall-ink border-fall",
  winter: "bg-winter-soft text-winter-ink border-winter",
};

/** Texto na cor da estação (tom escuro no tema claro, claro no escuro: sempre legível). */
export const SEASON_TEXT: Record<Season, string> = {
  spring: "text-spring-ink",
  summer: "text-summer-ink",
  fall: "text-fall-ink",
  winter: "text-winter-ink",
};

/** Aba de estação selecionada: fundo no tom forte da estação e texto em contraste. */
export const SEASON_TAB: Record<Season, string> = {
  spring: "bg-spring-ink text-cream",
  summer: "bg-summer-ink text-cream",
  fall: "bg-fall-ink text-cream",
  winter: "bg-winter-ink text-cream",
};

export const SEASON_BG: Record<Season, string> = {
  spring: "bg-spring",
  summer: "bg-summer",
  fall: "bg-fall",
  winter: "bg-winter",
};

/** Chip de estação com a cor fixa de cada estação. */
export function SeasonChip({ season, children }: { season: Season; children?: React.ReactNode }) {
  return (
    <span
      className={`inline-flex items-center gap-1 whitespace-nowrap rounded-full border px-2.5 py-0.5 text-sm font-semibold ${STYLE[season]}`}
    >
      {children ?? SEASON_LABEL[season]}
    </span>
  );
}
