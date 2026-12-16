/**
 * Levar o backup para outro aparelho por link ou QR code.
 *
 * O backup vai comprimido (deflate) e em base64url no fragmento da URL (#backup=...).
 * O fragmento não é enviado ao servidor: o progresso não passa por nenhum site.
 */
export const LINK_PREFIX = "#backup=";

/** Limite prático de um QR code (versão 40, correção L, modo byte). */
export const QR_MAX_BYTES = 2953;

function toBase64Url(bytes: Uint8Array): string {
  let bin = "";
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function fromBase64Url(s: string): Uint8Array {
  const b64 = s.replace(/-/g, "+").replace(/_/g, "/") + "===".slice((s.length + 3) % 4);
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

async function pipe(data: Uint8Array, stream: CompressionStream | DecompressionStream): Promise<Uint8Array> {
  const out = new Response(new Blob([data as BlobPart]).stream().pipeThrough(stream));
  return new Uint8Array(await out.arrayBuffer());
}

/** JSON do backup -> texto curto para a URL. */
export async function encodeForLink(json: string): Promise<string> {
  return toBase64Url(await pipe(new TextEncoder().encode(json), new CompressionStream("deflate-raw")));
}

/** Texto da URL -> JSON do backup. Lança erro se o texto estiver corrompido. */
export async function decodeFromLink(encoded: string): Promise<string> {
  return new TextDecoder().decode(await pipe(fromBase64Url(encoded), new DecompressionStream("deflate-raw")));
}

/** Link completo para a tela de Configurações com o backup no fragmento. */
export function backupLink(encoded: string, origin: string, basePath: string): string {
  return `${origin}${basePath.replace(/\/?$/, "/")}config${LINK_PREFIX}${encoded}`;
}

/** Lê o backup de um fragmento "#backup=...", ou null. */
export function encodedFromHash(hash: string): string | null {
  return hash.startsWith(LINK_PREFIX) ? hash.slice(LINK_PREFIX.length) : null;
}
