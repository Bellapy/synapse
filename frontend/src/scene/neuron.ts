import { SWAY } from './pen';

/** x, y, espessura, distância até o corpo celular, profundidade. */
export type BranchPoint = [number, number, number, number, number];
type Spine = [number, number, number, number, number, number];

export interface Branch {
  pts: BranchPoint[];
  spines: Spine[];
}

export interface Neuron {
  br: Branch[];
  soma: number[];
  dots: [number, number][];
  reach: number;
  r: number;
  phase: number;
}

/** Projeção de um ponto do neurônio na tela (rotação 3D) e atraso das pontas ao girar. */
export interface Lens {
  turn: (x: number, y: number, z: number) => [number, number, number];
  lagX: number;
  lagY: number;
  sway: number;
}

export const FLAT: Lens = { turn: (x, y, z) => [x, y, z], lagX: 0, lagY: 0, sway: SWAY };

type Random = () => number;

/** Um dendrito: galho que afina e se divide de forma desigual. */
export function branch(
  R: Random, out: Branch[], x: number, y: number, a: number,
  len: number, w: number, depth: number, dist: number, z0 = 0,
): void {
  const steps = 9;
  const pts: BranchPoint[] = [];
  const curl = (R() - 0.5) * 0.2;
  const end = depth ? w * 0.55 : 0.3;
  const dz = (R() - 0.5) * len * 1.3;
  for (let i = 0; i <= steps; i++) {
    const k = i / steps;
    pts.push([x, y, w + (end - w) * k, dist + len * k, z0 + dz * k]);
    if (i < steps) {
      a += curl + (R() - 0.5) * 0.4;
      x += (Math.cos(a) * len) / steps;
      y += (Math.sin(a) * len) / steps;
    }
  }
  const spines: Spine[] = [];
  for (let i = 1; i < steps; i++) {
    if (R() >= 0.28) continue;
    const s = a + (R() < 0.5 ? 1.5 : -1.5);
    const q = pts[i];
    const l = 1.5 + R() * 2.5;
    spines.push([q[0], q[1], q[0] + Math.cos(s) * l, q[1] + Math.sin(s) * l, q[3], q[4]]);
  }
  out.push({ pts, spines });
  if (depth > 0) {
    const side = R() < 0.5 ? 1 : -1;
    branch(R, out, x, y, a + side * (0.15 + R() * 0.3), len * (0.65 + R() * 0.25), end, depth - 1, dist + len, z0 + dz);
    branch(R, out, x, y, a - side * (0.55 + R() * 0.55), len * (0.35 + R() * 0.35), end * 0.75, depth - 1, dist + len, z0 + dz);
  }
}

/** Corpo celular e dendritos principais de um neurônio de raio `r`. */
export function buildNeuron(R: Random, r: number, named: boolean): Neuron {
  const br: Branch[] = [];
  const roots: number[] = [];
  const count = named ? 7 + ((R() * 2) | 0) : 5 + ((R() * 2) | 0);
  let a = R() * 6.28;
  for (let i = 0; i < count; i++) {
    a += (6.28 / count) * (0.55 + R() * 0.9);
    roots.push(a);
    const len = r * 2.7 * (0.55 + R() * 1.1);
    branch(R, br, Math.cos(a) * r * 0.5, Math.sin(a) * r * 0.5, a, len, r * 0.34 * (0.6 + R() * 0.7), 3, 0);
  }
  // Corpo irregular que se alonga para dentro de cada dendrito.
  const soma = Array.from({ length: 28 }, (_, i) => {
    const angle = (i / 28) * 6.283;
    let f = 0;
    for (const q of roots) f = Math.max(f, Math.max(0, Math.cos(angle - q)) ** 10);
    return r * (0.5 * (0.6 + R() * 0.28) + f * 0.42);
  });
  const reach = Math.max(...br.map(b => b.pts[9][3]));
  const dots = Array.from({ length: 70 }, (): [number, number] => {
    const angle = R() * 6.28;
    const d = Math.sqrt(R()) * r * 0.55;
    return [Math.cos(angle) * d, Math.sin(angle) * d];
  });
  return { br, soma, dots, reach, r, phase: R() * 6 };
}

