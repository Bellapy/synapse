import { useEffect, useRef, type MutableRefObject } from 'react';
import useGraphStore from '../store/graphStore';
import { createScene, type Scene } from '../scene/engine';

const idOf = (end: string | { id: string }) => (typeof end === 'object' ? end.id : end);

/** Liga a cena em canvas ao estado do app. */
export default function SceneCanvas({ sceneRef, covered }: { sceneRef: MutableRefObject<Scene | null>; covered: boolean }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const nodes = useGraphStore(state => state.nodes);
  const edges = useGraphStore(state => state.edges);
  const originalQuery = useGraphStore(state => state.originalQuery);
  const selected = useGraphStore(state => state.selectedNode?.id ?? null);

  useEffect(() => {
    const scene = createScene(canvas.current!, {
      onSelect: id => {
        const { nodes: current, setSelectedNode } = useGraphStore.getState();
        setSelectedNode(current.find(n => n.id === id) ?? null);
      },
      onDeselect: () => useGraphStore.getState().clearSelectedNode(),
    });
    sceneRef.current = scene;
    return () => {
      scene.destroy();
      sceneRef.current = null;
    };
  }, [sceneRef]);

  useEffect(() => {
    const scene = sceneRef.current;
    if (!scene) return;
    scene.setView(nodes.length > 0);
    scene.setGraph(nodes, edges.map(e => ({ source: idOf(e.source), target: idOf(e.target) })), originalQuery);
  }, [sceneRef, nodes, edges, originalQuery]);

  useEffect(() => sceneRef.current?.select(selected), [sceneRef, selected]);
  useEffect(() => sceneRef.current?.setCovered(covered), [sceneRef, covered]);

  return <canvas ref={canvas} className="scene" aria-hidden="true" />;
}
