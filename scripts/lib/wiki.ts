/**
 * Acesso à API do MediaWiki da Stardew Valley Wiki, com cache em disco.
 *
 * Usa curl em vez de fetch: o Cloudflare da wiki bloqueia o fetch do Node,
 * e o curl vem instalado no macOS, Linux e Windows 10+.
 */
import { execFile } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { promisify } from "node:util";

const run = promisify(execFile);
const CACHE_DIR = join(import.meta.dirname, "..", "cache");
const USER_AGENT = "stardew-companion-data-script/0.2 (personal, non-commercial)";

export type Wiki = "en" | "pt";
const API: Record<Wiki, string> = {
  en: "https://stardewvalleywiki.com/mediawiki/api.php",
  pt: "https://pt.stardewvalleywiki.com/mediawiki/api.php",
};

/** Ignora o cache (npm run data -- --refresh). */
const refresh = process.argv.includes("--refresh");

export async function api(wiki: Wiki, params: Record<string, string>): Promise<any> {
  const query = new URLSearchParams({ format: "json", formatversion: "2", ...params });
  // nome legível + hash da consulta inteira (cortar o nome fazia consultas longas dividirem o mesmo arquivo)
  const readable = query.toString().replace(/[^a-zA-Z0-9]+/g, "_").slice(0, 80);
  const key = `${wiki}_${readable}_${createHash("sha1").update(query.toString()).digest("hex").slice(0, 16)}`;
  const file = join(CACHE_DIR, `${key}.json`);
  if (!refresh) {
    try {
      return JSON.parse(await readFile(file, "utf8"));
    } catch {
      /* não está no cache */
    }
  }
  const { stdout } = await run("curl", ["-sS", "--fail", "--retry", "3", "-A", USER_AGENT, `${API[wiki]}?${query}`], {
    maxBuffer: 64 * 1024 * 1024,
  });
  const json = JSON.parse(stdout);
  if (json.error) throw new Error(`Wiki (${wiki}): ${json.error.info} — ${query}`);
  await mkdir(CACHE_DIR, { recursive: true });
  await writeFile(file, JSON.stringify(json));
  return json;
}

export async function wikitext(page: string, wiki: Wiki = "en"): Promise<string> {
  const json = await api(wiki, { action: "parse", prop: "wikitext", page, redirects: "1" });
  return json.parse.wikitext as string;
}

/**
 * Títulos das páginas em português (langlinks), até 50 títulos por chamada.
 * Ignora títulos que redirecionam para uma seção de outra página
 * ("Spring Foraging Bundle" -> "Bundles#..."): o langlink seria o da página inteira.
 */
export async function ptTitles(titles: string[]): Promise<Map<string, string>> {
  const result = new Map<string, string>();
  const unique = [...new Set(titles)].filter(Boolean).sort();
  for (let i = 0; i < unique.length; i += 50) {
    const batch = unique.slice(i, i + 50);
    const json = await api("en", {
      action: "query",
      prop: "langlinks",
      lllang: "pt",
      lllimit: "max",
      redirects: "1",
      titles: batch.join("|"),
    });
    const alias = new Map<string, string>();
    const toSection = new Set<string>();
    for (const r of [...(json.query.normalized ?? []), ...(json.query.redirects ?? [])]) {
      alias.set(r.from, r.to);
      if (r.tofragment) toSection.add(r.from);
    }
    const byTitle = new Map<string, string>();
    for (const p of json.query.pages) if (p.langlinks?.[0]) byTitle.set(p.title, p.langlinks[0].title);
    for (const t of batch) {
      let final = t;
      let skip = false;
      while (alias.has(final)) {
        if (toSection.has(final)) skip = true;
        final = alias.get(final)!;
      }
      const pt = byTitle.get(final);
      if (pt && !skip) result.set(t, pt);
    }
  }
  return result;
}
