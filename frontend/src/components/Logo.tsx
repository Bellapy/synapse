/** Três nós ligados: a marca do Synapse (o mesmo desenho do favicon). */
const Logo = () => (
  <span className="flex items-center gap-2.5">
    <svg width="28" height="28" viewBox="0 0 32 32" aria-hidden="true">
      <rect width="32" height="32" rx="8" fill="#6d5ae6" />
      <path d="M10 21L16 10L23 20Z" fill="none" stroke="#fff" strokeWidth="1.8" />
      <circle cx="10" cy="21" r="3" fill="#fff" />
      <circle cx="16" cy="10" r="3" fill="#fff" />
      <circle cx="23" cy="20" r="3" fill="#fff" />
    </svg>
    <span className="font-display text-xl font-extrabold tracking-tight">Synapse</span>
  </span>
);

export default Logo;
