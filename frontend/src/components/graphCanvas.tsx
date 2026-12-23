import { memo, useCallback, useEffect, useMemo, useRef } from 'react';
import useMeasure from 'react-use-measure';
import ForceGraph3D from 'react-force-graph-3d';
import * as THREE from 'three';
import { useShallow } from 'zustand/react/shallow';
import useGraphStore from '../store/graphStore';
import { useExpandNode } from '../hooks/useGraphQueries';
import { STAR_COLORS } from '../lib/stars';
import { SynapseNode } from '../types';

const ForceGraph3DComponent = ForceGraph3D as any;

type Origin = NonNullable<SynapseNode['origin']>;

const LINK_COLORS: Record<Origin, string> = {
  initial: '#8b80c4',
  general: '#4fb693',
  counter: '#d06b7e',
};

// Texturas e materiais são compartilhados entre os nós e criados uma única vez.
const hitGeometry = new THREE.SphereGeometry(5, 8, 8);
const hitMaterial = new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false });
const starCache = new Map<Origin, THREE.SpriteMaterial>();
const labelCache = new Map<string, THREE.SpriteMaterial>();

/** Estrela desenhada em um canvas: núcleo branco, halo na cor do nó e quatro raios finos. */
const getStarMaterial = (origin: Origin) => {
  let material = starCache.get(origin);
  if (material) return material;

  const size = 256;
  const mid = size / 2;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const context = canvas.getContext('2d')!;
  const color = STAR_COLORS[origin];

  const halo = context.createRadialGradient(mid, mid, 0, mid, mid, mid);
  halo.addColorStop(0, '#ffffff');
  halo.addColorStop(0.1, '#ffffff');
  halo.addColorStop(0.17, color);
  halo.addColorStop(0.4, `${color}38`);
  halo.addColorStop(1, `${color}00`);
  context.fillStyle = halo;
  context.fillRect(0, 0, size, size);

  context.fillStyle = 'rgba(255, 255, 255, 0.75)';
  context.beginPath();
  context.moveTo(mid, 4);
  for (const [x, y] of [[mid + 4, mid - 4], [size - 4, mid], [mid + 4, mid + 4], [mid, size - 4], [mid - 4, mid + 4], [4, mid], [mid - 4, mid - 4]]) {
    context.lineTo(x, y);
  }
  context.fill();

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  material = new THREE.SpriteMaterial({ map: texture, depthWrite: false, blending: THREE.AdditiveBlending });
  starCache.set(origin, material);
  return material;
};

/** Nome do nó desenhado em um canvas, para ficar sempre visível na cena 3D. */
const getLabelMaterial = (label: string) => {
  let material = labelCache.get(label);
  if (material) return material;

  const canvas = document.createElement('canvas');
  const context = canvas.getContext('2d')!;
  const font = '500 48px "Figtree Variable", system-ui, sans-serif';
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
  // Sem atenuação, o nome mantém o mesmo tamanho na tela com qualquer zoom.
  material = new THREE.SpriteMaterial({ map: texture, depthWrite: false, depthTest: false, sizeAttenuation: false });
  labelCache.set(label, material);
  return material;
};

const getNodeObject = (node: SynapseNode, links: number) => {
  const group = new THREE.Group();
  // Alvo invisível e compacto para o clique.
  group.add(new THREE.Mesh(hitGeometry, hitMaterial));

  // Quanto mais conexões, maior a estrela.
  const star = new THREE.Sprite(getStarMaterial(node.origin ?? 'initial'));
  star.scale.setScalar(22 + Math.min(links, 5) * 4);
  group.add(star);

  const material = getLabelMaterial(node.label);
  const { width, height } = material.map!.image as HTMLCanvasElement;
  const label = new THREE.Sprite(material);
  label.scale.set((width / height) * 0.028, 0.028, 1);
  label.center.set(0.5, 1.6);
  group.add(label);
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

  const linkCount = useMemo(() => {
    const count = new Map<string, number>();
    for (const { source, target } of graphData.links) {
      count.set(source, (count.get(source) ?? 0) + 1);
      count.set(target, (count.get(target) ?? 0) + 1);
    }
    return count;
  }, [graphData]);
  const nodeObject = useCallback((node: SynapseNode) => getNodeObject(node, linkCount.get(node.id) ?? 0), [linkCount]);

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
    const distRatio = 1 + 220 / Math.max(Math.hypot(x, y, z), 1);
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
          nodeThreeObject={nodeObject}
          linkColor={getLinkColor}
          linkWidth={0}
          linkOpacity={0.45}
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
