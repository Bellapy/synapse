import { STAR_COLORS } from '../lib/stars';

/** Ilustração fixa da tela inicial: uma constelação de exemplo, sem carregar o three.js. */
const NODES = [
  { label: 'Sono', x: 225, y: 190, size: 46, kind: 'initial' },
  { label: 'Memória', x: 105, y: 95, size: 28, kind: 'initial' },
  { label: 'Sonhos', x: 355, y: 65, size: 32, kind: 'initial' },
  { label: 'Aprendizado', x: 75, y: 280, size: 26, kind: 'general' },
  { label: 'Cafeína', x: 385, y: 265, size: 28, kind: 'counter' },
  { label: 'Hormônios', x: 255, y: 345, size: 22, kind: 'initial' },
] as const;

const LINKS: [number, number][] = [[0, 1], [0, 2], [0, 3], [0, 4], [0, 5], [1, 3]];

const ExampleMap = () => (
  <figure>
    <svg viewBox="0 0 460 400" className="w-full overflow-visible" role="img" aria-label="Exemplo de mapa sobre o sono">
      <defs>
        {Object.entries(STAR_COLORS).map(([kind, color]) => (
          <radialGradient key={kind} id={`halo-${kind}`}>
            <stop offset="0" stopColor="#fff" />
            <stop offset="0.14" stopColor={color} stopOpacity="0.95" />
            <stop offset="0.4" stopColor={color} stopOpacity="0.22" />
            <stop offset="1" stopColor={color} stopOpacity="0" />
          </radialGradient>
        ))}
      </defs>
      {LINKS.map(([a, b]) => (
        <line key={`${a}-${b}`} x1={NODES[a].x} y1={NODES[a].y} x2={NODES[b].x} y2={NODES[b].y} stroke="#8b80c4" strokeOpacity="0.4" />
      ))}
      {NODES.map(({ label, x, y, size, kind }) => (
        <g key={label}>
          <circle cx={x} cy={y} r={size} fill={`url(#halo-${kind})`} />
          <path
            d={`M${x} ${y - size}L${x + 1} ${y - 1}L${x + size} ${y}L${x + 1} ${y + 1}L${x} ${y + size}L${x - 1} ${y + 1}L${x - size} ${y}L${x - 1} ${y - 1}Z`}
            fill="#fff"
            opacity="0.7"
          />
          <text x={x} y={y + size + 10} textAnchor="middle" fill="#f3f1fa" fontSize="14" fontWeight="500">
            {label}
          </text>
        </g>
      ))}
    </svg>
    <figcaption className="mt-6 flex flex-wrap justify-center gap-x-5 gap-y-1 text-sm text-muted">
      {[[STAR_COLORS.initial, 'ideia'], [STAR_COLORS.general, 'expansão'], [STAR_COLORS.counter, 'contra-argumento']].map(([color, name]) => (
        <span key={name} className="flex items-center gap-2">
          <span className="h-2 w-2 rounded-full" style={{ background: color, boxShadow: `0 0 8px 1px ${color}` }} />
          {name}
        </span>
      ))}
    </figcaption>
  </figure>
);

export default ExampleMap;
