/**
 * Sorte do dia (Vidente da TV). É de cada jogador: na wiki (Multiplayer, "Luck"), cada jogador
 * tem a sua sorte diária e o jogo usa a média dos jogadores nas contas.
 *
 * O site guarda a previsão marcada junto com o dia (toIndex); em outro dia ela não vale mais.
 * As dicas abaixo são orientação do site, tiradas da lista "Daily Luck Effects" da wiki
 * (minas, pesca, peneira, cassino) e do que não está nela (fazenda, presentes, culinária).
 */
import type { LuckId } from "../data/schema.ts";

/** As 5 previsões que dá para tocar ("absolutamente neutra" mostra a mesma imagem da neutra). */
export const LUCK_CHOICES = ["veryGood", "good", "neutral", "bad", "veryBad"] as const satisfies readonly LuckId[];
export type LuckChoice = (typeof LUCK_CHOICES)[number];

export const LUCK_LABEL: Record<LuckChoice, string> = {
  veryGood: "Muito boa",
  good: "Boa",
  neutral: "Neutra",
  bad: "Ruim",
  veryBad: "Muito ruim",
};

export interface LuckMark {
  /** Dia do jogo (toIndex) em que a previsão foi vista. */
  day: number;
  level: LuckChoice;
}

/** Previsão marcada para hoje, ou null se a marcação é de outro dia. */
export function luckToday(mark: LuckMark | null | undefined, today: number): LuckChoice | null {
  return mark && mark.day === today ? mark.level : null;
}

export interface LuckTip {
  id: string;
  text: string;
  /** Só aparece com a área liberada (decidido em spoilers.ts por quem mostra). */
  area?: "mines" | "skullCavern";
}

const GOOD: LuckTip[] = [
  { id: "mines", area: "mines", text: "Dia de descer nas Minas: mais escadas ao quebrar pedras, mais geodos, carvão, caixas e nós de gemas." },
  { id: "skull", area: "skullCavern", text: "Bom dia para a Caverna da Caveira: mais escadas e mais chance de sala de tesouro." },
  { id: "fish", text: "Pescando, aparecem mais baús de tesouro." },
  { id: "pan", text: "A peneira rende mais minério e às vezes um segundo item." },
  { id: "food", text: "Uma comida com sorte soma com a sorte do dia." },
];

const BAD: LuckTip[] = [
  { id: "farm", text: "Bom dia para a fazenda, presentes, cozinhar e fabricar: nada disso depende da sorte." },
  { id: "mines", area: "mines", text: "Se for às Minas, fique em andares conhecidos: aparecem menos escadas e, se desmaiar, perde mais ouro e itens." },
  { id: "skull", area: "skullCavern", text: "Melhor deixar a Caverna da Caveira para outro dia." },
  { id: "food", text: "Se precisar minerar, coma algo com sorte antes." },
];

export const LUCK_TIPS: Record<LuckChoice, LuckTip[]> = {
  veryGood: GOOD,
  good: GOOD.filter((t) => t.id !== "skull").concat({ id: "skull", area: "skullCavern", text: "Dá para tentar a Caverna da Caveira; com comida com sorte, melhor ainda." }),
  neutral: [
    { id: "plan", text: "Dia comum: siga o plano. Se for minerar ou pescar, uma comida com sorte ajuda." },
    { id: "farm", text: "Fazenda, presentes e culinária não dependem da sorte." },
  ],
  bad: BAD.filter((t) => t.id !== "skull"),
  veryBad: BAD,
};

/** Dicas da previsão, sem as de áreas que ainda não podem aparecer. */
export function luckTips(level: LuckChoice, areaVisible: (a: "mines" | "skullCavern") => boolean): LuckTip[] {
  return LUCK_TIPS[level].filter((t) => !t.area || areaVisible(t.area));
}
