/**
 * Guia de layout: onde pôr aspersores (e espantalhos) num retângulo de canteiros.
 *
 * Coordenadas: o canteiro vai de (0,0) a (width-1,height-1). Com `border`, há uma faixa de
 * um tile em volta (de -1 a width/height) onde dá para pôr aspersor mas não plantar —
 * é a borda de madeira da estufa (wiki, Greenhouse).
 *
 * O alcance vem dos dados (layouts.json): "plus" é cima/baixo/lados; "square" de raio r
 * é o quadrado (2r+1)×(2r+1) sem o tile do próprio aspersor.
 */
import type { Shape } from "../data/schema.ts";

export interface Area {
  width: number;
  height: number;
  /** Pode pôr aspersor na faixa de um tile em volta do canteiro. */
  border: boolean;
}

export interface Point {
  x: number;
  y: number;
}

export interface SprinklerLayout {
  sprinklers: Point[];
  /** Tiles do canteiro molhados e livres (onde dá para plantar). */
  plants: number;
  /** Tiles do canteiro sem água (nem aspersor). */
  dry: number;
}

/** O aspersor em (0,0) molha o tile (dx,dy)? */
export function covers(shape: Shape, dx: number, dy: number): boolean {
  if (dx === 0 && dy === 0) return false;
  if (shape.kind === "plus") return Math.abs(dx) + Math.abs(dy) <= shape.radius;
  return Math.max(Math.abs(dx), Math.abs(dy)) <= shape.radius;
}

/** Deslocamentos que o aspersor molha. */
export function offsets(shape: Shape): Point[] {
  const out: Point[] = [];
  for (let dy = -shape.radius; dy <= shape.radius; dy++)
    for (let dx = -shape.radius; dx <= shape.radius; dx++) if (covers(shape, dx, dy)) out.push({ x: dx, y: dy });
  return out;
}

/** Quantos tiles um aspersor molha em campo aberto. */
export const tilesWatered = (shape: Shape) => offsets(shape).length;

