import React, { useEffect, useRef, useState } from 'react';
import { Search } from 'lucide-react';
import PartQuickResults, { moveActiveIndex } from '@/components/search/PartQuickResults';
import { usePartSearch } from '@/hooks/usePartSearch';
import { isInsideListSelector } from '@/lib/utils';
import type { CompanyType } from '@/types/company';

interface HomeSearchProps {
  company: CompanyType;
  /** Abre a Pesquisa com o termo (e guarda nas buscas recentes). */
  onSearch: (term: string) => void;
}

/** Busca grande do Início, com resultados rápidos ao digitar. */
const HomeSearch: React.FC<HomeSearchProps> = ({ company, onSearch }) => {
  const [query, setQuery] = useState('');
  const [open, setOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(-1);
  const containerRef = useRef<HTMLFormElement>(null);
  const { parts, isLoading, catalog } = usePartSearch({ query, company, pageSize: 8, singlePage: true });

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
        const active = open ? parts[activeIndex] : undefined;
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
        onFocus={() => query.trim() && setOpen(true)}
        onKeyDown={(e) => {
          if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
            if (!parts.length) return;
            e.preventDefault();
            setOpen(true);
            const step = e.key === 'ArrowDown' ? 1 : -1;
            setActiveIndex(i => moveActiveIndex(i, step, parts.length));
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

      {open && query.trim() && (
        <PartQuickResults
          query={query}
          parts={parts}
          isLoading={isLoading}
          company={company}
          onSelect={part => go(part.codigo)}
          onSeeAll={() => go(query)}
          activeIndex={activeIndex}
          onActiveIndexChange={setActiveIndex}
          catalogProgress={catalog}
        />
      )}
    </form>
  );
};

export default HomeSearch;
