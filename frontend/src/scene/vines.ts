import type { Point } from './pen';

/** Raminho preso a um fio: posição no fio, ângulo e comprimento. */
export type Twig = [number, number, number];

export type Curve = (k: number) => Point;

/** Curva ondulada entre dois pontos da tela. */
export function vine(a: Point, b: Point, bend: number, phase: number, t: number, lag: Point = [0, 0]): Curve {
  const dx = b[0] - a[0];
  const dy = b[1] - a[1];
  const len = Math.hypot(dx, dy) || 1;
  const nx = -dy / len;
  const ny = dx / len;
  return k => {
    const arc = Math.sin(k * Math.PI);
    const off = arc * (bend * len * 0.6 + Math.sin(k * 8 + phase + t * 0.6) * 7) + Math.sin(k * 6.283) * bend * len * 0.18;
    return [a[0] + dx * k + nx * off + arc * lag[0] * 24, a[1] + dy * k + ny * off + arc * lag[1] * 24];
  };
}

/** Desenha um fio até `grow` (0 a 1), com seus raminhos bifurcados. */
export function strand(g: CanvasRenderingContext2D, at: Curve, grow: number, width: number, twigs: Twig[]): void {
  g.lineWidth = width;
  g.beginPath();
  g.moveTo(...at(0));
  for (let n = 1; n <= 22 * grow; n++) g.lineTo(...at(n / 22));
  g.stroke();
  g.lineWidth = width * 0.7;
  g.beginPath();
  for (const [k, side, l] of twigs) {
    if (k > grow) continue;
    const p = at(k);
    const q = at(k + 0.04);
    const an = Math.atan2(q[1] - p[1], q[0] - p[0]) + side;
    const mx = p[0] + Math.cos(an) * l * 0.6;
    const my = p[1] + Math.sin(an) * l * 0.6;
    g.moveTo(...p);
    g.quadraticCurveTo(mx, my, p[0] + Math.cos(an + side * 0.4) * l, p[1] + Math.sin(an + side * 0.4) * l);
    g.moveTo(mx, my);
    g.lineTo(mx + Math.cos(an - side * 0.6) * l * 0.45, my + Math.sin(an - side * 0.6) * l * 0.45);
  }
  g.stroke();
}