/** Gerador pseudoaleatório com semente (o mesmo layout toda vez). */
function rng(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Estado com contagem de água por tile, para mudanças rápidas. */
class Board {
  readonly pad: number;
  readonly cols: number;
  readonly rows: number;
  readonly water: Int16Array;
  readonly has: Uint8Array;
  readonly soilMask: Uint8Array;
  readonly offs: number[];
  readonly activePos: Int32Array;
  readonly active: number[] = [];
  count = 0;
  plants = 0;

  constructor(
    readonly area: Area,
    shape: Shape,
  ) {
    this.pad = shape.radius + 1;
    this.cols = area.width + 2 * this.pad;
    this.rows = area.height + 2 * this.pad;
    this.water = new Int16Array(this.cols * this.rows);
    this.has = new Uint8Array(this.cols * this.rows);
    this.soilMask = new Uint8Array(this.cols * this.rows);
    this.activePos = new Int32Array(this.cols * this.rows).fill(-1);
    for (let y = 0; y < area.height; y++) {
      const rowOff = (y + this.pad) * this.cols + this.pad;
      this.soilMask.fill(1, rowOff, rowOff + area.width);
    }
    this.offs = offsets(shape).map((o) => o.y * this.cols + o.x);
  }

  idx(x: number, y: number) {
    return (y + this.pad) * this.cols + (x + this.pad);
  }
  point(i: number): Point {
    return { x: (i % this.cols) - this.pad, y: Math.floor(i / this.cols) - this.pad };
  }
  isSoil(i: number) {
    return this.soilMask[i] === 1;
  }
  /** Posições onde dá para pôr aspersor. */
  allowed(): number[] {
    const b = this.area.border ? 1 : 0;
    const out: number[] = [];
    for (let y = -b; y < this.area.height + b; y++) for (let x = -b; x < this.area.width + b; x++) out.push(this.idx(x, y));
    return out;
  }
  /** Quanto muda o número de plantas ao pôr (+1) ou tirar (-1) o aspersor em i. */
  delta(i: number, sign: 1 | -1): number {
    let d = 0;
    if (this.soilMask[i] === 1 && this.water[i] > 0) d -= sign; // o tile do aspersor deixa (ou volta) de ser planta
    for (const o of this.offs) {
      const j = i + o;
      if (this.has[j] || this.soilMask[j] === 0) continue;
      if (sign === 1 && this.water[j] === 0) d++;
      if (sign === -1 && this.water[j] === 1) d--;
    }
    return d;
  }
  set(i: number, on: boolean) {
    if (!!this.has[i] === on) return;
    this.plants += this.delta(i, on ? 1 : -1);
    this.has[i] = on ? 1 : 0;
    this.count += on ? 1 : -1;
    if (on) {
      this.activePos[i] = this.active.length;
      this.active.push(i);
    } else {
      const pos = this.activePos[i];
      const last = this.active.pop()!;
      if (pos < this.active.length) {
        this.active[pos] = last;
        this.activePos[last] = pos;
      }
      this.activePos[i] = -1;
    }
    for (const o of this.offs) this.water[i + o] += on ? 1 : -1;
  }
  list(): number[] {
    return this.active.slice().sort((a, b) => a - b);
  }
  score() {
    return this.plants * 1000 - this.count;
  }
}

/** Pontos das grades regulares que encaixam o alcance (ponto de partida da busca). */
function latticeSeeds(shape: Shape): ((x: number, y: number) => boolean)[] {
  const out: ((x: number, y: number) => boolean)[] = [];
  const mod = (a: number, m: number) => ((a % m) + m) % m;
  if (shape.kind === "square") {
    const p = 2 * shape.radius + 1;
    for (let oy = 0; oy < p; oy++) for (let ox = 0; ox < p; ox++) out.push((x, y) => mod(x - ox, p) === 0 && mod(y - oy, p) === 0);
  } else if (shape.radius === 1) {
    for (let k = 0; k < 5; k++) {
      out.push((x, y) => mod(x + 2 * y - k, 5) === 0);
      out.push((x, y) => mod(2 * x + y - k, 5) === 0);
    }
  } else {
    const p = 2 * shape.radius + 1;
    for (let k = 0; k < p; k++) out.push((x, y) => mod(x + shape.radius * y - k, p) === 0);
  }
  return out;
}

/** Tira aspersores que não ajudam e põe onde ainda falta água, enquanto melhora. */
function greedy(board: Board, spots: number[]) {
  for (let changed = true; changed; ) {
    changed = false;
    for (const i of board.list()) {
      if (board.delta(i, -1) >= 0) {
        board.set(i, false);
        changed = true;
      }
    }
    let best = -1;
    let bestGain = 0;
    for (const i of spots) {
      if (board.has[i]) continue;
      const g = board.delta(i, 1);
      if (g > bestGain) {
        bestGain = g;
        best = i;
      }
    }
    if (best >= 0) {
      board.set(best, true);
      changed = true;
    }
  }
}

/** Busca local: move um aspersor para perto, tira, ou troca dois por um; aceita se melhora. */
function improve(board: Board, spots: number[], random: () => number, rounds: number) {
  const spotSet = new Set(spots);
  const near: number[] = [];
  for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) if (dx || dy) near.push(dy * board.cols + dx);
  let list = board.list();
  for (let r = 0; r < rounds; r++) {
    if (list.length === 0) return;
    const i = list[Math.floor(random() * list.length)];
    const j = i + near[Math.floor(random() * near.length)];
    if (!spotSet.has(j) || board.has[j]) continue;
    const before = board.score();
    board.set(i, false);
    board.set(j, true);
    greedy(board, spots);
    if (board.score() < before) {
      // desfaz: volta ao estado anterior refazendo a partir da lista salva
      for (const k of board.list()) board.set(k, false);
      for (const k of list) board.set(k, true);
    } else {
      list = board.list();
    }
  }
}

/**
 * Melhor arranjo de aspersores encontrado para a área: mais plantas, e com o mesmo número
 * de plantas, menos aspersores. Busca heurística (não garante o ótimo), sempre o mesmo resultado.
 */
