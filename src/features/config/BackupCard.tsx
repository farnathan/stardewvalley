import { useEffect, useRef, useState } from "react";
import { Card } from "../../components/Card.tsx";
import { ConfirmDialog } from "../../components/ConfirmDialog.tsx";
import { QrCode, qrMatrix } from "../../components/QrCode.tsx";
import { useAppState } from "../../db/AppState.tsx";
import { exportBackup, parseBackup, restoreBackup, type Backup } from "../../db/backup.ts";
import { markBackupDone, saveBackupFile } from "../../db/backupFile.ts";
import { ProtectionStatus } from "../backup/BackupReminder.tsx";
import { backupLink, decodeFromLink, encodedFromHash, encodeForLink } from "../../lib/share.ts";

const button = "min-h-12 flex-1 rounded-xl px-4 font-semibold active:scale-95";

/** Backup e restauração do progresso em JSON (tudo o que fica no navegador). */
export function BackupCard() {
  const { farm } = useAppState();
  const fileRef = useRef<HTMLInputElement>(null);
  const [message, setMessage] = useState<{ tone: "ok" | "error"; text: string } | null>(null);
  const [link, setLink] = useState<{ url: string; qr: boolean[][] | null } | null>(null);
  const [incoming, setIncoming] = useState<Backup | null>(null);
  const [pendingRestore, setPendingRestore] = useState<{ backup: Backup; when: string; farms: string } | null>(null);

  // abriu um link de backup (#backup=...): mostra o que veio e pede confirmação
  useEffect(() => {
    const encoded = encodedFromHash(window.location.hash);
    if (!encoded) return;
    decodeFromLink(encoded)
      .then((json) => {
        const parsed = parseBackup(json);
        if (parsed.ok) setIncoming(parsed.backup);
        else setMessage({ tone: "error", text: `Link de backup inválido: ${parsed.error}` });
      })
      .catch(() => setMessage({ tone: "error", text: "Link de backup corrompido ou incompleto." }));
  }, []);

  function clearHash() {
    history.replaceState(null, "", window.location.pathname + window.location.search);
  }

  async function makeLink() {
    setMessage(null);
    const json = JSON.stringify(await exportBackup());
    const url = backupLink(await encodeForLink(json), window.location.origin, import.meta.env.BASE_URL);
    setLink({ url, qr: qrMatrix(url) });
  }

  async function copyLink() {
    if (!link) return;
    if (navigator.share) {
      try {
        await navigator.share({ title: "Backup do Stardew Companion", url: link.url });
        markBackupDone();
        return;
      } catch (e) {
        if ((e as DOMException).name === "AbortError") return;
      }
    }
    if (!navigator.clipboard?.writeText) {
      setMessage({ tone: "error", text: "Não foi possível copiar automaticamente. Selecione e copie o link." });
      return;
    }
    try {
      await navigator.clipboard.writeText(link.url);
      markBackupDone();
      setMessage({ tone: "ok", text: "Link copiado." });
    } catch {
      setMessage({ tone: "error", text: "O navegador bloqueou a cópia do link." });
    }
  }

  async function save() {
    setMessage(null);
    const { result, fileName } = await saveBackupFile(farm.name);
    if (result === "shared") setMessage({ tone: "ok", text: "Backup pronto." });
    if (result === "downloaded") setMessage({ tone: "ok", text: `Backup salvo como ${fileName}.` });
  }

  async function restore(file: File) {
    setMessage(null);
    const parsed = parseBackup(await file.text());
    if (!parsed.ok) {
      setMessage({ tone: "error", text: parsed.error });
      return;
    }
    const { data, exportedAt } = parsed.backup;
    const when = new Date(exportedAt).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" });
    const farms = data.farms.map((f) => f.name).join(", ");
    setPendingRestore({ backup: parsed.backup, when, farms });
  }

  const incomingSummary = incoming && (
    <div role="alertdialog" aria-label="Backup recebido por link" className="mb-4 rounded-xl bg-wheat/40 p-3 ring-1 ring-wheat">
      <p className="font-semibold text-bark">Backup recebido por link</p>
      <p className="text-sm text-soil">
        {incoming.data.farms.map((f) => f.name).join(", ")} · salvo em{" "}
        {new Date(incoming.exportedAt).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" })}
      </p>
      <p className="mt-1 text-xs text-soil-light">Restaurar troca todo o progresso deste aparelho pelo do link.</p>
      <div className="mt-2 flex gap-2">
        <button
          type="button"
          className={`${button} bg-leaf text-cream`}
          onClick={async () => {
            await restoreBackup(incoming);
            markBackupDone();
            setIncoming(null);
            clearHash();
            setMessage({ tone: "ok", text: "Backup do link restaurado." });
          }}
        >
          Restaurar
        </button>
        <button
          type="button"
          className={`${button} bg-cream text-soil ring-1 ring-soil/20`}
          onClick={() => {
            setIncoming(null);
            clearHash();
          }}
        >
          Agora não
        </button>
      </div>
    </div>
  );

  return (
    <Card title="Backup">
      {incomingSummary}
      <ProtectionStatus />
      <p className="mb-3 text-xs text-soil-light">
        Seu progresso fica só neste navegador. Salve um backup de vez em quando: limpar os dados do navegador apaga tudo. O
        arquivo também serve para levar o progresso para outro aparelho.
      </p>
      <div className="flex gap-2">
        <button type="button" className={`${button} bg-leaf text-cream`} onClick={() => void save()}>
          Salvar backup
        </button>
        <button type="button" className={`${button} bg-cream text-soil ring-1 ring-soil/20`} onClick={() => fileRef.current?.click()}>
          Restaurar
        </button>
      </div>
      <input
        ref={fileRef}
        type="file"
        accept="application/json,.json"
        className="hidden"
        data-testid="backup-file"
        onChange={(e) => {
          const f = e.target.files?.[0];
          e.target.value = "";
          if (f) void restore(f);
        }}
      />
      <div className="mt-4 border-t border-soil/10 pt-3">
        <p className="text-sm font-semibold text-soil">Levar para outro aparelho</p>
        <p className="mb-2 text-xs text-soil-light">
          O link leva o progresso de agora dentro dele (nada passa por servidor). No outro aparelho, abra o link ou leia o QR code
          com a câmera.
        </p>
        {!link ? (
          <button type="button" className={`${button} w-full bg-soil text-cream`} onClick={() => void makeLink()}>
            Gerar link e QR code
          </button>
        ) : (
          <div className="space-y-2">
            {link.qr ? (
              <QrCode matrix={link.qr} label="QR code com o backup" />
            ) : (
              <p className="text-sm text-berry">O progresso ficou grande demais para um QR code. Use o link.</p>
            )}
            <div className="flex gap-2">
              <button type="button" className={`${button} bg-leaf text-cream`} onClick={() => void copyLink()}>
                Compartilhar link
              </button>
              <button type="button" className={`${button} bg-cream text-soil ring-1 ring-soil/20`} onClick={() => setLink(null)}>
                Fechar
              </button>
            </div>
            <p className="text-xs text-soil-light">{(link.url.length / 1024).toFixed(1)} KB · gere de novo depois de marcar mais coisas.</p>
          </div>
        )}
      </div>
      {message && (
        <p role="status" className={`mt-3 text-sm font-semibold ${message.tone === "ok" ? "text-leaf" : "text-berry"}`}>
          {message.text}
        </p>
      )}
      <ConfirmDialog
        open={pendingRestore !== null}
        title={pendingRestore ? `Restaurar backup de ${pendingRestore.when}?` : ""}
        description={
          pendingRestore
            ? `Fazendas: ${pendingRestore.farms}. Todo o progresso deste aparelho será trocado pelo do arquivo. Não dá para desfazer.`
            : undefined
        }
        confirmLabel="Restaurar"
        tone="danger"
        onCancel={() => setPendingRestore(null)}
        onConfirm={async () => {
          if (!pendingRestore) return;
          const b = pendingRestore.backup;
          setPendingRestore(null);
          await restoreBackup(b);
          markBackupDone();
          setMessage({ tone: "ok", text: "Backup restaurado." });
        }}
      />
    </Card>
  );
}
