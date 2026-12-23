/** Cena dos neurônios em Canvas 2D: tela inicial (desenho plano) e mapa (3D girável). */
import { placeNodes, type Spot } from './layout';
import { branch, buildNeuron, limb, paintNeuron, stipple, type Branch, type Lens, type Neuron } from './neuron';
import { clamp, createRandom, ease, halo, hashText, lamp, readPalette, SWAY, type Palette, type Point } from './pen';
import { strand, vine, type Twig } from './vines';

export type Origin = 'initial' | 'general' | 'counter';

export interface SceneNode {
  id: string;
  label: string;
  origin?: Origin;
}

export interface SceneEdge {
  source: string;
  target: string;
}

export interface SceneCallbacks {
  onSelect: (id: string) => void;
  onDeselect: () => void;
}

interface Cell extends Neuron {
  id: string;
  name: string;
  tint?: string;
  hx: number;
  hy: number;
  x: number;
  y: number;
  z: number;
  sx: number;
  sy: number;
  f: number;
  born: number;
  dur?: number;
  glow: number;
  flash: number;
  power: number;
  fired: boolean;
  hover: number;
}

interface Fork {
  a: number;
  p: number[];
  split: number;
  bend: number;
  phase: number;
  twigs: Twig[];
  prongs: { to: number; q: number[]; bend: number; twigs: Twig[] }[];
}

interface Web {
  a: number;
  b: number;
  p: number[];
  q: number[];
  bend: number;
  phase: number;
  twigs: Twig[];
}

interface Spark {
  j: number;
  rev: boolean;
  from: number;
  to: number;
  k: number;
  power: number;
}

const FORK_TWIGS = [0.15, 0.7, 0.6, 0.8, 7, 14];
const WEB_TWIGS = [0.12, 0.76, 0.7, 0.7, 8, 16];

export const TINTS: Partial<Record<Origin, string>> = { general: '#1f8f6a', counter: '#b3305a' };

