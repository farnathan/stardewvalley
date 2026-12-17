/**
 * Pacotes do Centro Comunitário (conjunto padrão; da fazenda, ver coop.ts).
 *
 * Um pacote tem `slots` vagas. Quando tem mais itens do que vagas (ex.: Covo, 10 itens
 * para 5 vagas), qualquer combinação de itens que preencha as vagas conclui o pacote.
 * Pacotes do cofre são pagos em ouro: concluem com um toque.
 */
import type { Bundle, BundlesFile, Room } from "../data/schema.ts";

export interface BundleProgressLike {
  bundleId: string;
  /** Posições (índices em bundle.items) já entregues. */
  delivered: number[];
  /** Usado só nos pacotes do cofre (ouro). */
  paid?: boolean;
}

export interface BundleStatus {
  filled: number;
  slots: number;
  complete: boolean;
  /** Ainda dá para entregar mais itens (há vaga). */
  canDeliverMore: boolean;
}

export function bundleStatus(bundle: Bundle, progress: BundleProgressLike | undefined): BundleStatus {
  if (bundle.goldCost) {
    const paid = !!progress?.paid;
    return { filled: paid ? 1 : 0, slots: 1, complete: paid, canDeliverMore: !paid };
  }
  const valid = new Set((progress?.delivered ?? []).filter((i) => i >= 0 && i < bundle.items.length));
  const filled = Math.min(valid.size, bundle.slots);
  return { filled, slots: bundle.slots, complete: filled >= bundle.slots, canDeliverMore: filled < bundle.slots };
}

/**
 * Toque em um item: entrega se houver vaga; se já entregue, desfaz.
 * Com o pacote completo, itens ainda não entregues ficam bloqueados.
 */
export function toggleDelivered(bundle: Bundle, delivered: readonly number[], index: number): number[] {
  if (index < 0 || index >= bundle.items.length) return [...delivered];
  if (delivered.includes(index)) return delivered.filter((i) => i !== index);
  if (new Set(delivered).size >= bundle.slots) return [...delivered];
  return [...delivered, index].sort((a, b) => a - b);
}

/** "Concluir pacote": completa as vagas com os primeiros itens ainda não entregues. */
export function fillBundle(bundle: Bundle, delivered: readonly number[]): number[] {
  const out = new Set(delivered);
  for (let i = 0; i < bundle.items.length && out.size < bundle.slots; i++) out.add(i);
  return [...out].sort((a, b) => a - b);
}

export function roomStatus(room: Room, file: BundlesFile, progress: ReadonlyMap<string, BundleProgressLike>) {
  const bundles = room.bundleIds.map((id) => file.bundles.find((b) => b.id === id)!);
  const done = bundles.filter((b) => bundleStatus(b, progress.get(b.id)).complete).length;
  return { done, total: bundles.length, complete: done === bundles.length };
}

/** Salas do Centro Comunitário (sem o Mercado Joja abandonado). */
export function communityCenterComplete(file: BundlesFile, progress: ReadonlyMap<string, BundleProgressLike>): boolean {
  return file.rooms
    .filter((r) => r.id !== "abandoned-jojamart")
    .every((r) => roomStatus(r, file, progress).complete);
}

/** Itens que ainda faltam entregar em pacotes não concluídos (para não virarem presente). */
export function pendingBundleItems(file: BundlesFile, progress: ReadonlyMap<string, BundleProgressLike>): Set<string> {
  const out = new Set<string>();
  for (const b of file.bundles) {
    const p = progress.get(b.id);
    if (bundleStatus(b, p).complete) continue;
    const delivered = new Set(p?.delivered ?? []);
    b.items.forEach((bi, i) => !delivered.has(i) && out.add(bi.itemId));
  }
  return out;
}

export const QUALITY_LABEL: Record<number, string> = { 1: "prata", 2: "ouro", 4: "irídio" };

/** Item que ainda falta num pacote aberto (índice em bundle.items). */
export interface PendingEntry {
  bundle: Bundle;
  index: number;
  itemId: string;
}

/** Todas as vagas de itens que ainda dá para preencher, sala por sala. */
export function pendingEntries(file: BundlesFile, roomIds: readonly string[], progress: ReadonlyMap<string, BundleProgressLike>): PendingEntry[] {
  const out: PendingEntry[] = [];
  for (const room of file.rooms) {
    if (!roomIds.includes(room.id)) continue;
    for (const id of room.bundleIds) {
      const b = file.bundles.find((x) => x.id === id);
      if (!b || b.goldCost) continue;
      const p = progress.get(b.id);
      if (bundleStatus(b, p).complete) continue;
      const delivered = new Set(p?.delivered ?? []);
      b.items.forEach((bi, index) => !delivered.has(index) && out.push({ bundle: b, index, itemId: bi.itemId }));
    }
  }
  return out;
}
