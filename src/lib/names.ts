/**
 * Correções de nome feitas pelo usuário no site (ex.: itens sem nome em português na wiki).
 * Ficam no progresso (Dexie, tabela nameFixes) e são aplicadas só na hora de mostrar:
 * os dados do jogo continuam iguais.
 */
let fixes: ReadonlyMap<string, string> = new Map();

export function setNameFixes(map: ReadonlyMap<string, string>) {
  fixes = map;
}

/** Nome para mostrar: correção do usuário, nome em português da wiki ou, por último, o inglês. */
export function displayName(x: { id?: string; key?: string; namePt: string | null; nameEn: string }): string {
  const key = x.id ?? x.key;
  return (key ? fixes.get(key) : undefined) ?? x.namePt ?? x.nameEn;
}

/** Correções no formato de scripts/overrides.json (itemNamesPt), para levar ao repositório. */
export function overridesSnippet(map: ReadonlyMap<string, string>): string {
  return JSON.stringify({ itemNamesPt: Object.fromEntries([...map].sort(([a], [b]) => a.localeCompare(b))) }, null, 2);
}
