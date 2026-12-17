import { SwitchRow } from "../../components/Controls.tsx";
import { Link } from "react-router-dom";
import { Card } from "../../components/Card.tsx";
import { Stepper } from "../../components/Stepper.tsx";
import { setStat } from "../../db/actions.ts";
import { useAppState } from "../../db/AppState.tsx";
import { MAX_SKILL_LEVEL, SKILL_LABEL, SKILLS, type CategoryResult } from "../../lib/perfection.ts";
import { usePerfection } from "./usePerfection.ts";
import { craftingEntryByKey, craftingRecipes, recipes } from "../../data/extra.ts";
import { itemsById } from "../../data/index.ts";
import { itemName } from "../../components/ItemChip.tsx";
import { unlockedAtLevel } from "../../lib/skills.ts";
import type { Skill } from "../../lib/perfection.ts";

/** Onde se marca cada categoria calculada. */
const LINK: Partial<Record<CategoryResult["category"]["id"], { to: string; label: string }>> = {
  shipped: { to: "/colecoes?aba=enviados", label: "Marcar em Coleções" },
  cooking: { to: "/colecoes?aba=cozinha", label: "Marcar em Coleções" },
  crafting: { to: "/colecoes?aba=criacao", label: "Marcar em Coleções" },
  fish: { to: "/peixes", label: "Marcar em Peixes" },
  friends: { to: "/aldeoes", label: "Corações em Aldeões" },
};

const pct = (n: number) => `${n.toLocaleString("pt-BR", { maximumFractionDigits: 1 })}%`;

export function PerfectionPage() {
  const data = usePerfection();
  if (!data) return null;
  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-bold text-leaf-dark">Perfeição</h1>
      <section className="rounded-2xl bg-leaf p-5 text-cream shadow">
        <p className="text-sm font-semibold opacity-80">Perfeição da fazenda</p>
        <p className="text-5xl font-extrabold" data-testid="perfection-total">
          {pct(data.total)}
        </p>
        <div className="mt-3 h-3 overflow-hidden rounded-full bg-cream/25" aria-hidden>
          <div className="h-full rounded-full bg-wheat" style={{ width: `${data.total}%` }} />
        </div>
        <p className="mt-2 text-xs opacity-80">No co-op vale o melhor jogador em cada categoria (sem somar entre jogadores).</p>
      </section>
      {data.results.map((r) => (
        <CategoryCard key={r.category.id} r={r} />
      ))}
    </div>
  );
}

