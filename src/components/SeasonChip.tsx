import type { Season } from "../data/schema.ts";

export const SEASON_LABEL: Record<Season, string> = {
  spring: "Primavera",
  summer: "Verão",
  fall: "Outono",
  winter: "Inverno",
};

const STYLE: Record<Season, string> = {
  spring: "bg-spring-soft text-spring border-spring",
  summer: "bg-summer-soft text-[#8a6a00] border-summer",
  fall: "bg-fall-soft text-fall border-fall",
  winter: "bg-winter-soft text-winter border-winter",
};

/** Chip de estação com a cor fixa de cada estação. */
export function SeasonChip({ season, children }: { season: Season; children?: React.ReactNode }) {
  return (
    <span className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-sm font-semibold ${STYLE[season]}`}>
      {children ?? SEASON_LABEL[season]}
    </span>
  );
}
