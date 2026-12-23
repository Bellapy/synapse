import { memo, useCallback, useEffect, useMemo, useRef } from 'react';
import useMeasure from 'react-use-measure';
import ForceGraph3D from 'react-force-graph-3d';
import * as THREE from 'three';
import { useShallow } from 'zustand/react/shallow';
import useGraphStore from '../store/graphStore';
import { useExpandNode } from '../hooks/useGraphQueries';
import { SynapseNode } from '../types';

const ForceGraph3DComponent = ForceGraph3D as any;

type Origin = NonNullable<SynapseNode['origin']>;

const NODE_COLORS: Record<Origin, string> = {
  initial: '#a99cff',
  general: '#5fd0a5',
  counter: '#f2788a',
};

const LINK_COLORS: Record<Origin, string> = {
  initial: '#6b6291',
  general: '#3f8f74',
  counter: '#a85566',
};

// Geometria, materiais e rótulos são compartilhados entre os nós e criados uma única vez.
const sharedGeometry = new THREE.SphereGeometry(4, 24, 24);
const materialCache = new Map<Origin, THREE.MeshBasicMaterial>();
const labelCache = new Map<string, THREE.SpriteMaterial>();

const getMaterial = (origin: Origin) => {
  let material = materialCache.get(origin);
  if (!material) {
    material = new THREE.MeshBasicMaterial({ color: NODE_COLORS[origin] });
    materialCache.set(origin, material);
  }
  return material;
};

/** Nome do nó desenhado em um canvas, para ficar sempre visível na cena 3D. */
const getLabelMaterial = (label: string) => {
  let material = labelCache.get(label);
  if (material) return material;

  const canvas = document.createElement('canvas');
  const context = canvas.getContext('2d')!;
  const font = '600 48px "Figtree Variable", system-ui, sans-serif';
  context.font = font;
  canvas.width = Math.ceil(context.measureText(label).width) + 24;
  canvas.height = 72;
  // Redimensionar o canvas zera o contexto, então o estilo é definido depois.
  context.font = font;
  context.textAlign = 'center';
  context.textBaseline = 'middle';
  context.lineWidth = 8;
  context.strokeStyle = '#13111c';
  context.strokeText(label, canvas.width / 2, canvas.height / 2);
  context.fillStyle = '#f3f1fa';
  context.fillText(label, canvas.width / 2, canvas.height / 2);

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  material = new THREE.SpriteMaterial({ map: texture, depthWrite: false, depthTest: false });
  labelCache.set(label, material);
  return material;
};

const getNodeObject = (node: SynapseNode) => {
  const group = new THREE.Group();
  group.add(new THREE.Mesh(sharedGeometry, getMaterial(node.origin ?? 'initial')));

  const material = getLabelMaterial(node.label);
  const { width, height } = material.map!.image as HTMLCanvasElement;
  const sprite = new THREE.Sprite(material);
  sprite.scale.set((width / height) * 7, 7, 1);
  sprite.position.y = -10;
  group.add(sprite);
  return group as any;
};

const getLinkColor = (link: any) => LINK_COLORS[(link.origin as Origin) ?? 'initial'] ?? LINK_COLORS.initial;

const GraphCanvas = () => {
  const { nodes, edges, setSelectedNode, clearSelectedNode } = useGraphStore(
    useShallow(state => ({
      nodes: state.nodes,
      edges: state.edges,
      setSelectedNode: state.setSelectedNode,
      clearSelectedNode: state.clearSelectedNode,
    }))
  );
  const { expand } = useExpandNode();
  const graphRef = useRef<any>(null);
  const shouldFitRef = useRef(true);
  const [ref, bounds] = useMeasure();

  const graphData = useMemo(() => ({
    nodes,
    links: edges.map(edge => ({
      ...edge,
      source: typeof edge.source === 'object' ? edge.source.id : edge.source,
      target: typeof edge.target === 'object' ? edge.target.id : edge.target,
      name: edge.relation,
    })),
  }), [nodes, edges]);

  const hasGraph = nodes.length > 0 && bounds.width > 0;

  // O ForceGraph só existe depois de haver nós e medidas; antes disso graphRef é nulo.
  useEffect(() => {
    // Limita o custo em telas de alta densidade.
    if (hasGraph) graphRef.current?.renderer().setPixelRatio(Math.min(window.devicePixelRatio, 2));
  }, [hasGraph]);

  // Cada busca ou expansão volta a enquadrar o mapa quando a simulação parar.
  useEffect(() => {
    shouldFitRef.current = true;
  }, [nodes.length]);

  const handleEngineStop = useCallback(() => {
    if (!shouldFitRef.current) return;
    shouldFitRef.current = false;
    graphRef.current?.zoomToFit(600, 90);
  }, []);

  // Pausa o loop de render quando a aba está oculta.
  useEffect(() => {
    const onVisibility = () => {
      const graph = graphRef.current;
      if (!graph) return;
      if (document.hidden) graph.pauseAnimation();
      else graph.resumeAnimation();
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => document.removeEventListener('visibilitychange', onVisibility);
  }, []);

  // Libera recursos da GPU ao desmontar.
  useEffect(() => {
    return () => {
      // O ForceGraph só existe depois do primeiro render com nós medidos, então a ref é lida aqui, no desmonte.
      // eslint-disable-next-line react-hooks/exhaustive-deps
      graphRef.current?._destructor?.();
    };
  }, []);

  const handleNodeClick = useCallback((node: any) => {
    const { x = 0, y = 0, z = 0 } = node;
    const distRatio = 1 + 140 / Math.max(Math.hypot(x, y, z), 1);
    graphRef.current?.cameraPosition({ x: x * distRatio, y: y * distRatio, z: z * distRatio }, node, 3000);
    setSelectedNode(node);
  }, [setSelectedNode]);

  const handleNodeDoubleClick = useCallback((node: any) => {
    clearSelectedNode();
    expand(node.label);
  }, [clearSelectedNode, expand]);

  if (nodes.length === 0) return null;

  return (
    <div ref={ref} className="absolute top-0 left-0 w-full h-full z-0">
      {bounds.width > 0 && (
        <ForceGraph3DComponent
          ref={graphRef}
          width={bounds.width}
          height={bounds.height}
          graphData={graphData}
          backgroundColor="rgba(0,0,0,0)"
          rendererConfig={{ antialias: true, alpha: true, powerPreference: 'high-performance' }}
          cooldownTicks={90}
          onEngineStop={handleEngineStop}
          showNavInfo={false}
          nodeLabel={() => ''}
          linkLabel="name"
          nodeThreeObject={getNodeObject}
          linkColor={getLinkColor}
          linkWidth={0.4}
          linkOpacity={0.8}
          onNodeClick={handleNodeClick}
          onNodeDoubleClick={handleNodeDoubleClick}
          onBackgroundClick={clearSelectedNode}
        />
      )}
      <p className="pointer-events-none absolute bottom-4 left-4 right-4 text-center text-sm text-muted">
        Clique em uma ideia para ver detalhes. Arraste para girar e use a rolagem para aproximar.
      </p>
    </div>
  );
};

export default memo(GraphCanvas);
