import { SwitchKnob } from "../../components/Controls.tsx";
import { useState } from "react";
import { Card } from "../../components/Card.tsx";
import { ConfirmDialog } from "../../components/ConfirmDialog.tsx";
import { BackupCard } from "./BackupCard.tsx";
import { NameFixesCard } from "./NameFixesCard.tsx";
import {
  addPlayer,
  createFarm,
  deleteFarm,
  removePlayer,
  renameFarm,
  setActiveFarm,
  setDate,
  setMe,
  setShowImages,
  setTheme,
  setSpoilerFree,
  toggleArea,
  updatePlayer,
} from "../../db/actions.ts";
import { useAppState } from "../../db/AppState.tsx";
import type { Player } from "../../db/db.ts";
import { DAYS_PER_SEASON, SEASON_LABEL, SEASONS } from "../../lib/calendar.ts";
import { MAX_PLAYERS, PLAYER_COLORS } from "../../lib/coop.ts";
import { AREAS } from "../../lib/spoilers.ts";
import type { Season } from "../../data/schema.ts";

const input =
  "min-h-11 w-full rounded-xl bg-cream px-3 text-bark ring-1 ring-soil/20 focus:outline-none focus:ring-2 focus:ring-leaf";
const button = "min-h-11 rounded-xl px-4 font-semibold active:scale-95";

