import { useEffect, useMemo, useRef, useState } from 'react';
import { useCompany } from '@/context/CompanyContext';
import { useCatalogState } from '@/hooks/usePartsCatalogSync';
import { useFavoriteSuggestions } from '@/hooks/useFavoriteSuggestions';
import { searchParts, type Part } from '@/services/partListService';

export type { PartItemType, DisplayPart } from '@/hooks/useFavoriteSuggestions';

/** Busca de peças com espera de 300ms, descarte de respostas antigas e favoritos/sugestões em cache. */
export const usePartSearch = ({ enabled = true }: { enabled?: boolean } = {}) => {
  const { company } = useCompany();
  const fav = useFavoriteSuggestions({ enabled });

  const [query, setQuery] = useState('');
  const [searchResults, setSearchResults] = useState<Part[]>([]);
  const [isSearching, setIsSearching] = useState(false);
  const requestId = useRef(0);
  const catalog = useCatalogState(company);
  const catalogReady = catalog.status === 'ready';

  useEffect(() => {
    const q = query.trim();
    const id = ++requestId.current;
    if (!q) {
      setSearchResults([]);
      setIsSearching(false);
      return;
    }
    setIsSearching(true);
    const timer = setTimeout(async () => {
      try {
        const results = (await searchParts(q, company)) || [];
        if (id === requestId.current) setSearchResults(results);
      } catch (error) {
        console.error('Error searching parts', error);
      } finally {
        if (id === requestId.current) setIsSearching(false);
      }
    }, catalogReady ? 150 : 300);
    return () => clearTimeout(timer);
    // catalog.revision: refaz a busca quando o catálogo termina de baixar ou muda
  }, [query, company, catalogReady, catalog.revision]);

  const { mergeWithResults } = fav;
  // Gaveta do celular: lista completa (pagina com "Mostrar mais")
  const results = useMemo(() => mergeWithResults(query, searchResults, Infinity), [mergeWithResults, query, searchResults]);
  // Listas suspensas com o campo vazio: até 8 favoritos e 8 sugestões
  const suggestions = useMemo(() => mergeWithResults('', []), [mergeWithResults]);

  return {
    query,
    setQuery,
    results,
    suggestions,
    isSearching,
    listsLoading: fav.isLoading,
    favoriteParts: fav.favoriteParts,
    frequentParts: fav.frequentParts,
    favoriteCodes: fav.favoriteCodes,
    frequentCodes: fav.frequentCodes,
    isFavorite: fav.isFavorite,
    toggleFavorite: fav.toggleFavorite,
  };
};
