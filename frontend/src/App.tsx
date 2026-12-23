import { useEffect, useRef, useState } from 'react';
import useGraphStore from './store/graphStore';
import { useGraphBusy, useSearchGraph } from './hooks/useGraphQueries';
import type { Scene } from './scene/engine';
import SceneCanvas from './components/SceneCanvas';
import SearchForm from './components/SearchForm';
import SidePanel from './components/SidePanel';
import TextView from './components/TextView';
import CursorLight from './components/CursorLight';
import { Words } from './components/Words';
import { SynapseNode } from './types';

const EXAMPLES = ['Por que sonhamos?', 'Como funciona a inflação?', 'O que é existencialismo?'];

export default function App() {
  const scene = useRef<Scene | null>(null);
  const search = useSearchGraph();
  const busy = useGraphBusy();
  const hasMap = useGraphStore(state => state.nodes.length > 0);
  const query = useGraphStore(state => state.originalQuery);
  const panelOpen = useGraphStore(state => !!state.selectedNode);
  const [night, setNight] = useState(false);
  const [wantsText, setWantsText] = useState(false);
  const reading = hasMap && wantsText;

  const runSearch = (text: string) => {
    if (!text.trim() || busy) return;
    setWantsText(false);
    search.mutate(text.trim());
  };

  const showNeurons = (node?: SynapseNode) => {
    setWantsText(false);
    if (node) useGraphStore.getState().setSelectedNode(node);
  };

  const goHome = () => {
    setWantsText(false);
    useGraphStore.getState().setError(null);
    useGraphStore.getState().clearGraph();
  };

  useEffect(() => {
    document.body.classList.toggle('noite', night);
    // O ícone da aba e a cor do navegador acompanham o tema.
    document.getElementById('favicon')?.setAttribute('href', night ? '/icon-night.svg' : '/icon-paper.svg');
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', night ? '#120f24' : '#f1e9d8');
  }, [night]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      const { selectedNode, clearSelectedNode } = useGraphStore.getState();
      if (selectedNode) clearSelectedNode();
      else setWantsText(false);
    };
    addEventListener('keydown', onKey);
    return () => removeEventListener('keydown', onKey);
  }, []);

  const classes = ['app', hasMap && 'map', reading && 'is-reading', panelOpen && 'has-panel'].filter(Boolean).join(' ');

  return (
    <main className={classes}>
      <SceneCanvas sceneRef={scene} covered={reading} />

      <header className="topbar">
        <button className="brand" onClick={goHome}>Synapse</button>
        {hasMap && (
          <div className="view-switch" role="group" aria-label="Como ver">
            <button aria-pressed={!reading} onClick={() => setWantsText(false)}>neurônios</button>
            <button aria-pressed={reading} onClick={() => { useGraphStore.getState().clearSelectedNode(); setWantsText(true); }}>texto</button>
          </div>
        )}
        <button className="theme" onClick={() => setNight(!night)}>{night ? 'ver em papel' : 'ver à noite'}</button>
      </header>

      <section className="intro">
        {!hasMap && (
          <>
            <h1>
              <Words text="Toda pergunta acende" step={0.07} /> <em><Words text="outras" start={0.21} /></em>
              <Words text="." start={0.28} />
            </h1>
            <p>
              <Words text="Escreva um assunto. O Synapse desenha as ideias como neurônios e mostra como uma leva à outra." start={0.35} step={0.04} />
            </p>
          </>
        )}
        <SearchForm key={query} onSearch={runSearch} />
        {!hasMap && (
          <ul className="examples">
            {EXAMPLES.map(example => (
              <li key={example}>
                <button disabled={busy} onClick={() => runSearch(example)}>{example}</button>
              </li>
            ))}
          </ul>
        )}
      </section>

      {hasMap && (
        <div className="zoom">
          <button onClick={() => { useGraphStore.getState().clearSelectedNode(); scene.current?.recentre(); }} aria-label="Voltar o mapa ao começo" title="Voltar o mapa ao começo">⟲</button>
          <button onClick={() => scene.current?.zoomIn()} aria-label="Aproximar">+</button>
          <button onClick={() => scene.current?.zoomOut()} aria-label="Afastar">−</button>
        </div>
      )}

      {reading && <TextView onShowNeuron={showNeurons} />}
      <SidePanel onGrow={() => setWantsText(false)} />
      <CursorLight sceneRef={scene} />
    </main>
  );
}
