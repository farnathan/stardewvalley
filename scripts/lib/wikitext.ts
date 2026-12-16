/** Funções pequenas para ler wikitext do MediaWiki. */

/** Campos de um {{Infobox ...}}. */
export function infobox(text: string): Record<string, string> {
  // "{{Infobox ...}}" ou, nas páginas de pratos, "{{{{{1|Infobox cooking}}}"
  const m = /\{\{(?:\{\{\{1\|)?Infobox/.exec(text);
  if (!m) return {};
  const start = m.index;
  const end = text.indexOf("\n}}", start);
  const fields: Record<string, string> = {};
  for (const line of text.slice(start, end).split("\n")) {
    const m = line.match(/^\|\s*([\w ]+?)\s*=\s*(.*)$/);
    if (m) fields[m[1]] = m[2].trim();
  }
  return fields;
}

/** Remove marcação: "[[The Beach|Ocean]]" -> "Ocean", "{{Name|Leek}}" -> "Leek". */
export function plain(s: string): string {
  return s
    .replace(/<ref[^>]*\/>|<ref[^>]*>[\s\S]*?<\/ref>/g, "")
    .replace(/\[\[File:[^\]]*\]\]/g, "")
    .replace(/\[\[(?:[^\]|]*\|)?([^\]]*)\]\]/g, "$1")
    .replace(/\{\{(?:Name|Season)\|([^|}]+)[^}]*\}\}/gi, "$1")
    .replace(/\{\{Price\|([\d,]+)\}\}/gi, "$1g")
    .replace(/\{\{[^}]*\}\}/g, "")
    .replace(/'{2,}/g, "")
    .replace(/<br\s*\/?>/gi, " ")
    .replace(/<[^>]+>/g, "")
    .replace(/&nbsp;|&#160;/g, " ")
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
    .replace(/\s+/g, " ")
    .trim();
}

/** Corpo de uma seção (até o próximo título do mesmo nível ou maior). */
export function section(text: string, heading: RegExp): string {
  const m = heading.exec(text);
  if (!m) return "";
  const level = m[0].match(/^=+/)![0].length;
  const rest = text.slice(m.index + m[0].length);
  const next = rest.search(new RegExp(`\\n={1,${level}}[^=]`));
  return next === -1 ? rest : rest.slice(0, next);
}

/** Lista as seções de um nível: [{ title, body }]. */
export function sections(text: string, level: number): { title: string; body: string }[] {
  const eq = "=".repeat(level);
  const re = new RegExp(`^${eq}([^=].*?)${eq}\\s*$`, "gm");
  const marks = [...text.matchAll(re)];
  return marks.map((m, i) => ({
    title: m[1].trim(),
    body: text.slice(m.index! + m[0].length, i + 1 < marks.length ? marks[i + 1].index : undefined),
  }));
}

export interface WikiTable {
  /** Linha de cabeçalho com atributos, ex.: '!id="Spring Foraging Bundle" ...' */
  header: string;
  rows: string[][];
  /** Texto bruto da tabela, de "{|" a "|}". */
  raw: string;
  start: number;
  end: number;
}

/** Separa "style="x" | conteúdo" em conteúdo, sem cortar dentro de [[ ]] ou {{ }}. */
function cellContent(cell: string): string {
  let depth = 0;
  for (let i = 0; i < cell.length; i++) {
    const two = cell.slice(i, i + 2);
    if (two === "[[" || two === "{{") (depth++, i++);
    else if (two === "]]" || two === "}}") (depth--, i++);
    else if (cell[i] === "|" && depth === 0) {
      const attrs = cell.slice(0, i);
      return /=/.test(attrs) ? cell.slice(i + 1) : cell;
    }
  }
  return cell;
}

/** Lê a tabela que começa em `start` (posição de "{|"), com tabelas aninhadas dentro das células. */
export function parseTable(text: string, start: number): WikiTable {
  const lines = text.slice(start).split("\n");
  const rows: string[][] = [];
  let row: string[] | null = null;
  let depth = 0;
  let header = "";
  let length = 0;
  for (const line of lines) {
    length += line.length + 1;
    const t = line.trimStart();
    if (t.startsWith("{|")) {
      depth++;
      if (depth === 1) continue;
    }
    if (depth === 1 && t.startsWith("|}")) break;
    if (depth > 1) {
      if (t.startsWith("|}")) depth--;
      if (row) row[row.length - 1] += "\n" + line;
      continue;
    }
    if (t.startsWith("|-")) {
      row = [];
      rows.push(row);
    } else if (t.startsWith("|") || t.startsWith("!")) {
      if (!row) {
        row = [];
        rows.push(row);
      }
      if (t.startsWith("!") && !header) header = t;
      const parts = t.slice(1).split(/\|\||!!/);
      // "||[[File:x]]" no começo da linha (erro comum na wiki) vira uma célula só
      for (const p of parts) row.push(cellContent(p).trim().replace(/^\|(?=\[\[|\{\{)/, ""));
    } else if (row && row.length) {
      row[row.length - 1] += "\n" + line;
    }
  }
  const end = start + length;
  return { header, rows: rows.filter((r) => r.length), raw: text.slice(start, end), start, end };
}

/** Todas as tabelas de primeiro nível de um texto. */
export function tables(text: string): WikiTable[] {
  const out: WikiTable[] = [];
  let i = 0;
  while ((i = text.indexOf("{|", i)) !== -1) {
    if (i > 0 && text[i - 1] !== "\n") {
      i += 2;
      continue;
    }
    const t = parseTable(text, i);
    out.push(t);
    i = t.end;
  }
  return out;
}

/** Todas as tabelas, inclusive as aninhadas dentro de outras (tabelas de layout). */
export function allTables(text: string): WikiTable[] {
  const out: WikiTable[] = [];
  for (const m of text.matchAll(/(^|\n)\s*\{\|/g)) out.push(parseTable(text, m.index! + m[1].length));
  return out;
}

/** "6:10am" -> 610, "2pm" -> 1400, "2am" -> 2600 quando depois da meia-noite (fim de festival). */
export function to24h(t: string, afterMidnight = false): number | null {
  const m = t.trim().match(/^(\d{1,2})(?::(\d\d))?\s*([ap])\.?m\.?$/i);
  if (!m) return null;
  let h = Number(m[1]) % 12;
  if (m[3].toLowerCase() === "p") h += 12;
  if (afterMidnight && h < 6) h += 24;
  return h * 100 + Number(m[2] ?? 0);
}

export const SEASONS = ["spring", "summer", "fall", "winter"] as const;
export type Season = (typeof SEASONS)[number];
export function season(s: string): Season | null {
  const v = s.trim().toLowerCase();
  return (SEASONS as readonly string[]).includes(v) ? (v as Season) : null;
}

export function slug(s: string): string {
  return s
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/['’]s\b/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}
