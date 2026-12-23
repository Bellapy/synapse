import { useState } from 'react';
import useGraphStore from '../store/graphStore';
import { useExpandNode, useGraphBusy, useNodeDetails } from '../hooks/useGraphQueries';
import { KIND_LABELS, linkedNodes } from '../lib/graph';
import { SynapseNode } from '../types';
import { Wave, Words } from './Words';

export default function SidePanel({ onGrow }: { onGrow: () => void }) {
  const selected = useGraphStore(state => state.selectedNode);
  // Guarda o último conteúdo para o painel não esvaziar enquanto desliza para fora.
  const [shown, setShown] = useState<SynapseNode | null>(selected);
  if (selected && selected !== shown) setShown(selected);

  return (
    <aside className={`panel ${selected ? 'open' : ''}`} aria-live="polite" aria-label="Detalhes da ideia">
      {shown && <Details key={shown.id} node={shown} onGrow={onGrow} />}
    </aside>
  );
}

function Details({ node, onGrow }: { node: SynapseNode; onGrow: () => void }) {
  const { nodes, edges, setSelectedNode, clearSelectedNode } = useGraphStore.getState();
  const { expand } = useExpandNode();
  const busy = useGraphBusy();
  const { data, isError, refetch } = useNodeDetails(node);
  const linked = linkedNodes(node.id, nodes, edges);

  const grow = (type: 'general' | 'counter') => {
    expand(node.label, type);
    clearSelectedNode();
    onGrow();
  };

  return (
    <>
      <button className="close" onClick={clearSelectedNode} aria-label="Fechar detalhes">×</button>
      <small>{data?.type_tag ?? KIND_LABELS[node.origin ?? 'initial']}</small>
      <h2><Words text={node.label} start={0.15} /></h2>
      {data && <p><Wave text={data.contextual_summary} start={0.25} step={0.016} limit={170} /></p>}
      {!data && !isError && <p className="writing">escrevendo…</p>}
      {isError && (
        <p className="writing">
          Não foi possível carregar este texto. <button className="retry" onClick={() => refetch()}>Tentar de novo</button>
        </p>
      )}
      {linked.length > 0 && (
        <>
          <h3>Ligado a</h3>
          <div className="links">
            {linked.map(({ node: other, relation }) => (
              <button key={other.id} title={relation} onClick={() => setSelectedNode(other)}>{other.label}</button>
            ))}
          </div>
        </>
      )}
      <div className="actions">
        <button onClick={() => grow('general')} disabled={busy}>Expandir esta ideia</button>
        <button onClick={() => grow('counter')} disabled={busy}>Contra-argumentar</button>
      </div>
    </>
  );
}
