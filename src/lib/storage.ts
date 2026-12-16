/**
 * Armazenamento permanente: pede ao navegador para não apagar o IndexedDB quando
 * faltar espaço ou o site ficar sem uso (o Safari apaga dados de sites não instalados
 * depois de uns 7 dias sem uso).
 */
export type PersistStatus = "granted" | "denied" | "unsupported";

type StorageManagerLike = Pick<StorageManager, "persist" | "persisted">;

export async function ensurePersistentStorage(storage: StorageManagerLike | undefined = globalThis.navigator?.storage): Promise<PersistStatus> {
  if (!storage?.persist || !storage.persisted) return "unsupported";
  try {
    if (await storage.persisted()) return "granted";
    return (await storage.persist()) ? "granted" : "denied";
  } catch {
    return "denied";
  }
}

/** O site está aberto como app instalado (tela inicial)? */
export function isInstalledApp(): boolean {
  const nav = globalThis.navigator as Navigator & { standalone?: boolean };
  return !!nav?.standalone || !!globalThis.matchMedia?.("(display-mode: standalone)").matches;
}

let status: Promise<PersistStatus> | null = null;

/** Pede uma vez por abertura e guarda o resultado. */
export function persistentStorageStatus(): Promise<PersistStatus> {
  status ??= ensurePersistentStorage();
  return status;
}
