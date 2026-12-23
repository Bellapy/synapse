import { useCallback, useEffect, useRef, useState, type CSSProperties } from 'react';
import { useIsFetching, useQueryClient } from '@tanstack/react-query';
import useGraphStore from '../store/graphStore';
import { useNodeDetails } from '../hooks/useGraphQueries';
import { KIND_LABELS } from '../lib/graph';
import { TINTS } from '../scene/engine';
import { animatePortraits, type Portrait } from '../scene/portraits';
import { NodeDetails, SynapseNode } from '../types';
import { Wave, Words } from './Words';

// Cada texto é uma chamada à IA (o servidor aceita 10 por minuto): só os cartões à vista são pedidos, um por vez.
const AUTO_LIMIT = 6;

export default function TextView({ onShowNeuron }: { onShowNeuron: (node: SynapseNode) => void }) {
  const nodes = useGraphStore(state => state.nodes);
  const originalQuery = useGraphStore(state => state.originalQuery);
  const queryClient = useQueryClient();
  const fetching = useIsFetching({ queryKey: ['node-details'] });

  const area = useRef<HTMLDivElement>(null);
  const thread = useRef<HTMLCanvasElement>(null);
  const portraits = useRef(new Map<string, Portrait>());
  const [visible, setVisible] = useState<ReadonlySet<string>>(new Set());
  const [requested, setRequested] = useState<ReadonlySet<string>>(new Set());
  const [copied, setCopied] = useState('Copiar texto');

  useEffect(
    () => animatePortraits(thread.current!, area.current!, () => nodes.flatMap(n => portraits.current.get(n.id) ?? [])),
    [nodes],
  );

  const detailsKey = useCallback((node: SynapseNode) => ['node-details', originalQuery, node.label], [originalQuery]);

  useEffect(() => {
    if (fetching > 0 || requested.size >= AUTO_LIMIT) return;
    // Um erro (limite de pedidos, servidor fora) encerra os pedidos automáticos.
    if (nodes.some(n => queryClient.getQueryState(detailsKey(n))?.status === 'error')) return;
    const next = nodes.find(n => visible.has(n.id) && !requested.has(n.id) && !queryClient.getQueryData(detailsKey(n)));
    if (!next) return;
    // Um pequeno intervalo entre um texto e outro.
    const timer = setTimeout(() => setRequested(current => new Set(current).add(next.id)), 300);
    return () => clearTimeout(timer);
  }, [fetching, nodes, visible, requested, queryClient, detailsKey]);

  const onVisible = useCallback((id: string) => setVisible(current => new Set(current).add(id)), []);
  const register = useCallback((id: string, portrait: Portrait | null) => {
    if (portrait) portraits.current.set(id, portrait);
    else portraits.current.delete(id);
  }, []);

  const copy = () => {
    const text = [
      originalQuery,
      ...nodes.map(n => {
        const details = queryClient.getQueryData<NodeDetails>(detailsKey(n));
        return details ? `${n.label}\n${details.contextual_summary}` : n.label;
      }),
    ].join('\n\n');
    navigator.clipboard
      .writeText(text)
      .then(() => setCopied('Copiado'), () => setCopied('Não deu para copiar'))
      .finally(() => setTimeout(() => setCopied('Copiar texto'), 2000));
  };

  return (
    <div className="reading" role="region" aria-label="Pesquisa em texto">
      <article>
        <h2><Words text={originalQuery} start={0.1} /></h2>
        <div className="plate" ref={area}>
          <canvas ref={thread} className="thread" aria-hidden="true" />
          <div className="cards">
            {nodes.map((node, i) => (
              <Card
                key={node.id}
                node={node}
                index={i}
                requested={requested.has(node.id)}
                onVisible={onVisible}
                register={register}
                onShowNeuron={onShowNeuron}
              />
            ))}
          </div>
        </div>
        <footer><button onClick={copy}>{copied}</button></footer>
      </article>
    </div>
  );
}

interface CardProps {
  node: SynapseNode;
  index: number;
  requested: boolean;
  onVisible: (id: string) => void;
  register: (id: string, portrait: Portrait | null) => void;
  onShowNeuron: (node: SynapseNode) => void;
}

function Card({ node, index, requested, onVisible, register, onShowNeuron }: CardProps) {
  const box = useRef<HTMLDivElement>(null);
  const picture = useRef<HTMLCanvasElement>(null);
  const paragraph = useRef<HTMLParagraphElement>(null);
  const [seen, setSeen] = useState(false);
  const [asked, setAsked] = useState(false);
  const [overflows, setOverflows] = useState(false);
  const originalQuery = useGraphStore(state => state.originalQuery);
  const cached = useQueryClient().getQueryData(['node-details', originalQuery, node.label]);
  const { data, isFetching } = useNodeDetails(requested || asked || cached ? node : null);
  const tint = TINTS[node.origin ?? 'initial'];

  useEffect(() => {
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (!entry.isIntersecting) return;
        setSeen(true);
        onVisible(node.id);
        observer.disconnect();
      },
      { threshold: 0.3 },
    );
    observer.observe(box.current!);
    register(node.id, { id: node.id, canvas: picture.current!, card: box.current!, tint });
    return () => {
      observer.disconnect();
      register(node.id, null);
    };
  }, [node.id, tint, onVisible, register]);

  useEffect(() => {
    const p = paragraph.current;
    if (p) setOverflows(p.scrollHeight > p.clientHeight + 1);
  }, [data]);

  const kind = node.origin && node.origin !== 'initial' ? KIND_LABELS[node.origin] : index === 0 ? 'a ideia de partida' : null;
  const early = index < 4 ? index * 0.12 : 0;

  return (
    <div ref={box} className={`card ${seen ? 'seen' : ''}`} style={{ '--i': index, '--tint': tint } as CSSProperties}>
      <canvas ref={picture} aria-hidden="true" />
      <div>
        {kind && <small>{kind}</small>}
        <h3><Words text={node.label} start={0.15 + early} /></h3>
        {data ? (
          <p ref={paragraph}><Wave text={data.contextual_summary} start={0.3} step={0.035} limit={45} /></p>
        ) : (
          (requested || asked) && isFetching && <p className="writing">escrevendo…</p>
        )}
        {!data && !isFetching && seen && (
          <button onClick={() => (asked ? useGraphStore.getState().setSelectedNode(node) : setAsked(true))}>carregar o texto</button>
        )}
        {overflows && <button className="more" onClick={() => useGraphStore.getState().setSelectedNode(node)}>ler tudo</button>}
        <button onClick={() => onShowNeuron(node)}>ver o neurônio →</button>
      </div>
    </div>
  );
}
