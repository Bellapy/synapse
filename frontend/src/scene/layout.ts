/** Posição de cada ideia no mapa, em frações da tela, para sobreviver a redimensionamentos. */
export interface Spot {
  x: number;
  y: number;
  z: number;
  /** Raio do neurônio antes de ajustar ao tamanho da tela. */
  r: number;
  /** Ideia da qual esta brotou (expansão ou contra-argumento). */
  parent?: string;
}

export interface LayoutNode {
  id: string;
  origin?: 'initial' | 'general' | 'counter';
}

export interface LayoutEdge {
  source: string;
  target: string;
}

const CENTRE = { x: 0.5, y: 0.5 };
const RING: [number, number, number, number][] = [
  [0.2, 0.31, 260, 17], [0.8, 0.29, -300, 17], [0.17, 0.68, -200, 16], [0.83, 0.65, 240, 17],
  [0.58, 0.8, 320, 16], [0.45, 0.23, -280, 16], [0.34, 0.76, 120, 15], [0.66, 0.2, 180, 15],
  [0.08, 0.47, -120, 15], [0.92, 0.48, -160, 15], [0.31, 0.46, -340, 14], [0.69, 0.55, 340, 14],
];

/**
 * Completa o mapa de posições. Quem já tem lugar não se mexe; ideias novas brotam
 * para fora da ideia a que estão ligadas.
 */
export function placeNodes(spots: Map<string, Spot>, nodes: LayoutNode[], edges: LayoutEdge[]): Map<string, Spot> {
  const next = new Map<string, Spot>();
  for (const node of nodes) {
    const known = spots.get(node.id);
    if (known) next.set(node.id, known);
  }
  const fresh = nodes.filter(node => !next.has(node.id));

  if (next.size === 0) {
    fresh.forEach((node, i) => {
      if (i === 0) {
        next.set(node.id, { ...CENTRE, z: 0, r: 26 });
        return;
      }
      const [x, y, z, r] = RING[(i - 1) % RING.length];
      const lap = Math.floor((i - 1) / RING.length) * 0.05;
      next.set(node.id, { x: x + lap, y: y + lap, z, r });
    });
    return next;
  }

  const parentOf = (id: string) => {
    for (const { source, target } of edges) {
      const other = source === id ? target : target === id ? source : undefined;
      if (other && spots.has(other)) return other;
    }
    return spots.keys().next().value as string;
  };
  const families = new Map<string, LayoutNode[]>();
  for (const node of fresh) {
    const parent = parentOf(node.id);
    families.set(parent, [...(families.get(parent) ?? []), node]);
  }

  for (const [parent, children] of families) {
    const p = next.get(parent)!;
    const outward = Math.atan2(p.y - CENTRE.y, p.x - CENTRE.x) || 0;
    const step = children.length > 1 ? Math.min(1.4, 4.2 / (children.length - 1)) : 0;
    children.forEach((node, n) => {
      const a = outward + (n - (children.length - 1) / 2) * step;
      let reach = 1;
      let x = p.x + Math.cos(a) * 0.17;
      let y = p.y + Math.sin(a) * 0.22;
      // Afasta enquanto cair em cima de outra ideia.
      const crowded = () => [...next.values()].some(s => Math.hypot(s.x - x, (s.y - y) * 0.7) < 0.09);
      while (reach < 2.2 && crowded()) {
        reach += 0.25;
        x = p.x + Math.cos(a) * 0.17 * reach;
        y = p.y + Math.sin(a) * 0.22 * reach;
      }
      next.set(node.id, { x, y, z: p.z + (n % 2 ? 35 : -35), r: 13, parent });
    });
  }
  return next;
}
