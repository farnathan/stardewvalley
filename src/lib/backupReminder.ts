/**
 * Lembrete de backup. O progresso fica só no navegador; este arquivo decide quando lembrar.
 *
 * Os horários ficam no localStorage (relógio real, não o do jogo):
 * - última marcação feita (qualquer mudança de progresso);
 * - primeira marcação desde o último backup;
 * - último backup salvo (arquivo ou link);
 * - "lembrar depois" (adiamento).
 */
export const REMIND_AFTER_DAYS = 7;
export const SNOOZE_DAYS = 3;
const DAY = 24 * 60 * 60 * 1000;

const KEYS = {
  lastChange: "sc:lastChangeAt",
  firstChange: "sc:firstChangeSinceBackupAt",
  lastBackup: "sc:lastBackupAt",
  snoozedUntil: "sc:backupSnoozedUntil",
} as const;

export interface ReminderState {
  lastChangeAt: number | null;
  /** Primeira marcação feita depois do último backup (ou desde sempre). */
  firstChangeSinceBackupAt: number | null;
  lastBackupAt: number | null;
  snoozedUntil: number | null;
}

/**
 * Lembra quando há marcações ainda sem backup e a mais antiga delas tem
 * REMIND_AFTER_DAYS dias ou mais, a não ser que o lembrete esteja adiado.
 */
export function shouldRemind(s: ReminderState, now: number): boolean {
  if (s.snoozedUntil && now < s.snoozedUntil) return false;
  if (!s.lastChangeAt || !s.firstChangeSinceBackupAt) return false;
  if (s.lastBackupAt && s.lastBackupAt >= s.lastChangeAt) return false;
  return now - s.firstChangeSinceBackupAt >= REMIND_AFTER_DAYS * DAY;
}

/** Dias inteiros desde um horário (para "último backup há 9 dias"). */
export function daysSince(t: number, now: number): number {
  return Math.floor((now - t) / DAY);
}

type Storage = Pick<globalThis.Storage, "getItem" | "setItem" | "removeItem">;

function read(storage: Storage, key: string): number | null {
  const v = Number(storage.getItem(key));
  return Number.isFinite(v) && v > 0 ? v : null;
}

export function readReminderState(storage: Storage): ReminderState {
  return {
    lastChangeAt: read(storage, KEYS.lastChange),
    firstChangeSinceBackupAt: read(storage, KEYS.firstChange),
    lastBackupAt: read(storage, KEYS.lastBackup),
    snoozedUntil: read(storage, KEYS.snoozedUntil),
  };
}

/** Chamado a cada mudança de progresso. */
export function recordChange(storage: Storage, now: number): void {
  storage.setItem(KEYS.lastChange, String(now));
  if (!read(storage, KEYS.firstChange)) storage.setItem(KEYS.firstChange, String(now));
}

/** Chamado quando um backup foi salvo (arquivo, compartilhamento ou link). */
export function recordBackup(storage: Storage, now: number): void {
  storage.setItem(KEYS.lastBackup, String(now));
  storage.removeItem(KEYS.firstChange);
  storage.removeItem(KEYS.snoozedUntil);
}

export function snooze(storage: Storage, now: number): void {
  storage.setItem(KEYS.snoozedUntil, String(now + SNOOZE_DAYS * DAY));
}