export function createScene(canvas: HTMLCanvasElement, callbacks: SceneCallbacks) {
  const screen = canvas.getContext('2d')!;
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const backdrop = document.createElement('canvas');
  let backdropKey = '';

  let g = screen;
  let W = 0;
  let H = 0;
  let map = false;
  let covered = false;
  let coveredFor = 0;
  let epoch = performance.now();
  let raf = 0;
  let last = 0;

  let search = '';
  let nodes: SceneNode[] = [];
  let edges: SceneEdge[] = [];
  let spots = new Map<string, Spot>();
  const bornAt = new Map<string, number>();

  let cells: Cell[] = [];
  let links: [number, number][] = [];
  let bends: number[] = [];
  let forks: Fork[] = [];
  let webs: Web[] = [];
  let fibres: Branch[][] = [];
  let sparks: Spark[] = [];

  // Câmera.
  let amt = 0, drag = 0, pitch = 0, yawT = 0, pitchT = 0, spinY = 0, spinX = 0, yawV = 0, pitchV = 0;
  let zoom = 1, zoomT = 1, panX = 0, panY = 0, shift = 0, fly = 0;
  let cy = 1, sy = 0, cp = 1, sp = 0, lagX = 0, lagY = 0;
  let touched = false;
  let sel = -1;
  let frameSet: number[] | null = null;
  let dragging: [number, number, number] | null = null;
  let press: Point | null = null;
  let mx = -999, my = -999, lx = -999, ly = -999;
  let timers: number[] = [];

  const clock = () => (performance.now() - epoch) / 1000;

  /** Gira um ponto nos dois eixos; com amt = 0 o desenho fica plano. */
  const turn = (x: number, y: number, z: number): [number, number, number] => {
    const d = z * amt;
    const x1 = x * cy - d * sy;
    const z1 = x * sy + d * cy;
    return [x1, y * cp - z1 * sp, y * sp + z1 * cp];
  };
  const project = (x: number, y: number, z: number): [number, number, number] => {
    const [X, Y, Z] = turn(x - W / 2, y - H / 2, z);
    const f = (1100 / Math.max(350, 1100 + Z * amt)) * zoom;
    return [W / 2 - shift + panX + X * f, H / 2 + panY + Y * f, f];
  };
  const lens = (sway: number): Lens => ({ turn, lagX, lagY, sway });
  const flatLens: Lens = { turn: (x, y, z) => [x, y, z], lagX: 0, lagY: 0, sway: SWAY };

  // ── Montagem ──────────────────────────────────────────────

  function makeCell(R: () => number, id: string, name: string, x: number, y: number, r: number, born: number): Cell {
    const neuron = buildNeuron(R, r, !!name);
    return {
      ...neuron, id, name, hx: x, hy: y, x, y, z: 0, sx: x, sy: y, f: 1, born,
      glow: 0, flash: -9, power: 0, fired: false, hover: 0,
    };
  }

  /** Ponta do dendrito de `c` que mais aponta para `o`. */
  function tip(c: Cell, o: Cell, skip: number): number[] {
    const dx = o.hx - c.hx;
    const dy = o.hy - c.hy;
    const d = Math.hypot(dx, dy) || 1;
    const ends = c.br
      .map(b => b.pts[9])
      .map(p => [(p[0] * dx + p[1] * dy) / d, p] as const)
      .sort((a, b) => b[0] - a[0]);
    return ends[skip % ends.length][1];
  }

  /** Raminhos de um fio: posição, ângulo e comprimento sorteados dentro das faixas. */
  const twigs = (R: () => number, count: number, [from, span, lean, leanSpan, len, lenSpan]: number[]): Twig[] =>
    Array.from({ length: count }, (): Twig => [from + R() * span, (R() < 0.5 ? 1 : -1) * (lean + R() * leanSpan), len + R() * lenSpan]);

  /** Um galho que sai de um neurônio, se divide no caminho e termina em um ou dois outros. */
  function addFork(R: () => number, i: number, j: number, k: number, n: number) {
    forks.push({
      a: i, p: tip(cells[i], cells[j], n), split: 0.34 + R() * 0.26, bend: (R() - 0.5) * 0.55, phase: R() * 6,
      twigs: twigs(R, 3, FORK_TWIGS),
      prongs: [[j, n], [k, n + 1]].map(([to, skip], m) => ({
        to, q: tip(cells[to], cells[i], skip), bend: (m ? -1 : 1) * (0.18 + R() * 0.28), twigs: twigs(R, 3, FORK_TWIGS),
      })),
    });
  }

  const nearest = (i: number, limit: number) =>
    cells
      .map((c, j) => [Math.hypot(cells[i].hx - c.hx, cells[i].hy - c.hy), j])
      .filter(([, j]) => j !== i && j < limit)
      .sort((a, b) => a[0] - b[0])
      .map(v => v[1]);

  /** Dendritos que se esticam na direção das ideias ligadas. */
  function reachOut(R: () => number) {
    for (const [a, b] of links) {
      for (const [i, j] of [[a, b], [b, a]]) {
        const A = cells[i];
        const B = cells[j];
        const an = Math.atan2(B.hy - A.hy, B.hx - A.hx);
        const d = Math.hypot(B.hx - A.hx, B.hy - A.hy);
        branch(R, A.br, Math.cos(an) * A.r * 0.5, Math.sin(an) * A.r * 0.5, an + (R() - 0.5) * 0.7, d * 0.11, A.r * 0.11, 2, 0);
        A.reach = Math.max(A.reach, d * 0.3);
      }
    }
  }

  /** Tela inicial: o mesmo sorteio em sequência, para o desenho ser sempre idêntico. */
  function buildHome() {
    const R = createRandom(11);
    cells = [];
    links = [];
    if (W < 900) return;
    const u = Math.min(W, H) / 800;
    const places: [number, number, number, number][] = [[0.73, 0.56, 34, 0], [0.91, 0.24, 16, 0.4], [0.58, 0.83, 14, 0.6], [0.91, 0.82, 17, 0.8]];
    cells = places.map(([x, y, r, born], i) => makeCell(R, `home-${i}`, '', W * x, H * y, r * u, born));
    links = [[0, 1], [0, 2], [0, 3]];
    reachOut(R);
    // Poucos galhinhos soltos, longe dos neurônios e uns dos outros.
    for (let i = 0; i < 28; i++) branch(R, [], R() * W, H * 0.12 + R() * H * 0.86, R() * 6.28, 30 + R() * 45, 1.4, 2, 0);
    const F = createRandom(4021);
    const taken: Point[] = [];
    for (let n = 0; fibres.length < 14 && n < 2000; n++) {
      const x = F() * W;
      const y = H * 0.12 + F() * H * 0.84;
      if (taken.some(([a, b]) => Math.hypot(a - x, b - y) < Math.min(W, H) * 0.22)) continue;
      const out: Branch[] = [];
      branch(F, out, x, y, F() * 6.28, 30 + F() * 45, 1.4, 2, 0);
      const near = out.some(b => b.pts.some(q => cells.some((c, k) => Math.hypot(q[0] - c.hx, q[1] - c.hy) < c.r * (k ? 7 : 10))));
      if (!near) {
        fibres.push(out);
        taken.push([x, y]);
      }
    }
    const seen = new Set<string>();
    cells.forEach((_, i) => {
      for (const j of nearest(i, cells.length).slice(0, 3)) {
        const key = `${Math.min(i, j)}-${Math.max(i, j)}`;
        if (seen.has(key)) continue;
        seen.add(key);
        for (let n = 0; n < 2 + ((R() * 2) | 0); n++) {
          webs.push({ a: i, b: j, p: tip(cells[i], cells[j], n), q: tip(cells[j], cells[i], n + 1), bend: (R() - 0.5) * 0.5, phase: R() * 6, twigs: twigs(R, 4, WEB_TWIGS) });
        }
      }
    });
    bends = links.map(() => R() - 0.5);
  }

  function buildMap(R: () => number) {
    const scale = Math.max(Math.min(W, H) / 800, 0.6);
    const index = new Map(nodes.map((n, i) => [n.id, i]));
    cells = nodes.map(node => {
      const spot = spots.get(node.id)!;
      const seed = createRandom(hashText(node.id) + 11);
      const cell = makeCell(seed, node.id, node.label, spot.x * W, spot.y * H, spot.r * 0.85 * scale, bornAt.get(node.id) ?? 0);
      cell.z = spot.z;
      cell.tint = TINTS[node.origin ?? 'initial'];
      if (spot.parent) cell.dur = 2.3;
      return cell;
    });
    links = [];
    for (const { source, target } of edges) {
      const a = index.get(source);
      const b = index.get(target);
      if (a !== undefined && b !== undefined && a !== b) links.push([a, b]);
    }
    reachOut(R);
    const roots = nodes.filter(n => !spots.get(n.id)!.parent).length;
    cells.forEach((cell, i) => {
      const parent = spots.get(cell.id)!.parent;
      if (parent !== undefined && index.has(parent)) {
        const p = index.get(parent)!;
        addFork(R, i, p, p, i % 2);
      } else if (roots > 1) {
        const near = nearest(i, roots);
        const second = near[1] ?? near[0];
        addFork(R, i, near[0], second, 0);
        addFork(R, i, second, R() < 0.5 ? second : (near[2] ?? second), 2);
      }
    });
    for (let i = 0; i < 10; i++) {
      for (let j = 0; j < 6; j++) {
        const out: Branch[] = [];
        branch(R, out, ((i + R()) * W) / 10, 70 + ((j + R()) * (H - 70)) / 6, R() * 6.28, 7 + R() * 11, 1, 1, 0);
        fibres.push(out);
      }
    }
  }

  function build() {
    forks = [];
    webs = [];
    fibres = [];
    sparks = [];
    timers.forEach(clearTimeout);
    timers = [];
    backdropKey = '';
    if (!map) return buildHome();
    const R = createRandom(23);
    buildMap(R);
    bends = links.map(() => R() - 0.5);
  }

  function resize() {
    const d = Math.min(devicePixelRatio, 2);
    W = canvas.clientWidth;
    H = canvas.clientHeight;
    canvas.width = W * d;
    canvas.height = H * d;
    screen.setTransform(d, 0, 0, d, 0, 0);
    build();
  }

  // ── Movimento ─────────────────────────────────────────────

  function fire(i: number, power: number, from: number) {
    links.forEach(([a, b], j) => {
      const to = a === i ? b : b === i ? a : -1;
      if (to < 0 || to === from) return;
      sparks.push({ j, rev: b === i, from: i, to, k: 0, power });
    });
  }

  const nearAngle = (a: number, b: number) => a + Math.atan2(Math.sin(b - a), Math.cos(b - a));

  /** Continua de frente: só uma giradinha para o lado do neurônio. */
  function faceFront(c: Cell) {
    yawT = nearAngle(drag, c.hx > W / 2 ? -0.14 : 0.14);
    pitchT = nearAngle(pitch, c.hy > H / 2 ? 0.08 : -0.08);
    spinY = spinX = 0;
    touched = true;
  }

  function clearSelection() {
    if (sel >= 0) zoomT = 0.7;
    sel = -1;
  }

  function select(id: string | null) {
    const i = id === null ? -1 : cells.findIndex(c => c.id === id);
    if (i < 0) return clearSelection();
    if (i === sel) return;
    sel = i;
    frameSet = null;
    const c = cells[i];
    faceFront(c);
    fly = 2;
    zoomT = Math.max(1, Math.min(2, (1.5 * (1100 + c.z)) / 1100));
    c.flash = clock();
    c.power = 1;
    c.fired = true;
    fire(i, 1, -1);
  }

  /** `key` identifica a busca: a mesma busca só cresce, uma busca nova redesenha tudo. */
  function setGraph(nextNodes: SceneNode[], nextEdges: SceneEdge[], key: string) {
    const known = new Set(spots.keys());
    const expansion = key === search && known.size > 0;
    search = key;
    nodes = nextNodes;
    edges = nextEdges;
    spots = placeNodes(expansion ? spots : new Map(), nodes, edges);

    if (!expansion) {
      // Busca nova: tudo nasce de novo, um depois do outro.
      epoch = performance.now();
      bornAt.clear();
      nodes.forEach((n, i) => bornAt.set(n.id, i * 0.16));
      sel = -1;
      frameSet = null;
      panX = panY = 0;
      // A tela inicial é plana e em tamanho real; só o mapa começa afastado.
      zoom = zoomT = map ? 0.7 : 1;
      drag = pitch = yawT = pitchT = spinY = spinX = 0;
      touched = false;
      if (map) build();
      return;
    }

    const age = clock();
    const fresh = nodes.filter(n => !known.has(n.id));
    fresh.forEach((n, i) => bornAt.set(n.id, age + 0.5 + i * 0.6));
    if (!map) return;
    const glows = new Map(cells.map(c => [c.id, c.glow]));
    sel = -1;
    build();
    cells.forEach(c => (c.glow = glows.get(c.id) ?? 0));
    const parents = fresh.map(n => spots.get(n.id)!.parent);
    const origin = fresh.length ? cells.findIndex(c => c.id === parents[0]) : -1;
    if (origin < 0) return;
    // Enquadra a ideia de origem junto das que estão brotando.
    frameSet = [origin, ...fresh.map(n => cells.findIndex(c => c.id === n.id))];
    faceFront(cells[origin]);
    fly = 3;
    timers.push(window.setTimeout(() => fire(origin, 1, -1), 2600));
  }

  function setView(isMap: boolean) {
    if (map === isMap) return;
    map = isMap;
    sel = -1;
    frameSet = null;
    panX = panY = shift = 0;
    zoom = zoomT = map ? 0.7 : 1;
    drag = pitch = yawT = pitchT = spinY = spinX = 0;
    touched = false;
    if (!map) {
      epoch = performance.now();
      spots = new Map();
      nodes = [];
      edges = [];
      search = '';
    }
    build();
  }

  // ── Desenho ───────────────────────────────────────────────

  /** Ponto k (0 a 1) do axônio entre dois neurônios; ondula devagar e para antes de encostar. */
  function axon(j: number, k: number, t: number): Point {
    const A = cells[links[j][0]];
    const B = cells[links[j][1]];
    const dx = B.x - A.x;
    const dy = B.y - A.y;
    const d = Math.hypot(dx, dy) || 1;
    const q0 = (A.r * 0.7) / d;
    const q = q0 + k * (1 - (B.r * 2) / d - q0);
    const arc = Math.sin(q * Math.PI);
    const off = arc * (bends[j] * d * 0.32 + Math.sin(q * 9 - t * 0.9 + j) * 4);
    const s2 = Math.sin(q * 6.283) * d * 0.04;
    const z = A.z + (B.z - A.z) * q + arc * ((j % 2 ? 1 : -1) * d * 0.18 + Math.sin(q * 6 + t * 0.7 + j) * 12);
    const [x, y] = project(A.x + dx * q - (dy / d) * (off + s2), A.y + dy * q + (dx / d) * (off + s2), z);
    return [x + arc * lagX * 44, y + arc * lagY * 44];
  }

  function drawVines(t: number, paint: string | CanvasGradient, alpha: number, onlyNearLight: boolean) {
    g.strokeStyle = paint;
    g.globalAlpha = alpha;
    const end = (c: Cell, [px, py, , d, z]: number[]): Point => {
      const [x, y] = turn(px, py, z);
      return [c.sx + (x + lagX * d * 0.2) * c.f, c.sy + (y + lagY * d * 0.2) * c.f];
    };
    // Só entram os fios cuja área encosta na luz.
    const far = (pts: Point[]) => {
      if (!onlyNearLight) return false;
      const xs = pts.map(p => p[0]);
      const ys = pts.map(p => p[1]);
      const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
      const m = 90 + (x1 - x0 + y1 - y0) * 0.4;
      return lx < x0 - m || lx > x1 + m || ly < y0 - m || ly > y1 + m;
    };
    const lag: Point = [lagX, lagY];

    for (const w of forks) {
      const A = cells[w.a];
      const grow = clamp((t - A.born - 0.9) / (A.dur || 1.6));
      if (!grow) continue;
      const a = end(A, w.p);
      const ends = w.prongs.map(o => end(cells[o.to], o.q));
      if (far([a, ...ends])) continue;
      const middle: Point = [(ends[0][0] + ends[1][0]) / 2, (ends[0][1] + ends[1][1]) / 2];
      const fork = vine(a, middle, w.bend, w.phase, t, lag)(w.split);
      strand(g, vine(a, fork, w.bend, w.phase, t, lag), clamp(grow * 2), 1.1, w.twigs);
      if (grow <= 0.5) continue;
      w.prongs.forEach((o, m) => strand(g, vine(fork, ends[m], o.bend, w.phase + m * 3, t, lag), (grow - 0.5) * 2, 0.7, o.twigs));
      g.beginPath();
      g.fillStyle = paint;
      g.arc(fork[0], fork[1], 1.4, 0, 7);
      g.fill();
    }

    for (const w of webs) {
      const A = cells[w.a];
      const B = cells[w.b];
      const grow = clamp((t - Math.max(A.born, B.born) - 0.9) / 1.2);
      if (!grow) continue;
      const a = end(A, w.p);
      const b = end(B, w.q);
      if (far([a, b])) continue;
      strand(g, vine(a, b, w.bend, w.phase, t, lag), grow, 0.8, w.twigs);
    }
  }

  function drawFibres(t: number, p: Palette) {
    const trace = (f: Branch[], i: number, sway: number) => {
      for (const b of f) limb(g, sway ? flatLens : { ...flatLens, sway: 0 }, b.pts, t, i, 1e9);
    };
    if (map) {
      // No mapa o fundo é parado: desenhado uma vez e reaproveitado como imagem.
      const key = [p.ink, epoch, canvas.width, canvas.height].join();
      if (key !== backdropKey) {
        backdropKey = key;
        backdrop.width = canvas.width;
        backdrop.height = canvas.height;
        g = backdrop.getContext('2d')!;
        g.setTransform(canvas.width / W, 0, 0, canvas.height / H, 0, 0);
        g.fillStyle = p.ink;
        g.globalAlpha = 0.13;
        fibres.forEach((f, i) => trace(f, i, 0));
        g = screen;
      }
      g.globalAlpha = 1;
      g.drawImage(backdrop, 0, 0, W, H);
    }
    const sway = map ? 0 : SWAY;
    fibres.forEach((f, i) => {
      if (!map) {
        g.fillStyle = p.ink;
        g.globalAlpha = 0.16;
        trace(f, i, sway);
      }
      const [x, y] = f[0].pts[0];
      if (mx > -900 && Math.hypot(x - lx, y - ly) < 260) {
        g.fillStyle = lamp(g, p.pulse, lx, ly, 100);
        g.globalAlpha = 0.55;
        trace(f, i, sway);
      }
      const on = still ? 0 : Math.max(0, Math.sin(t * 0.5 + i * 2.4)) ** 8;
      if (on > 0.02) {
        g.fillStyle = p.pulse;
        g.globalAlpha = on * (map ? 0.3 : 0.5);
        trace(f, i, sway);
      }
    });
  }

  function drawLinks(t: number, p: Palette) {
    links.forEach(([a, b], j) => {
      const child = cells[b];
      const grown = child.dur ? clamp((t - child.born + 0.4) / 1.5) : clamp((t - cells[a].born - 0.4) / 1.1);
      if (!grown) return;
      const base = cells[a].r * 0.05;
      g.strokeStyle = g.fillStyle = p.ink;
      g.globalAlpha = 0.3;
      const path: Point[] = [axon(j, 0, t)];
      for (let i = 1; i <= 40 * grown; i++) path.push(axon(j, i / 40, t));
      // Oito trechos de espessura em vez de quarenta traços.
      for (let s = 0; s < path.length - 1; s += 5) {
        const stop = Math.min(s + 5, path.length - 1);
        g.lineWidth = base * (1 - (s + stop) / 80) ** 2 + 0.7;
        g.beginPath();
        g.moveTo(...path[s]);
        for (let i = s + 1; i <= stop; i++) g.lineTo(...path[i]);
        g.stroke();
      }
      if (mx > -900 && path.some(([x, y]) => Math.abs(x - lx) < 95 && Math.abs(y - ly) < 95)) {
        g.strokeStyle = lamp(g, p.pulse, lx, ly, 85);
        g.globalAlpha = 0.45;
        g.lineWidth = 1;
        g.beginPath();
        path.forEach((q, i) => (i ? g.lineTo(...q) : g.moveTo(...q)));
        g.stroke();
        g.strokeStyle = p.ink;
        g.globalAlpha = 0.3;
      }
      if (grown < 1) return;
      const tail = axon(j, 1, t);
      const before = axon(j, 0.94, t);
      const dir = Math.atan2(tail[1] - before[1], tail[0] - before[0]);
      for (const off of [-0.85, 0.05, 0.9]) {
        const x = tail[0] + Math.cos(dir + off) * 9;
        const y = tail[1] + Math.sin(dir + off) * 9;
        g.lineWidth = 0.6;
        g.beginPath();
        g.moveTo(...before);
        g.quadraticCurveTo(tail[0], tail[1], x, y);
        g.stroke();
        g.beginPath();
        g.arc(x, y, 1.2, 0, 7);
        g.fill();
      }
      // Em repouso, um impulso calmo percorre cada ligação de tempos em tempos.
      const k = (t * 0.2 + j * 0.37) % 1.5;
      if (k < 1 && !still) {
        g.fillStyle = p.pulse;
        for (let n = 10; n >= 0; n--) {
          g.globalAlpha = (1 - n / 11) * 0.85 * Math.min(1, Math.sin(k * Math.PI) * 3);
          g.beginPath();
          g.arc(...axon(j, clamp(k - n * 0.012), t), 3.6 - n * 0.24, 0, 7);
          g.fill();
        }
      }
    });
  }

  /** Impulsos em viagem: cauda de cometa; na chegada o vizinho dá um clarão. */
  function drawSparks(t: number, dt: number, p: Palette) {
    g.fillStyle = p.pulse;
    sparks = sparks.filter(s => {
      s.k += dt * 0.36;
      const head = ease(clamp(s.k));
      for (let n = 16; n >= 0; n--) {
        const k = ease(clamp(s.k - n * 0.018));
        const [x, y] = axon(s.j, s.rev ? 1 - k : k, t);
        g.globalAlpha = (1 - n / 17) * s.power;
        g.beginPath();
        g.arc(x, y, (5.5 - n * 0.28) * (0.6 + s.power * 0.4), 0, 7);
        g.fill();
      }
      const [x, y] = axon(s.j, s.rev ? 1 - head : head, t);
      g.globalAlpha = s.power;
      g.fillStyle = halo(g, `${p.pulse}99`, x, y, 26);
      g.fillRect(x - 26, y - 26, 52, 52);
      g.fillStyle = p.pulse;
      if (s.k < 1) return true;
      const c = cells[s.to];
      c.flash = t;
      c.power = s.power;
      if (s.power > 0.6) timers.push(window.setTimeout(() => fire(s.to, 0.4, s.from), 900));
      return false;
    });
  }

  function drawCells(t: number, p: Palette, hot: number) {
    const order = cells.map((c, i) => [c, i] as const).sort((a, b) => a[0].f - b[0].f);
    for (const [c, i] of order) {
      const age = t - c.flash;
      const flash = age < 3 ? Math.sin(clamp(age / 3) * Math.PI) * c.power * 0.75 : 0;
      const idle = still ? 0 : Math.max(0, Math.sin(t * 0.42 + c.phase * 3)) ** 10 * 0.3;
      const lit = Math.max(ease(c.glow) * 0.85, flash, idle);
      const grow = ease(clamp((t - c.born) / (c.dur || 1.3)));
      if (!grow) continue;
      const scale = c.f * (1 + lit * 0.02);
      g.save();
      g.translate(c.sx, c.sy);
      g.scale(scale, scale);
      if (lit > 0.01) {
        const rr = c.reach * (0.6 + lit * 0.6);
        g.globalAlpha = lit;
        g.fillStyle = halo(g, `${p.pulse}38`, 0, 0, rr);
        g.beginPath();
        g.arc(0, 0, rr, 0, 7);
        g.fill();
      }
      const view = lens(SWAY);
      const bodyScale = clamp((t - c.born) / (c.dur ? c.dur * 0.4 : 0.5));
      const paint = (color: string | CanvasGradient, limit: number, alpha: number) =>
        paintNeuron(g, view, c, t, { color, limit, alpha, bodyScale, glow: c.glow });
      paint(c.tint ?? p.ink, c.reach * grow, 0.9 * clamp(1 - (1 - c.f / zoom) * 2));
      if (mx > -900 && Math.hypot(lx - c.sx, ly - c.sy) < c.reach * c.f * 1.2 + 90) {
        paint(lamp(g, p.pulse, (lx - c.sx) / scale, (ly - c.sy) / scale, 85 / scale), c.reach * grow, 0.65);
      }
      // A luz sobe do corpo para as pontas.
      const front = Math.max(c.glow, flash ? clamp(age / 1.5) : 0, idle ? 1 : 0);
      if (lit > 0.01) paint(p.pulse, c.reach * ease(front) + 1, Math.min(1, lit * 1.4));
      stipple(g, c, p.paper);
      if (age >= 0 && age < 2.6) {
        g.strokeStyle = p.pulse;
        g.globalAlpha = (1 - age / 2.6) * c.power * 0.35;
        g.lineWidth = 1.2;
        g.beginPath();
        g.arc(0, 0, c.r + (age / 2.6) * c.reach, 0, 7);
        g.stroke();
      }
      g.restore();
      drawName(t, p, c, i === 0, hot === i || sel === i);
    }
  }

  function drawName(t: number, p: Palette, c: Cell, main: boolean, active: boolean) {
    if (!c.name) return;
    const seen = clamp((t - c.born - 0.6) / (c.dur ? 1.2 : 0.8));
    if (!seen) return;
    g.font = `${main ? 700 : 500} ${main ? 17 : 14}px "Figtree Variable", system-ui, sans-serif`;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    const y = c.sy + (c.r * 2.6 + 20) * c.f;
    const wide = g.measureText(c.name).width + 20;
    g.globalAlpha = seen * 0.9;
    g.fillStyle = p.paper;
    g.beginPath();
    g.roundRect(c.sx - wide / 2, y - 13, wide, 26, 13);
    g.fill();
    if (active) {
      g.strokeStyle = p.pulse;
      g.lineWidth = 1;
      g.stroke();
    }
    g.globalAlpha = seen;
    g.fillStyle = active ? p.pulse : p.name;
    g.fillText(c.name, c.sx, y + 1);
    g.textBaseline = 'alphabetic';
  }

  function moveCamera(now: number, dt: number) {
    amt += ((map ? 1 : 0) - amt) * Math.min(1, dt * 2.5);
    if (!map) amt = 0;
    if (!touched) yawT = still ? 0 : Math.sin(now / 7000) * 0.35;
    if (!dragging) {
      yawT += spinY * dt;
      pitchT += spinX * dt;
      const fade = Math.exp(-dt * 2.2);
      spinY *= fade;
      spinX *= fade;
    }
    fly = Math.max(0, fly - dt);
    zoom += (zoomT - zoom) * (1 - Math.exp(-dt * 2.6));
    const soft = 1 - Math.exp(-dt * (fly ? 2.4 : 5));
    const y0 = drag;
    const p0 = pitch;
    drag += (yawT - drag) * soft;
    pitch += (pitchT - pitch) * soft;
    // Velocidade suavizada: as pontas e os fios ficam um pouco para trás e depois se acomodam.
    if (dt) {
      const s = 1 - Math.exp(-dt * 4);
      yawV += (Math.max(-2, Math.min(2, (drag - y0) / dt)) - yawV) * s;
      pitchV += (Math.max(-2, Math.min(2, (pitch - p0) / dt)) - pitchV) * s;
    }
    lagX = still ? 0 : yawV;
    lagY = still ? 0 : pitchV;
    cy = Math.cos(amt * drag);
    sy = Math.sin(amt * drag);
    cp = Math.cos(amt * pitch);
    sp = Math.sin(amt * pitch);

    let tx = 0;
    let ty = 0;
    const flatten = (i: number): Point => {
      const n = cells[i];
      const [X, Y, Z] = turn(n.x - W / 2, n.y - H / 2, n.z);
      const f = 1100 / Math.max(350, 1100 + Z * amt);
      return [X * f, Y * f];
    };
    if (sel >= 0 && map) {
      const [X, Y] = flatten(sel);
      tx = -X * zoom;
      ty = -Y * zoom;
    }
    if (frameSet && map) {
      const pts = frameSet.map(flatten);
      const xs = pts.map(v => v[0]);
      const ys = pts.map(v => v[1]);
      const x0 = Math.min(...xs), x1 = Math.max(...xs), top = Math.min(...ys), bottom = Math.max(...ys);
      zoomT = Math.max(0.35, Math.min(0.75, (W - 260) / (x1 - x0 + 160), (H - 280) / (bottom - top + 160)));
      tx = (-(x0 + x1) / 2) * zoom;
      ty = (-(top + bottom) / 2) * zoom;
    }
    const k = 1 - Math.exp(-dt * (frameSet ? 2.6 : 3));
    panX += (tx - panX) * k;
    panY += (ty - panY) * k;
    shift += ((sel >= 0 && W > 800 ? 215 : 0) - shift) * Math.min(1, dt * 4);
  }

  const cellAt = (x: number, y: number, min = 0) => {
    let best = -1;
    let distance = Infinity;
    cells.forEach((c, i) => {
      const d = Math.hypot(c.sx - x, c.sy - y);
      if (d < distance && d < Math.max(min, c.r * 3 * c.f)) {
        distance = d;
        best = i;
      }
    });
    return best;
  };

  function frame(now: number) {
    raf = requestAnimationFrame(frame);
    const t = still ? 99 : clock();
    const dt = Math.min(0.05, (now - last) / 1000 || 0);
    last = now;
    // Coberto pela vista em texto: não há o que desenhar.
    coveredFor = covered ? coveredFor + dt : 0;
    if (coveredFor > 0.5) return;

    const p = readPalette();
    g.clearRect(0, 0, W, H);
    g.lineCap = g.lineJoin = 'round';
    // A luz segue o mouse com um leve atraso.
    lx += (mx - lx) * Math.min(1, dt * 14);
    ly += (my - ly) * Math.min(1, dt * 14);
    if (mx > -900) {
      g.globalAlpha = 0.07;
      g.fillStyle = lamp(g, p.pulse, lx, ly, 85);
      g.fillRect(lx - 85, ly - 85, 170, 170);
    }
    for (const c of cells) {
      c.x = c.hx + (still ? 0 : Math.sin(t * 0.45 + c.phase) * 7);
      c.y = c.hy + (still ? 0 : Math.cos(t * 0.37 + c.phase * 2) * 7);
    }
    moveCamera(now, dt);
    for (const c of cells) [c.sx, c.sy, c.f] = project(c.x, c.y, c.z);

    const hot = cellAt(mx, my);
    canvas.style.cursor = hot >= 0 ? 'pointer' : map ? 'grab' : '';
    // Acende devagar com o mouse e apaga mais devagar ainda.
    cells.forEach((c, i) => {
      const on = hot === i || sel === i;
      c.glow = clamp(c.glow + dt * (on ? 0.38 : -0.3));
      c.hover = on ? c.hover + dt : 0;
      if (on && c.glow > 0.7 && (!c.fired || c.hover > 7)) {
        fire(i, 1, -1);
        c.fired = true;
        c.hover = c.glow;
      }
      if (!on && c.glow < 0.1) c.fired = false;
    });

    drawFibres(t, p);
    drawVines(t, p.ink, 0.4, false);
    if (mx > -900) drawVines(t, lamp(g, p.pulse, lx, ly, 90), 0.6, true);
    drawLinks(t, p);
    drawSparks(t, dt, p);
    drawCells(t, p, hot);
    g.globalAlpha = 1;
  }

  // ── Entrada ───────────────────────────────────────────────

  const zoomTo = (z: number) => {
    frameSet = null;
    zoomT = map ? Math.max(0.35, Math.min(3, z)) : 1;
  };

  const onMove = (e: PointerEvent) => {
    mx = e.clientX;
    my = e.clientY;
    if (!dragging || !map) return;
    const dx = (e.clientX - dragging[0]) * 0.006;
    const dy = (e.clientY - dragging[1]) * 0.006;
    const now = performance.now();
    const dt = Math.max(0.016, (now - dragging[2]) / 1000);
    touched = true;
    frameSet = null;
    yawT += dx;
    pitchT += dy;
    spinY = Math.max(-2.5, Math.min(2.5, dx / dt));
    spinX = Math.max(-2.5, Math.min(2.5, dy / dt));
    dragging = [e.clientX, e.clientY, now];
  };
  const onLeave = () => {
    mx = my = -999;
  };
  const onDown = (e: PointerEvent) => {
    spinY = spinX = 0;
    press = [e.clientX, e.clientY];
    dragging = [e.clientX, e.clientY, performance.now()];
    canvas.setPointerCapture(e.pointerId);
  };
  const onRelease = () => {
    dragging = null;
  };
  /** Clique é apertar e soltar sem arrastar. */
  const onClick = (e: PointerEvent) => {
    if (!press || !map || Math.hypot(e.clientX - press[0], e.clientY - press[1]) > 6) return;
    const i = cellAt(e.clientX, e.clientY, 30);
    if (i < 0) callbacks.onDeselect();
    else callbacks.onSelect(cells[i].id);
  };
  const onWheel = (e: WheelEvent) => {
    e.preventDefault();
    zoomTo(zoomT * Math.exp(-e.deltaY * 0.0012));
  };

  addEventListener('resize', resize);
  addEventListener('pointermove', onMove);
  addEventListener('pointerup', onRelease);
  addEventListener('pointercancel', onRelease);
  document.addEventListener('mouseleave', onLeave);
  canvas.addEventListener('pointerdown', onDown);
  canvas.addEventListener('pointerup', onClick);
  canvas.addEventListener('wheel', onWheel, { passive: false });
  resize();
  raf = requestAnimationFrame(frame);

  return {
    setGraph,
    setView,
    select,
    setCovered: (value: boolean) => {
      covered = value;
    },
    zoomIn: () => zoomTo(zoomT * 1.25),
    zoomOut: () => zoomTo(zoomT / 1.25),
    /** Volta o mapa para como abriu. */
    recentre: () => {
      clearSelection();
      frameSet = null;
      touched = true;
      spinY = spinX = 0;
      fly = 2;
      zoomT = 0.7;
      yawT = nearAngle(drag, 0);
      pitchT = nearAngle(pitch, 0);
    },
    isOverNeuron: (x: number, y: number) => cellAt(x, y) >= 0,
    destroy: () => {
      cancelAnimationFrame(raf);
      timers.forEach(clearTimeout);
      removeEventListener('resize', resize);
      removeEventListener('pointermove', onMove);
      removeEventListener('pointerup', onRelease);
      removeEventListener('pointercancel', onRelease);
      document.removeEventListener('mouseleave', onLeave);
      canvas.removeEventListener('pointerdown', onDown);
      canvas.removeEventListener('pointerup', onClick);
      canvas.removeEventListener('wheel', onWheel);
    },
  };
}

export type Scene = ReturnType<typeof createScene>;
