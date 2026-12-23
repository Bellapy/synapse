import { useState, type FormEvent } from 'react';
import { useGraphBusy } from '../hooks/useGraphQueries';
import { useSlowHint } from '../hooks/useSlowHint';
import useGraphStore from '../store/graphStore';

export default function SearchForm({ onSearch }: { onSearch: (text: string) => void }) {
  const [query, setQuery] = useState(() => useGraphStore.getState().originalQuery);
  const busy = useGraphBusy();
  const slow = useSlowHint(busy);
  const error = useGraphStore(state => state.error);

  const submit = (e: FormEvent) => {
    e.preventDefault();
    onSearch(query);
  };

  return (
    <>
      <form onSubmit={submit}>
        <input
          value={query}
          onChange={e => setQuery(e.target.value)}
          placeholder="por que sonhamos?"
          aria-label="Sua pergunta ou assunto"
          disabled={busy}
        />
        <button type="submit" disabled={busy}>{busy ? 'desenhando…' : 'desenhar →'}</button>
      </form>
      {slow && !error && <p className="hint">Acordando o servidor… a primeira busca pode levar até 1 minuto.</p>}
      {error && <p role="alert" className="hint error">{error}</p>}
    </>
  );
}