export function optimize(shape: Shape, area: Area, effort = 0.5): SprinklerLayout {
  if (area.width <= 0 || area.height <= 0) return { sprinklers: [], plants: 0, dry: 0 };
  const probe = new Board(area, shape);
  const spots = probe.allowed();
  const cells = area.width * area.height;
  let best: number[] = [];
  let bestScore = -Infinity;
  const tryLayout = (board: Board) => {
    if (board.score() > bestScore) {
      bestScore = board.score();
      best = board.list();
    }
  };
  const seeds = latticeSeeds(shape);
  const starts: Board[] = [];
  for (const inLattice of seeds) {
    const board = new Board(area, shape);
    for (const i of spots) {
      const { x, y } = board.point(i);
      if (inLattice(x, y)) board.set(i, true);
    }
    greedy(board, spots);
    tryLayout(board);
    starts.push(board);
  }
  // busca local nas melhores grades (só em áreas pequenas, para não travar o celular)
  if (cells <= 400 && effort > 0) {
    starts.sort((a, b) => b.score() - a.score());
    const random = rng(cells * 31 + shape.radius);
    const rounds = Math.round(1500 * effort);
    for (const board of starts.slice(0, 4)) {
      improve(board, spots, random, rounds);
      tryLayout(board);
    }
  }
  const final = new Board(area, shape);
  for (const i of best) final.set(i, true);
  let dry = 0;
  for (let y = 0; y < area.height; y++)
    for (let x = 0; x < area.width; x++) {
      const i = final.idx(x, y);
      if (!final.has[i] && final.water[i] === 0) dry++;
    }
  return {
    sprinklers: best.map((i) => final.point(i)).sort((a, b) => a.y - b.y || a.x - b.x),
    plants: final.plants,
    dry,
  };
}

export type Cell = "plant" | "sprinkler" | "dry" | "scarecrow" | "border" | "borderSprinkler" | "floor" | "tree" | "blockedSprinkler";

/** Tiles de canteiro molhados pelo layout. */
export function wateredSet(shape: Shape, layout: SprinklerLayout): Set<string> {
  const out = new Set<string>();
  for (const s of layout.sprinklers) for (const o of offsets(shape)) out.add(`${s.x + o.x},${s.y + o.y}`);
  return out;
}

/** Mapa para desenhar: linhas de cima para baixo, com a borda se houver. */
export function buildGrid(shape: Shape, area: Area, layout: SprinklerLayout, scarecrows: readonly Point[] = []): Cell[][] {
  const b = area.border ? 1 : 0;
  const key = (p: Point) => `${p.x},${p.y}`;
  const spr = new Set(layout.sprinklers.map(key));
  const crow = new Set(scarecrows.map(key));
  const watered = wateredSet(shape, layout);
  const rows: Cell[][] = [];
  for (let y = -b; y < area.height + b; y++) {
    const row: Cell[] = [];
    for (let x = -b; x < area.width + b; x++) {
      const soil = x >= 0 && y >= 0 && x < area.width && y < area.height;
      const k = key({ x, y });
      if (spr.has(k)) row.push(soil ? "sprinkler" : "borderSprinkler");
      else if (!soil) row.push("border");
      else if (crow.has(k)) row.push("scarecrow");
      else row.push(watered.has(k) ? "plant" : "dry");
    }
    rows.push(row);
  }
  return rows;
}

// ---- árvores frutíferas na estufa

export interface TreeRules {
  /** Espessura da faixa entre a borda de madeira e as paredes. */
  region: number;
  /** Tiles livres entre duas árvores. */
  gap: number;
  /** Separação entre a árvore e itens na borda enquanto ela cresce. */
  clearance: number;
}

/**
 * Árvores frutíferas na faixa da estufa (fora da borda de madeira), seguindo a wiki
 * (Greenhouse): "two tiles between fruit trees", nada nos cantos, e a disposição de 18
 * árvores da galeria da wiki:
 * - em cima, a fileira de fora tem o cocho e as decorações; as árvores vão na fileira de
 *   dentro, encostada na borda;
 * - dos lados e embaixo, na fileira de fora (encostada na parede), longe da borda;
 * - embaixo, o meio da parede é a porta: nenhuma árvore com a porta no quadrado 3×3 dela.
 * Coordenadas como no resto do arquivo: o canteiro vai de (0,0) a (width-1,height-1) e a
 * borda de madeira fica em -1 e width/height.
 */
export function greenhouseTrees(area: Pick<Area, "width" | "height">, rules: TreeRules): Point[] {
  const { width: w, height: h } = area;
  const step = rules.gap + 1;
  const inner = -2; // fileira de dentro (encostada na borda)
  const outer = -1 - rules.region; // fileira de fora (encostada na parede)
  const out: Point[] = [];
  for (let x = inner; x <= w - 1 - inner; x += step) out.push({ x, y: inner });
  for (let y = inner + step; y <= h; y += step) out.push({ x: outer, y }, { x: w - 1 - outer, y });
  const door = Math.floor(w / 2);
  const bottom = h - 1 - outer;
  for (let x = 1; x + 1 < door; x += step) out.push({ x, y: bottom });
  for (let x = door + 2; x <= w - 1; x += step) out.push({ x, y: bottom });
  return out;
}