/** Galho cheio, mais grosso na base. `limit` recorta até onde o crescimento (ou a luz) já chegou. */
export function limb(
  g: CanvasRenderingContext2D, lens: Lens, pts: BranchPoint[], t: number, phase: number, limit: number,
): void {
  const left: [number, number][] = [];
  const right: [number, number][] = [];
  for (let i = 0; i < pts.length; i++) {
    const [px, py, w, d, z] = pts[i];
    if (d > limit) break;
    const [tx, ty] = lens.turn(px, py, z);
    const next = pts[Math.min(i + 1, pts.length - 1)];
    const prev = pts[Math.max(i - 1, 0)];
    const [ax, ay] = lens.turn(next[0] - prev[0], next[1] - prev[1], next[4] - prev[4]);
    const an = Math.atan2(ay, ax) + 1.5708;
    const x = tx + lens.lagX * d * 0.2 + Math.sin(t * 0.9 + d * 0.028 + phase) * d * lens.sway;
    const y = ty + lens.lagY * d * 0.2 + Math.cos(t * 0.7 + d * 0.024 + phase) * d * lens.sway;
    left.push([x + (Math.cos(an) * w) / 2, y + (Math.sin(an) * w) / 2]);
    right.push([x - (Math.cos(an) * w) / 2, y - (Math.sin(an) * w) / 2]);
  }
  if (left.length < 2) return;
  g.beginPath();
  g.moveTo(...left[0]);
  for (const q of left) g.lineTo(...q);
  for (let i = right.length - 1; i >= 0; i--) g.lineTo(...right[i]);
  g.closePath();
  g.fill();
}

function soma(g: CanvasRenderingContext2D, neuron: Neuron, scale: number, t: number, glow: number) {
  const n = neuron.soma.length;
  const P = neuron.soma.map((r, i): [number, number] => {
    const a = (i / n) * 6.283;
    const v = r * scale * (1 + Math.sin(t * 1.6 + a * 2 + neuron.phase) * 0.03 + glow * 0.08);
    return [Math.cos(a) * v, Math.sin(a) * v];
  });
  const mid = (i: number): [number, number] => [(P[i][0] + P[(i + 1) % n][0]) / 2, (P[i][1] + P[(i + 1) % n][1]) / 2];
  g.beginPath();
  g.moveTo(...mid(n - 1));
  for (let i = 0; i < n; i++) g.quadraticCurveTo(...P[i], ...mid(i));
  g.fill();
}

interface PaintOptions {
  color: string | CanvasGradient;
  alpha: number;
  limit: number;
  bodyScale: number;
  glow?: number;
}

/** Pinta dendritos, espinhas e corpo na origem do contexto. */
export function paintNeuron(
  g: CanvasRenderingContext2D, lens: Lens, neuron: Neuron, t: number,
  { color, alpha, limit, bodyScale, glow = 0 }: PaintOptions,
): void {
  g.fillStyle = g.strokeStyle = color;
  g.globalAlpha = alpha;
  g.lineWidth = 0.9;
  for (const b of neuron.br) limb(g, lens, b.pts, t, neuron.phase, limit);
  // Espinhas num único traçado: centenas de chamadas viram duas.
  const tips: number[] = [];
  g.beginPath();
  for (const b of neuron.br) {
    for (const [a1, b1, a2, b2, d, z] of b.spines) {
      if (d > limit) continue;
      const [u1, v1] = lens.turn(a1, b1, z);
      const [u2, v2] = lens.turn(a2, b2, z);
      const ox = lens.lagX * d * 0.2 + Math.sin(t * 0.9 + d * 0.028 + neuron.phase) * d * lens.sway;
      const oy = lens.lagY * d * 0.2 + Math.cos(t * 0.7 + d * 0.024 + neuron.phase) * d * lens.sway;
      g.moveTo(u1 + ox, v1 + oy);
      g.lineTo(u2 + ox, v2 + oy);
      tips.push(u2 + ox, v2 + oy);
    }
  }
  g.stroke();
  g.beginPath();
  for (let n = 0; n < tips.length; n += 2) {
    g.moveTo(tips[n] + 0.8, tips[n + 1]);
    g.arc(tips[n], tips[n + 1], 0.8, 0, 7);
  }
  g.fill();
  soma(g, neuron, bodyScale, t, glow);
}

/** Pontilhado claro no corpo, como numa gravura. */
export function stipple(g: CanvasRenderingContext2D, neuron: Neuron, paper: string): void {
  g.fillStyle = paper;
  g.globalAlpha = 0.75;
  for (const [x, y] of neuron.dots) g.fillRect(x, y, 1.3, 1.3);
}
