/** Ilustração fixa da tela inicial: mostra o que a busca produz, sem carregar o three.js. */
const NODES = [
  { label: 'Sono', x: 230, y: 195, r: 14, color: '#a99cff' },
  { label: 'Memória', x: 105, y: 90, r: 9, color: '#a99cff' },
  { label: 'Sonhos', x: 355, y: 75, r: 9, color: '#a99cff' },
  { label: 'Aprendizado', x: 90, y: 300, r: 9, color: '#5fd0a5' },
  { label: 'Cafeína', x: 370, y: 285, r: 9, color: '#f2788a' },
  { label: 'Hormônios', x: 240, y: 360, r: 9, color: '#a99cff' },
];

const LINKS: [number, number][] = [[0, 1], [0, 2], [0, 3], [0, 4], [0, 5], [1, 3]];

const ExampleMap = () => (
  <figure className="rounded-2xl border border-line bg-surface p-5">
    <svg viewBox="0 0 460 400" className="w-full" role="img" aria-label="Exemplo de mapa sobre o sono">
      {LINKS.map(([a, b]) => (
        <line key={`${a}-${b}`} x1={NODES[a].x} y1={NODES[a].y} x2={NODES[b].x} y2={NODES[b].y} stroke="#453e63" strokeWidth="1.5" />
      ))}
      {NODES.map(node => (
        <g key={node.label}>
          <circle cx={node.x} cy={node.y} r={node.r} fill={node.color} />
          <text x={node.x} y={node.y + node.r + 20} textAnchor="middle" fill="#f3f1fa" fontSize="15" fontWeight="600">
            {node.label}
          </text>
        </g>
      ))}
    </svg>
    <figcaption className="mt-2 flex flex-wrap items-center gap-x-5 gap-y-1 border-t border-line pt-4 text-sm text-muted">
      {[['#a99cff', 'ideia'], ['#5fd0a5', 'expansão'], ['#f2788a', 'contra-argumento']].map(([color, name]) => (
        <span key={name} className="flex items-center gap-2">
          <span className="h-2.5 w-2.5 rounded-full" style={{ background: color }} />
          {name}
        </span>
      ))}
    </figcaption>
  </figure>
);

export default ExampleMap;