/** Aspersores que ficam perto demais de uma árvore enquanto ela cresce (a wiki pede um tile de folga). */
export function sprinklersBlockingTrees(sprinklers: readonly Point[], trees: readonly Point[], clearance: number): Point[] {
  return sprinklers.filter((s) => trees.some((t) => Math.max(Math.abs(s.x - t.x), Math.abs(s.y - t.y)) <= clearance));
}

/** Mapa da estufa inteira: o canteiro com a borda (buildGrid) e a faixa das árvores em volta. */
export function buildGreenhouseGrid(shape: Shape, area: Area, layout: SprinklerLayout, trees: readonly Point[], rules: TreeRules): Cell[][] {
  const inner = buildGrid(shape, { ...area, border: true }, layout);
  const blocked = new Set(sprinklersBlockingTrees(layout.sprinklers, trees, rules.clearance).map((p) => `${p.x},${p.y}`));
  const tree = new Set(trees.map((p) => `${p.x},${p.y}`));
  const r = rules.region;
  const rows: Cell[][] = [];
  for (let y = -1 - r; y < area.height + 1 + r; y++) {
    const row: Cell[] = [];
    for (let x = -1 - r; x < area.width + 1 + r; x++) {
      const k = `${x},${y}`;
      const inside = x >= -1 && y >= -1 && x <= area.width && y <= area.height;
      if (inside) {
        const c = inner[y + 1][x + 1];
        row.push(blocked.has(k) ? "blockedSprinkler" : c);
      } else row.push(tree.has(k) ? "tree" : "floor");
    }
    rows.push(row);
  }
  return rows;
}

// ---- espantalhos

/** O espantalho de raio r protege o tile (dx,dy)? (wiki: 249 tiles com raio 8). */
export const scarecrowCovers = (radius: number, dx: number, dy: number) => dx * dx + dy * dy < (radius + 1) * (radius + 1);

/** Tiles protegidos por um espantalho em campo aberto (incluindo o dele). */
export function scarecrowTiles(radius: number): number {
  let n = 0;
  for (let dy = -radius; dy <= radius; dy++) for (let dx = -radius; dx <= radius; dx++) if (scarecrowCovers(radius, dx, dy)) n++;
  return n;
}

/** Lado do maior quadrado que um espantalho cobre inteiro (centro no meio). */
export function scarecrowBlock(radius: number, margin = 0): number {
  let h = 0;
  while (scarecrowCovers(radius, h + 1 + margin, h + 1 + margin)) h++;
  return 2 * h + 1;
}

/**
 * Espantalhos para proteger toda a área: um no meio de cada bloco quadrado que ele cobre.
 * Evita os tiles de aspersor (vai para o vizinho livre mais perto).
 */
export function placeScarecrows(radius: number, area: Area, sprinklers: readonly Point[] = []): Point[] {
  // margem de 1 tile: o espantalho ainda cobre o bloco se precisar desviar de um aspersor
  const block = scarecrowBlock(radius, 1);
  const taken = new Set(sprinklers.map((p) => `${p.x},${p.y}`));
  const out: Point[] = [];
  const nx = Math.ceil(area.width / block);
  const ny = Math.ceil(area.height / block);
  for (let by = 0; by < ny; by++)
    for (let bx = 0; bx < nx; bx++) {
      // centro do bloco, encolhido para dentro da área
      const x0 = bx * block;
      const y0 = by * block;
      const w = Math.min(block, area.width - x0);
      const h = Math.min(block, area.height - y0);
      const c = { x: x0 + Math.floor(w / 2), y: y0 + Math.floor(h / 2) };
      let spot = c;
      search: for (let r = 0; r <= 1; r++)
        for (let dy = -r; dy <= r; dy++)
          for (let dx = -r; dx <= r; dx++) {
            const p = { x: c.x + dx, y: c.y + dy };
            if (p.x < 0 || p.y < 0 || p.x >= area.width || p.y >= area.height || taken.has(`${p.x},${p.y}`)) continue;
            spot = p;
            break search;
          }
      out.push(spot);
    }
  return out;
}

/** Todos os tiles da área estão protegidos? (para conferir o arranjo). */
export function scarecrowsCoverArea(radius: number, area: Area, crows: readonly Point[]): boolean {
  for (let y = 0; y < area.height; y++)
    for (let x = 0; x < area.width; x++) if (!crows.some((c) => scarecrowCovers(radius, x - c.x, y - c.y))) return false;
  return true;
}
