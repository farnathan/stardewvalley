/** Salva o backup como arquivo: folha de compartilhar no celular, download no computador. */
import { recordBackup } from "../lib/backupReminder.ts";
import type { CompanionDB } from "./db.ts";

export type SaveResult = "shared" | "downloaded" | "cancelled";

export async function saveBackupFile(farmName: string, db?: CompanionDB): Promise<{ result: SaveResult; fileName: string }> {
  // carregado só na hora (traz o zod, que não precisa pesar na abertura do site)
  const { backupFileName, exportBackup } = await import("./backup.ts");
  const backup = await exportBackup(db);
  const fileName = backupFileName(farmName);
  const file = new File([JSON.stringify(backup, null, 2)], fileName, { type: "application/json" });
  if (navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file], title: "Backup do Stardew Companion" });
      markBackupDone();
      return { result: "shared", fileName };
    } catch (e) {
      if ((e as DOMException).name === "AbortError") return { result: "cancelled", fileName };
    }
  }
  const url = URL.createObjectURL(file);
  const a = document.createElement("a");
  a.href = url;
  a.download = fileName;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
  markBackupDone();
  return { result: "downloaded", fileName };
}

/** Registra que há um backup do estado atual (arquivo, link ou restauração). */
export function markBackupDone() {
  try {
    recordBackup(localStorage, Date.now());
    window.dispatchEvent(new Event("sc:backup"));
  } catch {
    /* sem localStorage */
  }
}
