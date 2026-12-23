import React, { lazy, Suspense, useState } from 'react';
import { MotionConfig } from 'framer-motion';
import { ArrowRight, LoaderCircle } from 'lucide-react';
import useGraphStore from './store/graphStore';
import { useGraphBusy, useSearchGraph } from './hooks/useGraphQueries';
import { useSlowHint } from './hooks/useSlowHint';
// O canvas 3D (three.js) é pesado: só é baixado quando necessário.
const loadGraphCanvas = () => import('./components/graphCanvas');
const GraphCanvas = lazy(loadGraphCanvas);
import SidePanel from './components/SidePanel';
import ExampleMap from './components/ExampleMap';
import Logo from './components/Logo';
import Sky from './components/Sky';

const EXAMPLES = ['Por que sonhamos?', 'Como funciona a inflação?', 'O que é existencialismo?'];

function App() {
  const [query, setQuery] = useState('');
  const search = useSearchGraph();
  const isLoading = useGraphBusy();
  const isSlow = useSlowHint(isLoading);
  const error = useGraphStore(state => state.error);
  const hasNodes = useGraphStore(state => state.nodes.length > 0);

  const runSearch = (text: string) => {
    if (text.trim() && !isLoading) {
      search.mutate(text.trim());
    }
  };

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    runSearch(query);
  };

  const searchForm = (
    <form onSubmit={handleSearch} className="w-full">
      <div className="flex items-center gap-2 rounded-xl border border-line bg-surface p-1.5 transition-colors focus-within:border-violet">
        <input
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          onFocus={loadGraphCanvas}
          placeholder="Digite um assunto"
          aria-label="Sua pergunta ou assunto"
          className="min-w-0 flex-1 bg-transparent px-3 py-2 text-base placeholder:text-muted focus:outline-none"
          disabled={isLoading}
        />
        <button
          type="submit"
          className="flex shrink-0 items-center gap-2 rounded-lg bg-violet px-4 py-2.5 font-semibold text-white transition-colors hover:bg-violet-hover disabled:opacity-60"
          disabled={isLoading}
        >
          <span>{isLoading ? 'Criando' : 'Criar mapa'}</span>
          {isLoading ? <LoaderCircle className="h-4 w-4 animate-spin" /> : <ArrowRight className="h-4 w-4" />}
        </button>
      </div>
      {isSlow && !error && (
        <p className="mt-3 text-sm text-muted">
          Acordando o servidor gratuito... a primeira busca pode levar até 1 minuto.
        </p>
      )}
      {error && <p role="alert" className="mt-3 text-sm text-[#f2788a]">{error}</p>}
    </form>
  );

  return (
    <MotionConfig reducedMotion="user">
      <main className="relative h-dvh w-full overflow-hidden">
        <Sky />
        {hasNodes ? (
          <>
            <Suspense fallback={null}>
              <GraphCanvas />
            </Suspense>
            <header className="pointer-events-none absolute inset-x-0 top-0 z-10 flex flex-col gap-3 p-4 md:flex-row md:items-start md:p-6">
              <div className="pointer-events-auto md:w-48 md:pt-3">
                <Logo />
              </div>
              <div className="pointer-events-auto w-full md:mx-auto md:max-w-xl">{searchForm}</div>
              <div className="hidden w-48 md:block" />
            </header>
          </>
        ) : (
          <div className="relative h-full overflow-y-auto">
            <div className="mx-auto flex min-h-full max-w-6xl flex-col px-5 py-6 md:px-10">
              <header>
                <Logo />
              </header>
              <div className="grid flex-1 items-center gap-14 py-10 lg:grid-cols-[1.15fr_1fr]">
                <section>
                  <h1 className="font-display text-[2.75rem] font-extrabold leading-[1.02] tracking-tight sm:text-6xl lg:text-7xl">
                    Pergunte algo e veja as ideias se conectarem.
                  </h1>
                  <p className="mt-6 max-w-md text-lg leading-relaxed text-muted">
                    O Synapse transforma a sua pergunta em um mapa 3D. Clique em uma ideia para entender, expandir ou contestar.
                  </p>
                  <div className="mt-8 max-w-xl">{searchForm}</div>
                  <div className="mt-4 flex flex-wrap gap-2">
                    {EXAMPLES.map(example => (
                      <button
                        key={example}
                        type="button"
                        disabled={isLoading}
                        onClick={() => {
                          setQuery(example);
                          runSearch(example);
                        }}
                        className="rounded-full border border-line px-3.5 py-1.5 text-sm text-muted transition-colors hover:border-violet hover:text-paper disabled:opacity-60"
                      >
                        {example}
                      </button>
                    ))}
                  </div>
                </section>
                <div className="hidden lg:block">
                  <ExampleMap />
                </div>
              </div>
            </div>
          </div>
        )}

        <SidePanel />
      </main>
    </MotionConfig>
  );
}

export default App;
