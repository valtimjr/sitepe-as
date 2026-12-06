import React, { useEffect, useRef, useState } from 'react';
import { Loader2, Plus, Search, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import QuantityStepper from '@/components/service-orders/QuantityStepper';
import { usePartSearch, type DisplayPart } from '@/components/service-orders/usePartSearch';
import { partKey, type PickedPart } from '@/components/service-orders/mergeParts';
import type { PartsAction } from '@/components/service-orders/OsPartsSection';
import FavoriteSuggestionsList from '@/components/search/FavoriteSuggestionsList';

interface OsPanelPartsProps {
  parts: PickedPart[];
  dispatch: React.Dispatch<PartsAction>;
  hasError?: boolean;
}

/** Peças do formulário no painel do computador: linhas com stepper e busca inline no catálogo. */
const OsPanelParts: React.FC<OsPanelPartsProps> = ({ parts, dispatch, hasError }) => {
  // Favoritos e sugestões só são buscados no primeiro foco
  const [activated, setActivated] = useState(false);
  const search = usePartSearch({ enabled: activated });
  const [active, setActive] = useState(-1);
  const [open, setOpen] = useState(false);
  const boxRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const term = search.query.trim();
  const results = term ? search.results.slice(0, 8) : search.suggestions;

  // Com termo, Enter adiciona a 1ª opção; campo vazio só seleciona pelas setas
  useEffect(() => setActive(term ? 0 : -1), [term]);

  useEffect(() => {
    const onDown = (e: MouseEvent) => {
      if (boxRef.current && !boxRef.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('mousedown', onDown);
    return () => document.removeEventListener('mousedown', onDown);
  }, []);

  const add = (part?: DisplayPart) => {
    if (part) {
      dispatch({ type: 'add', parts: [{ codigo_peca: part.codigo, descricao: part.descricao, quantidade: 1 }] });
    } else if (term) {
      // Fora do catálogo: entra com o texto como descrição
      dispatch({ type: 'add', parts: [{ codigo_peca: '', descricao: term, quantidade: 1 }] });
    } else {
      return;
    }
    search.setQuery('');
    setOpen(false);
    inputRef.current?.focus();
  };

  const onKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'ArrowDown' && results.length) {
      e.preventDefault();
      setOpen(true);
      setActive(i => Math.min(i + 1, results.length - 1));
    } else if (e.key === 'ArrowUp' && results.length) {
      e.preventDefault();
      setActive(i => Math.max(i - 1, 0));
    } else if (e.key === 'Enter' && !e.ctrlKey && !e.metaKey) {
      e.preventDefault();
      add(results[active]);
    } else if (e.key === 'Escape' && open && (term || results.length > 0)) {
      // Fecha só a lista, não o painel
      e.preventDefault();
      setOpen(false);
    }
  };

  return (
    <section className="space-y-2" data-testid="os-parts-section">
      <h3 className="section-label">Peças utilizadas{parts.length > 0 && ` (${parts.length})`}</h3>

      {parts.length > 0 && (
        <div className="border divide-y">
          {parts.map((p, i) => {
            const label = p.codigo_peca || p.descricao;
            return (
              <div key={`${partKey(p)}-${i}`} className="flex items-center gap-2 pl-3 pr-1 py-1.5" data-testid="os-form-part">
                <div className="flex-1 min-w-0">
                  <div className="text-sm font-semibold text-primary truncate">{p.codigo_peca || 'S/ Cód'}</div>
                  <div className="text-[11px] text-muted-foreground uppercase truncate">{p.descricao || 'S/ Desc'}</div>
                </div>
                <QuantityStepper
                  size="sm"
                  value={p.quantidade || ''}
                  onChange={(v) => dispatch({ type: 'setQty', index: i, quantidade: v === '' ? 0 : v })}
                  error={hasError && !(p.quantidade > 0)}
                  label={label}
                  className="[&_button]:rounded-none [&_input]:rounded-none [&_button]:h-8 [&_button]:w-8 [&_input]:h-8 [&_input]:w-10"
                />
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  className="h-8 w-8 shrink-0 rounded-none text-destructive hover:text-destructive"
                  aria-label={`Remover ${label}`}
                  onClick={() => dispatch({ type: 'remove', index: i })}
                >
                  <Trash2 className="h-4 w-4" />
                </Button>
              </div>
            );
          })}
        </div>
      )}

      <div ref={boxRef} className="relative">
        <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
        <input
          ref={inputRef}
          type="search"
          value={search.query}
          onChange={(e) => {
            search.setQuery(e.target.value);
            setOpen(true);
          }}
          onFocus={() => {
            setActivated(true);
            setOpen(true);
          }}
          onKeyDown={onKeyDown}
          placeholder="Adicionar peça: código ou descrição"
          aria-label="Adicionar peça: código ou descrição"
          autoComplete="off"
          data-testid="os-panel-part-search"
          className="h-9 w-full rounded-none border bg-background pl-9 pr-9 text-sm outline-none focus:border-primary"
        />
        {search.isSearching && (
          <Loader2 className="absolute right-3 top-1/2 -translate-y-1/2 h-4 w-4 animate-spin text-muted-foreground" />
        )}

        {open && activated && (
          <div
            className="absolute left-0 right-0 top-full z-30 mt-1 flat-card shadow-lg max-h-72 overflow-y-auto"
            data-testid="os-panel-part-results"
          >
            {(results.length > 0 || !term) && (
              <FavoriteSuggestionsList
                items={results}
                isLoading={!term && search.listsLoading}
                activeIndex={active}
                onActiveIndexChange={setActive}
                onSelect={(part) => add(part)}
                isFavorite={search.isFavorite}
                onToggleFavorite={search.toggleFavorite}
              />
            )}
            {term && !search.isSearching && results.length === 0 && (
              <button
                type="button"
                className="flex w-full items-center gap-2 px-3 py-2 text-left"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => add()}
                data-testid="os-panel-part-manual"
              >
                <Plus className="h-4 w-4 text-primary shrink-0" />
                <span className="min-w-0 text-sm truncate">Adicionar "{term}" como descrição</span>
              </button>
            )}
          </div>
        )}
      </div>
      <p className="text-[11px] text-muted-foreground">
        <span className="kbd">Enter</span> adiciona a primeira opção.
      </p>
    </section>
  );
};

export default OsPanelParts;
