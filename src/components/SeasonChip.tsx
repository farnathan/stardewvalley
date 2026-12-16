import type { Season } from "../data/schema.ts";
import { SEASON_LABEL } from "../lib/calendar.ts";

const STYLE: Record<Season, string> = {
  spring: "bg-spring-soft text-spring border-spring",
  summer: "bg-summer-soft text-[#7a5d00] border-summer",
  fall: "bg-fall-soft text-fall border-fall",
  winter: "bg-winter-soft text-winter border-winter",
};

export const SEASON_TEXT: Record<Season, string> = {
  spring: "text-spring",
  summer: "text-[#7a5d00]",
  fall: "text-fall",
  winter: "text-winter",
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