export function ConfigPage() {
  const { farm, players, settings } = useAppState();

  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-bold text-leaf-dark">Configurações</h1>

      <Card title="Fazenda">
        <label className="block text-sm font-semibold text-soil" htmlFor="farm-name">
          Nome
        </label>
        <BlurInput id="farm-name" value={farm.name} onCommit={(v) => void renameFarm(farm.id, v)} />

        <p className="mt-4 text-sm font-semibold text-soil">Data atual do jogo</p>
        <p className="mb-2 text-xs text-soil-light">Ajuste para o dia em que vocês estão; depois use o +1 dia no painel Hoje.</p>
        <div className="grid grid-cols-[1.3fr_1fr_1fr] gap-2">
          <select
            aria-label="Estação"
            className={input}
            value={farm.date.season}
            onChange={(e) => void setDate(farm.id, { season: e.target.value as Season })}
          >
            {SEASONS.map((s) => (
              <option key={s} value={s}>
                {SEASON_LABEL[s]}
              </option>
            ))}
          </select>
          <select
            aria-label="Dia"
            className={input}
            value={farm.date.day}
            onChange={(e) => void setDate(farm.id, { day: Number(e.target.value) })}
          >
            {Array.from({ length: DAYS_PER_SEASON }, (_, i) => i + 1).map((d) => (
              <option key={d} value={d}>
                Dia {d}
              </option>
            ))}
          </select>
          <select
            aria-label="Ano"
            className={input}
            value={farm.date.year}
            onChange={(e) => void setDate(farm.id, { year: Number(e.target.value) })}
          >
            {Array.from({ length: Math.max(10, farm.date.year + 2) }, (_, i) => i + 1).map((y) => (
              <option key={y} value={y}>
                Ano {y}
              </option>
            ))}
          </select>
        </div>
      </Card>

      <BackupCard />

      <Card
        title={`Jogadores (${players.length}/${MAX_PLAYERS})`}
        action={
          players.length < MAX_PLAYERS && (
            <button type="button" className={`${button} bg-leaf text-cream`} onClick={() => void addPlayer(farm.id)}>
              + Jogador
            </button>
          )
        }
      >
        <p className="mb-3 text-xs text-soil-light">
          Só você marca o progresso. O que é de cada jogador (corações, presentes) vai para o jogador escolhido no topo da tela.
        </p>
        <ul className="space-y-3">
          {players.map((p) => (
            <PlayerRow key={p.id} player={p} canRemove={players.length > 1} />
          ))}
        </ul>
      </Card>

      <Card title="Áreas liberadas">
        <p className="mb-3 text-xs text-soil-light">
          Com o modo sem spoilers ligado, presentes, aldeões e festivais dessas áreas só aparecem depois de marcadas.
        </p>
        <ul className="grid gap-2">
          {AREAS.map((a) => {
            const on = farm.unlockedAreas.includes(a.id);
            return (
              <li key={a.id}>
                <button
                  type="button"
                  role="switch"
                  aria-checked={on}
                  onClick={() => void toggleArea(farm.id, a.id)}
                  className={`flex min-h-14 w-full items-center justify-between gap-3 rounded-xl px-4 text-left ring-1 ${
                    on ? "bg-leaf/10 ring-leaf" : "bg-cream ring-soil/15"
                  }`}
                >
                  <span>
                    <span className="block font-semibold text-bark">{a.label}</span>
                    <span className="block text-xs text-soil-light">{a.hint}</span>
                  </span>
                  <SwitchKnob on={on} />
                </button>
              </li>
            );
          })}
        </ul>
      </Card>

      <Card title="Aparência">
        <div role="radiogroup" aria-label="Tema" className="grid grid-cols-3 gap-2">
          {(
            [
              ["auto", "Automático"],
              ["light", "Claro"],
              ["dark", "Escuro"],
            ] as const
          ).map(([id, label]) => {
            const on = (settings.theme ?? "auto") === id;
            return (
              <button
                key={id}
                type="button"
                role="radio"
                aria-checked={on}
                onClick={() => void setTheme(id)}
                className={`min-h-11 rounded-xl text-sm font-semibold ring-1 ${on ? "bg-leaf text-cream ring-leaf" : "bg-cream text-soil ring-soil/20"}`}
              >
                {label}
              </button>
            );
          })}
        </div>
        <p className="mt-2 text-xs text-soil-light">Automático segue o modo escuro do celular.</p>
      </Card>

      <Card title="Imagens do jogo">
        <button
          type="button"
          role="switch"
          aria-checked={settings.showImages !== false}
          onClick={() => void setShowImages(settings.showImages === false)}
          className="flex min-h-14 w-full items-center justify-between gap-3 text-left"
        >
          <span>
            <span className="block font-semibold text-bark">{settings.showImages !== false ? "Mostrando" : "Escondidas"}</span>
            <span className="block text-xs text-soil-light">
              Ícones de itens, aldeões e pacotes, carregados direto da Stardew Valley Wiki (arte © ConcernedApe). Ficam
              guardados no aparelho para funcionar sem internet.
            </span>
          </span>
          <SwitchKnob on={settings.showImages !== false} />
        </button>
      </Card>

      <Card title="Modo sem spoilers">
        <button
          type="button"
          role="switch"
          aria-checked={settings.spoilerFree}
          onClick={() => void setSpoilerFree(!settings.spoilerFree)}
          className="flex min-h-14 w-full items-center justify-between gap-3 text-left"
        >
          <span>
            <span className="block font-semibold text-bark">{settings.spoilerFree ? "Ligado" : "Desligado"}</span>
            <span className="block text-xs text-soil-light">
              Esconde o que é de áreas não liberadas e de anos à frente (por exemplo, o Kent só chega no Ano 2).
            </span>
          </span>
          <SwitchKnob on={settings.spoilerFree} />
        </button>
      </Card>

      <NameFixesCard />

      <FarmsCard />
    </div>
  );

}

