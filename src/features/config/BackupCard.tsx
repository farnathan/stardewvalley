import { useRef, useState } from "react";
import { Card } from "../../components/Card.tsx";
import { useAppState } from "../../db/AppState.tsx";
import { backupFileName, exportBackup, parseBackup, restoreBackup } from "../../db/backup.ts";

const button = "min-h-12 flex-1 rounded-xl px-4 font-semibold active:scale-95";

/** Backup e restauração do progresso em JSON (tudo o que fica no navegador). */
export function BackupCard() {
  const { farm } = useAppState();
  const fileRef = useRef<HTMLInputElement>(null);
  const [message, setMessage] = useState<{ tone: "ok" | "error"; text: string } | null>(null);

  async function save() {
    setMessage(null);
    const backup = await exportBackup();
    const name = backupFileName(farm.name);
    const file = new File([JSON.stringify(backup, null, 2)], name, { type: "application/json" });
    // No celular, a folha de compartilhar permite salvar em Arquivos ou mandar para outro aparelho.
    if (navigator.canShare?.({ files: [file] })) {
      try {
        await navigator.share({ files: [file], title: "Backup do Stardew Companion" });
        setMessage({ tone: "ok", text: "Backup pronto." });
        return;
      } catch (e) {
        if ((e as DOMException).name === "AbortError") return;
      }
    }
    const url = URL.createObjectURL(file);
    const a = document.createElement("a");
    a.href = url;
    a.download = name;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 10_000);
    setMessage({ tone: "ok", text: `Backup salvo como ${name}.` });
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
    if (
      !confirm(
        `Restaurar o backup de ${when} (${farms})?\n\nTodo o progresso deste aparelho será trocado pelo do arquivo. Não dá para desfazer.`,
      )
    )
      return;
    await restoreBackup(parsed.backup);
    setMessage({ tone: "ok", text: "Backup restaurado." });
  }

  return (
    <Card title="Backup">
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
      {message && (
        <p role="status" className={`mt-3 text-sm font-semibold ${message.tone === "ok" ? "text-leaf" : "text-berry"}`}>
          {message.text}
        </p>
      )}
    </Card>
  );
}
