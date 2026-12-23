/** Utilidades de desenho compartilhadas: sorteio com semente, curvas e estado da caneta. */

export type Point = [number, number];

/** Sorteio com semente: o desenho de uma ideia é sempre o mesmo, como uma ilustração. */
export function createRandom(seed: number): () => number {
  let state = Math.abs(Math.trunc(seed)) % 2147483647 || 1;
  return () => (state = (state * 16807) % 2147483647) / 2147483647;
}

export function hashText(text: string): number {
  let hash = 7;
  for (let i = 0; i < text.length; i++) hash = (hash * 31 + text.charCodeAt(i)) | 0;
  return Math.abs(hash);
}

export const clamp = (v: number) => Math.max(0, Math.min(1, v));
export const ease = (v: number) => v * v * (3 - 2 * v);

/** Balanço das pontas, proporcional à distância até o corpo celular. */
export const SWAY = 0.008;

export interface Palette {
  ink: string;
  pulse: string;
  paper: string;
  name: string;
}

export function readPalette(): Palette {
  const css = getComputedStyle(document.body);
  const read = (name: string) => css.getPropertyValue(name).trim();
  return { ink: read('--ink'), pulse: read('--pulse'), paper: read('--bg'), name: read('--name') };
}

/** Gradiente da luz do cursor. */
export function lamp(g: CanvasRenderingContext2D, pulse: string, x: number, y: number, r: number): CanvasGradient {
  const h = g.createRadialGradient(x, y, 0, x, y, r);
  h.addColorStop(0, pulse);
  h.addColorStop(0.45, `${pulse}aa`);
  h.addColorStop(1, `${pulse}00`);
  return h;
}

export function halo(g: CanvasRenderingContext2D, color: string, x: number, y: number, r: number): CanvasGradient {
  const h = g.createRadialGradient(x, y, 0, x, y, r);
  h.addColorStop(0, color);
  h.addColorStop(1, `${color.slice(0, 7)}00`);
  return h;
}
