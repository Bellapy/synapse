import { useEffect, useRef, type MutableRefObject } from 'react';
import type { Scene } from '../scene/engine';

/** Ponto laranja no lugar do cursor, em aparelhos com mouse. */
export default function CursorLight({ sceneRef }: { sceneRef: MutableRefObject<Scene | null> }) {
  const dot = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!matchMedia('(hover:hover) and (pointer:fine)').matches) return;
    document.body.classList.add('com-luz');
    const el = dot.current!;
    const onMove = (e: PointerEvent) => {
      el.style.translate = `${e.clientX}px ${e.clientY}px`;
      el.style.opacity = '1';
      const interactive = (e.target as Element).closest?.('button,a,.w');
      el.classList.toggle('big', !!interactive || !!sceneRef.current?.isOverNeuron(e.clientX, e.clientY));
    };
    const onLeave = () => {
      el.style.opacity = '0';
    };
    addEventListener('pointermove', onMove);
    document.addEventListener('mouseleave', onLeave);
    return () => {
      removeEventListener('pointermove', onMove);
      document.removeEventListener('mouseleave', onLeave);
      document.body.classList.remove('com-luz');
    };
  }, [sceneRef]);

  return <div ref={dot} className="cursor-light" aria-hidden="true" />;
}
