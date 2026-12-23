import { Fragment, type CSSProperties } from 'react';

const delay = (seconds: number) => ({ '--d': `${seconds.toFixed(2)}s` }) as CSSProperties;
const split = (text: string) => text.split(/(\s+)/).filter(Boolean);

/** Título: cada palavra surge na sua vez e reage ao mouse. */
export function Words({ text, start = 0, step = 0.05, className }: { text: string; start?: number; step?: number; className?: string }) {
  let n = 0;
  return (
    <>
      {split(text).map((word, i) =>
        word.trim() ? (
          <span key={`${text}-${i}`} className={`w ${className ?? ''}`} style={delay(start + n++ * step)}>
            <span>{word}</span>
          </span>
        ) : (
          <Fragment key={`${text}-${i}`}>{word}</Fragment>
        ),
      )}
    </>
  );
}

/**
 * Texto corrido em onda suave: as palavras vêm na ordem de leitura, mas cada uma demora a assentar.
 * Depois de `limit` palavras (fora da área visível) o resto entra junto.
 */
export function Wave({ text, start, step, limit }: { text: string; start: number; step: number; limit: number }) {
  let n = 0;
  return (
    <>
      {split(text).map((word, i) =>
        word.trim() ? (
          <span key={`${text.length}-${i}`} className="q" style={delay(start + Math.min(n++, limit) * step)}>
            {word}
          </span>
        ) : (
          <Fragment key={`${text.length}-${i}`}>{word}</Fragment>
        ),
      )}
    </>
  );
}
