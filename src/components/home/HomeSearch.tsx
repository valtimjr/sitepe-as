import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Search } from 'lucide-react';
import PartQuickResults, { moveActiveIndex } from '@/components/search/PartQuickResults';
import { usePartSearch } from '@/hooks/usePartSearch';
import { useFavoriteSuggestions } from '@/hooks/useFavoriteSuggestions';
import { isInsideListSelector } from '@/lib/utils';
import type { CompanyType } from '@/types/company';

interface HomeSearchProps {
  company: CompanyType;
  /** Abre a Pesquisa com o termo (e guarda nas buscas recentes). */
  onSearch: (term: string) => void;
}

/** Busca grande do Início: favoritos e sugestões ao focar; resultados rápidos ao digitar. */
const HomeSearch: React.FC<HomeSearchProps> = ({ company, onSearch }) => {
  const [query, setQuery] = useState('');
  const [open, setOpen] = useState(false);
  const [activated, setActivated] = useState(false);
  const [activeIndex, setActiveIndex] = useState(-1);
  const containerRef = useRef<HTMLFormElement>(null);
  const { parts, isLoading, catalog } = usePartSearch({ query, company, pageSize: 8, singlePage: true });
  const fav = useFavoriteSuggestions({ enabled: activated });
  const items = useMemo(
    () => (query.trim() ? fav.mergeWithResults(query, parts, 3).slice(0, 8) : fav.mergeWithResults('', [])),
    [fav.mergeWithResults, query, parts],
  );

  useEffect(() => {
    const onMouseDown = (event: MouseEvent) => {
      const target = event.target as HTMLElement;
      if (isInsideListSelector(target) || target?.closest?.('.rapid-add-popover-content')) return;
      if (containerRef.current && !containerRef.current.contains(target)) setOpen(false);
    };
    document.addEventListener('mousedown', onMouseDown);
    return () => document.removeEventListener('mousedown', onMouseDown);
  }, []);

  const go = (term: string) => {
    if (!term.trim()) return;
    setOpen(false);
    setActiveIndex(-1);
    onSearch(term);
  };

  return (
    <form
      ref={containerRef}
      className="relative"
      onSubmit={(e) => {
        e.preventDefault();
        const active = open ? items[activeIndex] : undefined;
        go(active ? active.codigo : query);
      }}
    >
      <Search className="pointer-events-none absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 text-muted-foreground" />
      <input
        type="search"
        value={query}
        onChange={(e) => {
          setQuery(e.target.value);
          setOpen(true);
          setActiveIndex(-1);
        }}
        onFocus={() => {
          setActivated(true);
          setOpen(true);
        }}
        onKeyDown={(e) => {
          if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
            if (!items.length) return;
            e.preventDefault();
            setOpen(true);
            const step = e.key === 'ArrowDown' ? 1 : -1;
            setActiveIndex(i => moveActiveIndex(i, step, items.length));
          }
          if (e.key === 'Escape') {
            setOpen(false);
            setActiveIndex(-1);
          }
        }}
        placeholder="Buscar peça por código, descrição ou tags"
        aria-label="Buscar peça"
        autoComplete="off"
        data-search-shortcut="primary"
        data-testid="home-search-input"
        className="h-12 w-full rounded-none border bg-card pl-12 pr-12 text-base shadow-sm outline-none focus:border-primary"
      />
      <span className="kbd pointer-events-none absolute right-4 top-1/2 -translate-y-1/2">/</span>

      {open && activated && (
        <PartQuickResults
          query={query}
          parts={items}
          isLoading={isLoading}
          company={company}
          onSelect={part => go(part.codigo)}
          onSeeAll={() => go(query)}
          activeIndex={activeIndex}
          onActiveIndexChange={setActiveIndex}
          catalogProgress={catalog}
          favorites={{ isFavorite: fav.isFavorite, onToggleFavorite: fav.toggleFavorite, isLoading: fav.isLoading }}
        />
      )}
    </form>
  );
};

export default HomeSearch;
