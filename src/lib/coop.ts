/**
 * Co-op: o que é da fazenda (compartilhado) e o que é de cada jogador.
 * Única fonte dessa regra no site.
 *
 * Conferido na wiki (página Multiplayer, "Gameplay" e "Quests and progress"):
 * - da fazenda: pacotes do Centro Comunitário, museu e progresso das minas (áreas liberadas);
 * - de cada jogador: relacionamentos com aldeões e receitas.
 * Data e clima são da fazenda porque o dia passa para todos juntos.
 * Peixes e itens enviados não aparecem nessa página; seguem o docs/PROJETO.md (por jogador).
 */
export type Scope = "farm" | "player";

export const SCOPES = {
  date: "farm",
  weather: "farm",
  unlockedAreas: "farm",
  bundles: "farm",
  notes: "farm",
  /** Plantios registrados (colheitas). */
  plantings: "farm",
  /** Áreas salvas no Guia de layout. */
  layoutAreas: "farm",
  /** Árvores frutíferas plantadas. */
  fruitTrees: "farm",
  museum: "farm",
  friendships: "player",
  fish: "player",
  shipped: "player",
  recipes: "player",
  /** Obeliscos, Relógio Dourado e Nozes Douradas (contadores da fazenda). */
  farmStats: "farm",
  /** Níveis de habilidade, Frutas-estrela e Herói Matador de Monstros. */
  playerStats: "player",
  /** Sorte do dia (Vidente da TV): cada jogador tem a sua (wiki, Multiplayer, "Luck"). */
  luck: "player",
} as const satisfies Record<string, Scope>;

export type Tracked = keyof typeof SCOPES;

export function scopeOf(kind: Tracked): Scope {
  return SCOPES[kind];
}

export const MAX_PLAYERS = 8;

/** Cores para distinguir os jogadores no seletor. */
export const PLAYER_COLORS = ["#3d7fb6", "#b5446e", "#c8642b", "#4f9d48", "#7b5ea7", "#d9a400", "#2a9d8f", "#5b3a24"];

/**
 * Dono de uma marcação: null para o que é da fazenda, o jogador ativo para o que é
 * de cada jogador. Toda escrita de progresso passa por aqui.
 */
export function progressOwner(kind: Tracked, activePlayerId: number | null): number | null {
  if (scopeOf(kind) === "farm") return null;
  if (activePlayerId == null) throw new Error(`"${kind}" é por jogador e não há jogador ativo`);
  return activePlayerId;
}

/** Quem vê uma marcação: as da fazenda valem para todos; as de jogador, só para o dono. */
export function isVisibleTo(kind: Tracked, ownerPlayerId: number | null, viewerPlayerId: number | null): boolean {
  return scopeOf(kind) === "farm" || ownerPlayerId === viewerPlayerId;
}