function CategoryCard({ r }: { r: CategoryResult }) {
  const { farm, players, activePlayer, quantities } = useAppState();
  const c = r.category;
  const best = players.find((p) => p.id === r.bestPlayerId);
  const playerStat = (key: string) => quantities.get(`playerStat|${key}`) ?? 0;
  const farmStat = (key: string) => quantities.get(`farmStat|${key}`) ?? 0;
  const setPlayer = (key: string, v: number) => void setStat(farm.id, activePlayer?.id ?? null, "playerStat", key, v);
  const setFarm = (key: string, v: number) => void setStat(farm.id, null, "farmStat", key, v);
  const link = LINK[c.id];
  const valueText = c.id === "farmerLevel" ? `${Math.floor(r.value)}/${c.total}` : `${r.value}/${c.total}`;

  return (
    <Card
      title={c.namePt ?? c.nameEn}
      action={<span className="text-sm font-bold text-leaf-dark">{pct(c.weight * r.credit)} de {c.weight}%</span>}
    >
      <div className="flex items-center gap-3">
        <div className="h-2.5 flex-1 overflow-hidden rounded-full bg-soil/10" aria-hidden>
          <div className={`h-full rounded-full ${r.credit >= 1 ? "bg-leaf" : "bg-wheat"}`} style={{ width: `${r.ratio * 100}%` }} />
        </div>
        <span className="shrink-0 text-sm font-semibold text-soil">{valueText}</span>
      </div>
      {!c.partial && r.ratio < 1 && <p className="mt-1 text-xs text-soil-light">Só conta quando completo.</p>}
      {r.perPlayer && players.length > 1 && (
        <p className="mt-1 text-xs text-soil-light">
          {r.perPlayer
            .map((x) => `${players.find((p) => p.id === x.playerId)?.name}: ${c.id === "farmerLevel" ? Math.floor(x.value) : x.value}`)
            .join(" · ")}
          {best && ` — vale ${best.name}`}
        </p>
      )}

      <div className="mt-3">
        {c.id === "obelisks" && <Stepper label="obeliscos" value={farmStat("obelisks")} max={c.total} onChange={(v) => setFarm("obelisks", v)} />}
        {c.id === "goldClock" && (
          <SwitchRow on={farmStat("goldClock") > 0} onClick={() => setFarm("goldClock", farmStat("goldClock") ? 0 : 1)} label="Relógio Dourado construído" />
        )}
        {c.id === "walnuts" && (
          <div className="flex flex-wrap items-center gap-2">
            <Stepper label="nozes" value={farmStat("walnuts")} max={c.total} onChange={(v) => setFarm("walnuts", v)} />
            <button type="button" className="min-h-11 rounded-xl bg-cream px-3 font-semibold text-soil ring-1 ring-soil/20" onClick={() => setFarm("walnuts", Math.min(c.total, farmStat("walnuts") + 5))}>
              +5
            </button>
          </div>
        )}
        {c.id === "monsterSlayer" && (
          <SwitchRow
            on={playerStat("monsterSlayer") > 0}
            onClick={() => setPlayer("monsterSlayer", playerStat("monsterSlayer") ? 0 : 1)}
            label={`${activePlayer?.name ?? "Jogador"} completou as metas da Guilda`}
          />
        )}
        {c.id === "stardrops" && (
          <div>
            <p className="mb-1 text-xs text-soil-light">{activePlayer?.name}:</p>
            <Stepper label="Frutas-estrela" value={playerStat("stardrops")} max={c.total} onChange={(v) => setPlayer("stardrops", v)} />
          </div>
        )}
        {c.id === "farmerLevel" && (
          <div className="space-y-2">
            <p className="text-xs text-soil-light">Níveis de {activePlayer?.name} (vale a soma ÷ 2):</p>
            {SKILLS.map((s) => (
              <div key={s}>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-semibold text-bark">{SKILL_LABEL[s]}</span>
                  <Stepper label={`nível de ${SKILL_LABEL[s]}`} value={playerStat(`skill:${s}`)} max={MAX_SKILL_LEVEL} onChange={(v) => setPlayer(`skill:${s}`, v)} />
                </div>
                <NextLevel skill={s} level={playerStat(`skill:${s}`)} />
              </div>
            ))}
          </div>
        )}
        {link && (
          <Link to={link.to} className="text-sm font-semibold text-leaf underline">
            {link.label}
          </Link>
        )}
        {c.id === "friends" && <p className="mt-1 text-xs text-soil-light">Máximo: 8 corações para casáveis, 10 para os outros.</p>}
      </div>
    </Card>
  );
}


/** O que o próximo nível libera (receitas de criação e de culinária). */
function NextLevel({ skill, level }: { skill: Skill; level: number }) {
  if (level >= MAX_SKILL_LEVEL) return null;
  const next = level + 1;
  const names = [
    ...unlockedAtLevel(craftingRecipes, skill, next).map((r) => {
      const e = craftingEntryByKey.get(r.key);
      return e ? itemName(e) : r.key;
    }),
    ...unlockedAtLevel(recipes, skill, next).map((r) => {
      const i = itemsById.get(r.itemId);
      return i ? itemName(i) : r.id;
    }),
  ];
  const parts = [next === 5 || next === 10 ? "escolhe uma profissão" : null, names.length ? `libera ${names.join(", ")}` : null].filter(Boolean);
  return (
    <p className="mb-1 text-xs text-soil-light">
      Nível {next}: {parts.join("; ") || "sem receitas novas"}
    </p>
  );
}
