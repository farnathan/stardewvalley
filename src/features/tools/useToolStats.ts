import { setStat } from "../../db/actions.ts";
import { useAppState } from "../../db/AppState.tsx";

/** Contadores do jogador ativo (ferramentas são de cada jogador) e gravação neles. */
export function useToolStats() {
  const { farm, activePlayer, quantities } = useAppState();
  const stat = (key: string) => quantities.get(`playerStat|${key}`) ?? 0;
  const set = (key: string, v: number) => (activePlayer ? setStat(farm.id, activePlayer.id, "playerStat", key, v) : Promise.resolve());
  return { stat, set, activePlayer };
}
