import { SynapseEdge, SynapseNode } from '../types';

export const KIND_LABELS = {
  initial: 'Ideia do mapa',
  general: 'Expansão',
  counter: 'Contra-argumento',
} as const;

const idOf = (end: string | SynapseNode) => (typeof end === 'object' ? end.id : end);

/** Ideias ligadas diretamente a `id`, com o nome da relação. */
export function linkedNodes(id: string, nodes: SynapseNode[], edges: SynapseEdge[]) {
  const byId = new Map(nodes.map(n => [n.id, n]));
  const found = new Map<string, { node: SynapseNode; relation: string }>();
  for (const edge of edges) {
    const source = idOf(edge.source);
    const target = idOf(edge.target);
    if (source !== id && target !== id) continue;
    const node = byId.get(source === id ? target : source);
    if (node && node.id !== id) found.set(node.id, { node, relation: edge.relation });
  }
  return [...found.values()];
}