function FarmsCard() {
  const { farm, farms } = useAppState();
  const [name, setName] = useState("");
  const [pendingDelete, setPendingDelete] = useState<{ id: number; name: string } | null>(null);
  return (
    <Card title="Fazendas">
      <ul className="space-y-2">
        {farms.map((f) => (
          <li key={f.id} className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => void setActiveFarm(f.id)}
              aria-pressed={f.id === farm.id}
              className={`flex min-h-11 flex-1 items-center rounded-xl px-3 text-left font-semibold ring-1 ${
                f.id === farm.id ? "bg-leaf text-cream ring-leaf" : "bg-cream text-bark ring-soil/15"
              }`}
            >
              {f.name}
            </button>
            {farms.length > 1 && (
              <button
                type="button"
                className={`${button} text-berry`}
                onClick={() => setPendingDelete({ id: f.id, name: f.name })}
              >
                Apagar
              </button>
            )}
          </li>
        ))}
      </ul>
      <form
        className="mt-3 flex gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          void createFarm(name);
          setName("");
        }}
      >
        <input className={input} placeholder="Nome da nova fazenda" value={name} onChange={(e) => setName(e.target.value)} />
        <button type="submit" className={`${button} shrink-0 bg-soil text-cream`}>
          Criar
        </button>
      </form>
      <ConfirmDialog
        open={pendingDelete !== null}
        title={`Apagar a fazenda "${pendingDelete?.name ?? ""}"?`}
        description="Todo o progresso desta fazenda será perdido. Não dá para desfazer."
        confirmLabel="Apagar"
        tone="danger"
        onCancel={() => setPendingDelete(null)}
        onConfirm={() => {
          if (pendingDelete) void deleteFarm(pendingDelete.id);
          setPendingDelete(null);
        }}
      />
    </Card>
  );
}

function PlayerRow({ player, canRemove }: { player: Player; canRemove: boolean }) {
  const [confirmRemove, setConfirmRemove] = useState(false);
  return (
    <li className="rounded-xl bg-cream p-3 ring-1 ring-soil/10">
      <div className="flex items-center gap-2">
        <span className="h-4 w-4 shrink-0 rounded-full" style={{ backgroundColor: player.color }} aria-hidden />
        <BlurInput
          value={player.name}
          ariaLabel="Nome do jogador"
          onCommit={(v) => void updatePlayer(player.id, { name: v })}
        />
      </div>
      <div className="mt-2 flex flex-wrap items-center gap-1.5">
        {PLAYER_COLORS.map((c) => (
          <button
            key={c}
            type="button"
            aria-label={`Cor ${c}`}
            aria-pressed={player.color === c}
            onClick={() => void updatePlayer(player.id, { color: c })}
            className={`h-8 w-8 rounded-full ${player.color === c ? "ring-2 ring-bark ring-offset-2 ring-offset-cream" : ""}`}
            style={{ backgroundColor: c }}
          />
        ))}
      </div>
      <div className="mt-2 flex items-center justify-between gap-2">
        <button
          type="button"
          role="radio"
          aria-checked={player.isMe}
          onClick={() => void setMe(player.id)}
          className={`min-h-10 rounded-lg px-3 text-sm font-semibold ${player.isMe ? "bg-leaf text-cream" : "text-soil ring-1 ring-soil/20"}`}
        >
          {player.isMe ? "✓ Sou eu" : "Sou eu"}
        </button>
        {canRemove && (
          <button
            type="button"
            className="min-h-10 px-3 text-sm font-semibold text-berry"
            onClick={() => setConfirmRemove(true)}
          >
            Remover
          </button>
        )}
      </div>
      <ConfirmDialog
        open={confirmRemove}
        title={`Remover ${player.name}?`}
        description="As amizades e marcações deste jogador serão apagadas."
        confirmLabel="Remover"
        tone="danger"
        onCancel={() => setConfirmRemove(false)}
        onConfirm={() => {
          setConfirmRemove(false);
          void removePlayer(player.id);
        }}
      />
    </li>
  );
}

/** Campo de texto que grava ao sair do campo ou apertar Enter. */
function BlurInput({ value, onCommit, id, ariaLabel }: { value: string; onCommit: (v: string) => void; id?: string; ariaLabel?: string }) {
  const [draft, setDraft] = useState(value);
  const [last, setLast] = useState(value);
  if (value !== last) {
    setLast(value);
    setDraft(value);
  }
  return (
    <input
      id={id}
      aria-label={ariaLabel}
      className={input}
      value={draft}
      maxLength={30}
      onChange={(e) => setDraft(e.target.value)}
      onBlur={() => draft !== value && onCommit(draft)}
      onKeyDown={(e) => e.key === "Enter" && (e.target as HTMLInputElement).blur()}
    />
  );
}

