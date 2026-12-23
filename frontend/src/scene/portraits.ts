/** Vista em texto: um neurônio desenhado para cada ideia e um fio que passa por todos. */
import { buildNeuron, FLAT, paintNeuron, stipple, type Neuron } from './neuron';
import { clamp, createRandom, ease, halo, hashText, lamp, readPalette, type Point } from './pen';
import { strand, vine, type Twig } from './vines';

export interface Portrait {
  canvas: HTMLCanvasElement;
  card: HTMLElement;
  id: string;
  tint?: string;
}

const threadTwigs = (n: number): Twig[] =>
  Array.from({ length: 4 }, (_, k): Twig => [0.14 + k * 0.22, (k + n) % 2 ? 1.1 : -1.1, 12 + ((n * 7 + k * 5) % 14)]);

export function animatePortraits(
  thread: HTMLCanvasElement,
  area: HTMLElement,
  list: () => Portrait[],
) {
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const cache = new Map<string, Neuron>();
  const glow = new Map<string, number>();
  const start = performance.now();
  let raf = 0;
  let mx = -999;
  let my = -999;

  const drawing = (id: string) => {
    let neuron = cache.get(id);
    if (!neuron) {
      neuron = buildNeuron(createRandom(hashText(id) + 101), 16, true);
      neuron.br.forEach(b => b.pts.forEach(p => (p[2] *= 1.7)));
      cache.set(id, neuron);
    }
    return neuron;
  };

  /** Ajusta a resolução do canvas ao tamanho na tela e o limpa. */
  const fit = (el: HTMLCanvasElement): [CanvasRenderingContext2D, number, number] => {
    const d = Math.min(devicePixelRatio, 2);
    const w = el.clientWidth;
    const h = el.clientHeight;
    if (el.width !== Math.round(w * d) || el.height !== Math.round(h * d)) {
      el.width = Math.round(w * d);
      el.height = Math.round(h * d);
    }
    const g = el.getContext('2d')!;
    g.setTransform(d, 0, 0, d, 0, 0);
    g.clearRect(0, 0, w, h);
    g.lineCap = g.lineJoin = 'round';
    return [g, w, h];
  };

  function frame(now: number) {
    raf = requestAnimationFrame(frame);
    const t = still ? 99 : (now - start) / 1000;
    const p = readPalette();
    const items = list();
    const base = area.getBoundingClientRect();
    const boxes = items.map(item => item.canvas.getBoundingClientRect());
    const centres = boxes.map((b): Point => [b.left + b.width / 2 - base.left, b.top + b.height / 2 - base.top]);

    const [line] = fit(thread);
    line.strokeStyle = p.ink;
    line.fillStyle = p.pulse;
    for (let n = 1; n < centres.length; n++) {
      const at = vine(centres[n - 1], centres[n], n % 2 ? 0.3 : -0.3, n * 2, t);
      const grow = ease(clamp(t - n * 0.12));
      if (!grow) continue;
      line.globalAlpha = 0.34;
      strand(line, at, grow, 1.3, threadTwigs(n));
      const k = (t * 0.16 + n * 0.29) % 1.4;
      if (k >= 1 || grow < 1 || still) continue;
      for (let m = 9; m >= 0; m--) {
        line.globalAlpha = (1 - m / 10) * 0.8 * Math.min(1, Math.sin(k * Math.PI) * 3);
        line.beginPath();
        line.arc(...at(clamp(k - m * 0.012)), 3.4 - m * 0.24, 0, 7);
        line.fill();
      }
    }

    items.forEach((item, n) => {
      const box = boxes[n];
      if (box.bottom < -40 || box.top > innerHeight + 40) return;
      const c = drawing(item.id);
      const [g, w, h] = fit(item.canvas);
      const near = Math.hypot(mx - box.left - w / 2, my - box.top - h / 2) < w * 0.6;
      const light = clamp((glow.get(item.id) ?? 0) + (near || item.card.matches(':hover') ? 0.035 : -0.015));
      glow.set(item.id, light);
      const grow = ease(clamp((t - n * 0.11) / 1.3));
      if (!grow) return;
      const k = (w * 0.47) / c.reach;
      g.translate(w / 2, h / 2);
      g.scale(k, k);
      if (light) {
        g.globalAlpha = light;
        g.fillStyle = halo(g, `${p.pulse}45`, 0, 0, c.reach);
        g.beginPath();
        g.arc(0, 0, c.reach, 0, 7);
        g.fill();
      }
      const paint = (color: string | CanvasGradient, limit: number, alpha: number) =>
        paintNeuron(g, FLAT, c, t, { color, limit, alpha, bodyScale: grow });
      paint(item.tint ?? p.ink, c.reach * grow, 0.92);
      if (mx > -900) paint(lamp(g, p.pulse, (mx - box.left - w / 2) / k, (my - box.top - h / 2) / k, 85 / k), c.reach * grow, 0.8);
      if (light) paint(p.pulse, c.reach * ease(light) + 1, light);
      stipple(g, c, p.paper);
    });
  }

  const onMove = (e: PointerEvent) => {
    mx = e.clientX;
    my = e.clientY;
  };
  addEventListener('pointermove', onMove);
  raf = requestAnimationFrame(frame);

  return () => {
    cancelAnimationFrame(raf);
    removeEventListener('pointermove', onMove);
  };
}
