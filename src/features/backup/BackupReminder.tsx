import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { saveBackupFile } from "../../db/backupFile.ts";
import { useAppState } from "../../db/AppState.tsx";
import { daysSince, readReminderState, shouldRemind, snooze } from "../../lib/backupReminder.ts";
import { isInstalledApp, persistentStorageStatus } from "../../lib/storage.ts";

/** Estado do lembrete; relê quando um backup é salvo (evento "sc:backup"). */
function useReminderState() {
  const [, setTick] = useState(0);
  useEffect(() => {
    const refresh = () => setTick((t) => t + 1);
    window.addEventListener("sc:backup", refresh);
    return () => window.removeEventListener("sc:backup", refresh);
  }, []);
  try {
    return { state: readReminderState(localStorage), refresh: () => setTick((t) => t + 1) };
  } catch {
    return null;
  }
}

/** Cartão no Hoje quando há marcações sem backup há uma semana ou mais. */
export function BackupReminder() {
  const { farm } = useAppState();
  const r = useReminderState();
  const now = Date.now();
  if (!r || !shouldRemind(r.state, now)) return null;
  const text = r.state.lastBackupAt
    ? `Último backup há ${daysSince(r.state.lastBackupAt, now)} dias, e você marcou coisas depois.`
    : "Você ainda não salvou nenhum backup do progresso.";
  return (
    <section role="status" aria-label="Lembrete de backup" className="rounded-2xl bg-wheat/40 p-4 ring-1 ring-wheat">
      <p className="font-bold text-bark">Hora de salvar um backup</p>
      <p className="mt-1 text-sm text-soil">{text} O progresso fica só neste navegador.</p>
      <div className="mt-3 flex gap-2">
        <button type="button" className="min-h-11 flex-1 rounded-xl bg-leaf px-3 font-semibold text-cream" onClick={() => void saveBackupFile(farm.name)}>
          Salvar backup
        </button>
        <button
          type="button"
          className="min-h-11 flex-1 rounded-xl bg-cream px-3 font-semibold text-soil ring-1 ring-soil/20"
          onClick={() => {
            snooze(localStorage, Date.now());
            r.refresh();
          }}
        >
          Lembrar depois
        </button>
      </div>
      <Link to="/config" className="mt-2 inline-block text-xs font-semibold text-leaf underline">
        Outras opções (link, QR code)
      </Link>
    </section>
  );
}

/** Situação da proteção do progresso, para a tela de Configurações. */
export function ProtectionStatus() {
  const r = useReminderState();
  const [persist, setPersist] = useState<string | null>(null);
  useEffect(() => {
    void persistentStorageStatus().then((s) =>
      setPersist(
        s === "granted"
          ? "Armazenamento permanente: concedido. O navegador não apaga o progresso sozinho."
          : isInstalledApp()
            ? "Armazenamento permanente: não concedido pelo navegador. Salve backups com frequência."
            : "Armazenamento permanente: não concedido. Instale o site como app (Adicionar à Tela de Início) para o navegador não apagar o progresso por falta de uso.",
      ),
    );
  }, []);
  const last = r?.state.lastBackupAt
    ? `Último backup: ${new Date(r.state.lastBackupAt).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" })}`
    : "Nenhum backup salvo ainda neste aparelho.";
  return (
    <div className="mb-3 space-y-1 rounded-xl bg-cream p-3 text-xs text-soil ring-1 ring-soil/10" data-testid="protection-status">
      <p className="font-semibold">{last}</p>
      {persist && <p>{persist}</p>}
    </div>
  );
}
