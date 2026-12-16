/** Telas de erro: banco do navegador indisponível e erro inesperado numa tela. */
import { Component, useState, type ErrorInfo, type ReactNode } from "react";
import { isRouteErrorResponse, Link, useRouteError } from "react-router-dom";
import { saveBackupFile } from "../db/backupFile.ts";

const button = "min-h-12 w-full rounded-xl px-4 font-semibold active:scale-95";

function describe(error: unknown): string {
  if (error instanceof Error) return `${error.name}: ${error.message}`;
  return String(error);
}

/** O IndexedDB não abriu ou falhou: explica e oferece tentar salvar o que der. */
export function DatabaseErrorScreen({ error }: { error: unknown }) {
  const [backup, setBackup] = useState<string | null>(null);
  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col justify-center gap-4 bg-cream p-6 text-bark" role="alert">
      <h1 className="text-2xl font-extrabold text-berry">Não deu para abrir o progresso</h1>
      <p>O navegador não deixou o site usar o armazenamento onde fica o seu progresso. Isso costuma acontecer quando:</p>
      <ul className="ml-5 list-disc space-y-1 text-soil">
        <li>a aba está em modo anônimo/privado;</li>
        <li>o armazenamento do aparelho está cheio;</li>
        <li>o navegador bloqueou dados de sites nas configurações.</li>
      </ul>
      <p className="text-sm text-soil">Nada foi apagado por esta tela. Feche as outras abas do site e tente de novo.</p>
      <button type="button" className={`${button} bg-leaf text-cream`} onClick={() => location.reload()}>
        Tentar de novo
      </button>
      <button
        type="button"
        className={`${button} bg-parchment text-soil ring-1 ring-soil/20`}
        onClick={async () => {
          try {
            const { result } = await saveBackupFile("fazenda");
            setBackup(result === "cancelled" ? null : "Backup salvo.");
          } catch {
            setBackup("Também não deu para ler o progresso para o backup.");
          }
        }}
      >
        Tentar salvar um backup
      </button>
      {backup && <p className="text-sm font-semibold">{backup}</p>}
      <details className="text-xs text-soil-light">
        <summary>Detalhes técnicos</summary>
        <code className="break-all">{describe(error)}</code>
      </details>
    </main>
  );
}

/** Erro inesperado ao desenhar uma tela (rota). */
export function RouteErrorScreen() {
  const error = useRouteError();
  const notFound = isRouteErrorResponse(error) && error.status === 404;
  return (
    <section className="space-y-4 p-4" role="alert">
      <h1 className="text-2xl font-bold text-berry">{notFound ? "Página não encontrada" : "Algo deu errado nesta tela"}</h1>
      {!notFound && <p className="text-soil">Seu progresso continua salvo. Recarregue a página ou volte para o Hoje.</p>}
      <div className="flex gap-2">
        <button type="button" className={`${button} bg-leaf text-cream`} onClick={() => location.reload()}>
          Recarregar
        </button>
        <Link to="/" className={`${button} flex items-center justify-center bg-parchment text-soil ring-1 ring-soil/20`}>
          Ir para Hoje
        </Link>
      </div>
      {!notFound && (
        <details className="text-xs text-soil-light">
          <summary>Detalhes técnicos</summary>
          <code className="break-all">{describe(error)}</code>
        </details>
      )}
    </section>
  );
}

/** Último recurso: erro fora das rotas (ex.: ao ler o banco). */
export class AppErrorBoundary extends Component<{ children: ReactNode }, { error: unknown }> {
  state = { error: null as unknown };
  static getDerivedStateFromError(error: unknown) {
    return { error };
  }
  componentDidCatch(error: unknown, info: ErrorInfo) {
    console.error(error, info.componentStack);
  }
  render() {
    return this.state.error ? <DatabaseErrorScreen error={this.state.error} /> : this.props.children;
  }
}
