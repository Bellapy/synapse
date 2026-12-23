import React from 'react';
import useGraphStore from '../store/graphStore';
import { useExpandNode, useGraphBusy, useNodeConnections, useNodeDetails } from '../hooks/useGraphQueries';
import { motion, AnimatePresence } from 'framer-motion';
import { X, LoaderCircle, GitBranch, AlertTriangle } from 'lucide-react';

const SidePanel = () => {
  const selectedNode = useGraphStore(state => state.selectedNode);
  const clearSelectedNode = useGraphStore(state => state.clearSelectedNode);
  const { expand } = useExpandNode();
  const isBusy = useGraphBusy();
  const { data: details, isPending, isError, refetch } = useNodeDetails(selectedNode);
  const connections = useNodeConnections(selectedNode);

  const handleExpand = () => {
    if (selectedNode) {
      expand(selectedNode.label, 'general');
      clearSelectedNode(); 
    }
  };

  const handleCounter = () => {
    if (selectedNode) {
      expand(selectedNode.label, 'counter');
      clearSelectedNode(); 
    }
  };

  return (
    <AnimatePresence>
      {selectedNode && (
        <motion.div
          className="absolute top-0 right-0 h-full w-full max-w-md md:p-3 z-20"
          initial={{ x: '100%' }}
          animate={{ x: 0 }}
          exit={{ x: '100%' }}
          transition={{ type: 'spring', stiffness: 300, damping: 30 }}
        >
          <div className="relative h-full w-full border-line bg-surface p-6 flex flex-col md:rounded-2xl md:border">
            <button
              onClick={clearSelectedNode}
              aria-label="Fechar detalhes"
              className="absolute top-4 right-4 text-muted hover:text-paper transition-colors z-30"
            >
              <X size={22} />
            </button>
            
            {isPending && (
              <div className="flex-grow flex items-center justify-center">
                <LoaderCircle className="animate-spin text-violet-soft" size={32} />
              </div>
            )}

            {isError && (
              <div className="flex-grow flex flex-col items-center justify-center gap-4 text-center">
                <p className="text-muted">Não foi possível carregar os detalhes deste conceito.</p>
                <button onClick={() => refetch()} className="px-4 py-2 rounded-lg bg-violet hover:bg-violet-hover text-white font-semibold transition-colors">
                  Tentar novamente
                </button>
              </div>
            )}

            {details && (
              <>
                {/* 1. Cabeçalho */}
                <div className="mb-5 pr-8">
                  <span className="text-sm font-semibold text-violet-soft">
                    {details.type_tag}
                  </span>
                  <h2 className="font-display text-4xl font-extrabold leading-tight tracking-tight mt-1">{details.label}</h2>
                </div>
                
                {/* 2. A "Essência" */}
                <div className="flex-grow overflow-y-auto pr-2 mb-4">
                  <p className="text-paper/85 text-[1.05rem] leading-relaxed">
                    {details.contextual_summary}
                  </p>
                </div>

                {/* 4. Conexões Visuais */}
                {connections.length > 0 && (
                  <div className='mb-4'>
                    <h3 className="text-sm font-semibold text-muted mb-2">Conexões</h3>
                    <div className='flex flex-wrap gap-2'>
                      {connections.map(conn => (
                        <span key={conn} className="rounded-full border border-line px-3 py-1 text-sm">
                          {conn}
                        </span>
                      ))}
                    </div>
                  </div>
                )}

                {/* 3. Ferramentas de Expansão */}
                <div className="flex-shrink-0 flex flex-col gap-2 border-t border-line pt-4">
                  <button onClick={handleExpand} disabled={isBusy} className="w-full py-3 rounded-lg bg-violet hover:bg-violet-hover text-white font-semibold transition-colors flex items-center justify-center gap-2 disabled:opacity-60">
                    <GitBranch size={18} />
                    Expandir esta ideia
                  </button>
                  <button onClick={handleCounter} disabled={isBusy} className="w-full py-3 rounded-lg border border-line hover:border-[#f2788a] text-[#f2788a] font-semibold transition-colors flex items-center justify-center gap-2 disabled:opacity-60">
                    <AlertTriangle size={18} />
                    Contra-argumentar
                  </button>
                </div>
              </>
            )}
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};

export default SidePanel;