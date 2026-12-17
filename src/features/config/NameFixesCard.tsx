import { useLiveQuery } from "dexie-react-hooks";
import { useState } from "react";
import { Card } from "../../components/Card.tsx";
import { GameIcon } from "../../components/GameIcon.tsx";
import { items } from "../../data/index.ts";
import { collections } from "../../data/extra.ts";
import { setNameFix } from "../../db/actions.ts";
import { db } from "../../db/db.ts";
import { overridesSnippet } from "../../lib/names.ts";

/** Itens sem nome em português na wiki (o usuário completa com o nome do Switch). */
const missing = (() => {
  const out = new Map<string, { key: string; nameEn: string; image: string | null }>();
  for (const i of items) if (!i.namePt) out.set(i.id, { key: i.id, nameEn: i.nameEn, image: i.image });
  for (const list of [collections.shipped, collections.fish, collections.cooking, collections.crafting, collections.museum.artifacts, collections.museum.minerals])
    for (const e of list) if (!e.namePt && !out.has(e.key)) out.set(e.key, { key: e.key, nameEn: e.nameEn, image: e.image });
  return [...out.values()].sort((a, b) => a.nameEn.localeCompare(b.nameEn));
})();

export function NameFixesCard() {
  const fixes = useLiveQuery(() => db.nameFixes.toArray(), []) ?? [];
  const fixed = new Map(fixes.map((f) => [f.key, f.namePt]));
  const [copied, setCopied] = useState(false);
  // itens sem nome + itens que o usuário já corrigiu (mesmo que a wiki tenha nome)
  const keys = new Set(missing.map((m) => m.key));
  const extra = fixes
    .filter((f) => !keys.has(f.key))
    .map((f) => {
      const i = items.find((x) => x.id === f.key);
      return { key: f.key, nameEn: i?.nameEn ?? f.key, image: i?.image ?? null };
    });

  return (
    <Card title="Nomes em português">
      <p className="mb-3 text-xs text-soil-light">
        A wiki não tem o nome em português destes itens. Escreva como aparece no seu Switch: vale para o site todo neste aparelho
        (e vai no backup). Para corrigir outro item, use “Corrigir nome” na Busca.
      </p>
      <ul className="space-y-2">
        {[...missing, ...extra].map((m) => (
          <li key={m.key} className="flex items-center gap-2">
            <GameIcon src={m.image} size={28} />
            <label className="min-w-0 flex-1">
              <span className="block text-xs text-soil-light">{m.nameEn}</span>
              <FixInput itemKey={m.key} value={fixed.get(m.key) ?? ""} />
            </label>
          </li>
        ))}
      </ul>
      {fixed.size > 0 && (
        <button
          type="button"
          className="mt-3 min-h-11 w-full rounded-xl bg-cream px-3 text-sm font-semibold text-soil ring-1 ring-soil/20"
          onClick={async () => {
            await navigator.clipboard?.writeText(overridesSnippet(fixed));
            setCopied(true);
          }}
        >
          {copied ? "Copiado! Cole em scripts/overrides.json" : "Copiar para o overrides.json (repositório)"}
        </button>
      )}
    </Card>
  );
}

/** Campo que grava ao sair ou apertar Enter (vazio apaga a correção). */
export function FixInput({ itemKey, value, label }: { itemKey: string; value: string; label?: string }) {
  const [draft, setDraft] = useState(value);
  const [last, setLast] = useState(value);
  if (value !== last) {
    setLast(value);
    setDraft(value);
  }
  return (
    <input
      aria-label={label ?? `Nome em português de ${itemKey}`}
      className="min-h-11 w-full rounded-xl bg-cream px-3 text-bark ring-1 ring-soil/20 focus:outline-none focus:ring-2 focus:ring-leaf"
      placeholder="Nome no jogo"
      maxLength={60}
      value={draft}
      onChange={(e) => setDraft(e.target.value)}
      onBlur={() => draft !== value && void setNameFix(itemKey, draft)}
      onKeyDown={(e) => e.key === "Enter" && (e.target as HTMLInputElement).blur()}
    />
  );
}
