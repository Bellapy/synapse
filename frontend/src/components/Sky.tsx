// Céu fixo atrás da interface. As posições vêm de uma conta, não de sorteio, para não mudarem a cada render.
const STARS = Array.from({ length: 140 }, (_, i) => {
  const noise = (seed: number) => {
    const value = Math.sin((i + 1) * seed) * 43758.5453;
    return value - Math.floor(value);
  };
  return {
    x: noise(12.9898) * 100,
    y: noise(78.233) * 100,
    r: 0.4 + noise(39.425) ** 4 * 1.4,
    opacity: 0.15 + noise(93.989) * 0.45,
  };
});

const Sky = () => (
  <svg className="pointer-events-none absolute inset-0 h-full w-full" aria-hidden="true">
    {STARS.map((star, i) => (
      <circle key={i} cx={`${star.x}%`} cy={`${star.y}%`} r={star.r} fill="#e8e4ff" opacity={star.opacity} />
    ))}
  </svg>
);

export default Sky;
