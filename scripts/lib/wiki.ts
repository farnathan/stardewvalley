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

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
/** Intervalo mínimo entre pedidos à wiki (o Cloudflare bloqueia rajadas). */
const MIN_INTERVAL_MS = 300;
/** Esperas antes de tentar de novo quando a wiki responde 403, 429 ou 5xx. */
const BACKOFF_MS = [5_000, 20_000, 60_000];
let lastRequest = 0;

/** Erro de pedido bloqueado pela wiki (403 do Cloudflare). */
export class BlockedError extends Error {}

async function fetchPolitely(url: string, retryBlocked = true): Promise<string> {
  for (let attempt = 0; ; attempt++) {
    const wait = lastRequest + MIN_INTERVAL_MS - Date.now();
    if (wait > 0) await sleep(wait);
    lastRequest = Date.now();
    try {
      // -w: código HTTP na última linha, para saber se vale tentar de novo
      const { stdout } = await run("curl", ["-sS", "-A", USER_AGENT, "-w", "\\n%{http_code}", url], { maxBuffer: 64 * 1024 * 1024 });
      const cut = stdout.lastIndexOf("\n");
      const status = Number(stdout.slice(cut + 1));
      const body = stdout.slice(0, cut);
      if (status >= 200 && status < 300) return body;
      if (status === 403 && !retryBlocked) throw new BlockedError(`Wiki bloqueou o pedido (403): ${url}`);
      const retryable = status === 403 || status === 429 || status >= 500;
      if (!retryable || attempt >= BACKOFF_MS.length) throw new Error(`Wiki respondeu ${status}: ${url}`);
      console.warn(`  wiki respondeu ${status}; tentando de novo em ${BACKOFF_MS[attempt] / 1000}s…`);
      await sleep(BACKOFF_MS[attempt]);
    } catch (e) {
      if (e instanceof BlockedError || (e instanceof Error && e.message.startsWith("Wiki respondeu"))) throw e;
      if (attempt >= BACKOFF_MS.length) throw e;
      await sleep(BACKOFF_MS[attempt]);
    }
  }
}

/** Ignora o cache (npm run data -- --refresh). */
const refresh = process.argv.includes("--refresh");

export async function api(wiki: Wiki, params: Record<string, string>, opts: { retryBlocked?: boolean } = {}): Promise<any> {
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
  const stdout = await fetchPolitely(`${API[wiki]}?${query}`, opts.retryBlocked ?? true);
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

/**
 * Endereço de cada imagem ("Parsnip.png" -> https://stardewvalleywiki.com/mediawiki/images/...),
 * 50 por chamada. Só entram as imagens que existem na wiki.
 */
export async function imageUrls(files: string[], blocked: string[] = []): Promise<Map<string, string>> {
  const out = new Map<string, string>();
  const unique = [...new Set(files.filter(Boolean))].sort();

  async function lookup(batch: string[]): Promise<void> {
    let json: any;
    try {
      json = await api(
        "en",
        { action: "query", prop: "imageinfo", iiprop: "url", redirects: "1", titles: batch.map((f) => `File:${f}`).join("|") },
        { retryBlocked: false },
      );
    } catch (e) {
      if (!(e instanceof BlockedError)) throw e;
      // o filtro do Cloudflare bloqueia alguns títulos (ex.: "Specialty Fish Bundle"): divide até achar
      if (batch.length === 1) {
        // não deu para consultar: monta o endereço pela regra do MediaWiki (md5 do nome)
        // e confere se a imagem existe
        const url = hashedImageUrl(batch[0]);
        if (await imageExists(url)) out.set(batch[0], url);
        else blocked.push(batch[0]);
        return;
      }
      const mid = Math.ceil(batch.length / 2);
      await lookup(batch.slice(0, mid));
      await lookup(batch.slice(mid));
      return;
    }
    const alias = new Map<string, string>();
    for (const r of [...(json.query.normalized ?? []), ...(json.query.redirects ?? [])]) alias.set(r.from, r.to);
    const byTitle = new Map<string, string>();
    for (const p of json.query.pages) if (!p.missing && p.imageinfo?.[0]?.url) byTitle.set(p.title, p.imageinfo[0].url);
    for (const f of batch) {
      let t = `File:${f}`;
      for (let n = 0; alias.has(t) && n < 5; n++) t = alias.get(t)!;
      const url = byTitle.get(t);
      if (url) out.set(f, url);
    }
  }

  for (let i = 0; i < unique.length; i += 50) await lookup(unique.slice(i, i + 50));
  return out;
}

/** Endereço de um arquivo no MediaWiki: /images/en/<md5[0]>/<md5[0..1]>/<Nome_do_arquivo>. */
export function hashedImageUrl(file: string): string {
  const name = file.replace(/ /g, "_");
  const h = createHash("md5").update(name).digest("hex");
  return `https://stardewvalleywiki.com/mediawiki/images/en/${h[0]}/${h.slice(0, 2)}/${encodeURIComponent(name)}`;
}

async function imageExists(url: string): Promise<boolean> {
  try {
    const { stdout } = await run("curl", ["-sS", "-o", "/dev/null", "-I", "-w", "%{http_code}", "-A", USER_AGENT, url]);
    return stdout.trim() === "200";
  } catch {
    return false;
  }
}
