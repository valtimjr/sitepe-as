import React, { useState, useEffect, useRef, useMemo } from 'react';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Part } from '@/services/partListService';
import { Loader2 } from 'lucide-react';
import { useFavoriteSuggestions } from '@/hooks/useFavoriteSuggestions';
import FavoriteSuggestionsList from '@/components/search/FavoriteSuggestionsList';

interface PartSearchInputProps {
  onSearch: (query: string) => void;
  searchResults: Part[];
  onSelectPart: (part: Part) => void;
  searchQuery: string;
  isLoading: boolean;
}

const PartSearchInput: React.FC<PartSearchInputProps> = ({ onSearch, searchResults, onSelectPart, searchQuery, isLoading }) => {
  const inputRef = useRef<HTMLInputElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const [isDropdownOpen, setIsDropdownOpen] = useState(false);
  const [activated, setActivated] = useState(false);
  const [activeIndex, setActiveIndex] = useState(-1);
  const fav = useFavoriteSuggestions({ enabled: activated });

  // Favoritos e sugestões que batem com o termo vêm primeiro
  const displayedResults = useMemo(
    () => fav.mergeWithResults(searchQuery, searchResults, searchQuery.trim() ? Infinity : undefined),
    [fav.mergeWithResults, searchQuery, searchResults],
  );

  useEffect(() => setActiveIndex(-1), [searchQuery]);

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) setIsDropdownOpen(false);
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const handleSelectAndClose = (part: Part) => {
    onSelectPart(part);
    setIsDropdownOpen(false);
    inputRef.current?.blur();
  };

  const hasTerm = searchQuery.trim().length > 0;

  return (
    <div className="relative flex w-full items-center space-x-2" ref={containerRef}>
      <div className="relative flex-grow">
        <Label htmlFor="part-search" className="sr-only">Buscar Peça</Label>
        <Input
          id="part-search"
          type="text"
          placeholder="Buscar peça por código ou descrição..."
          value={searchQuery}
          onChange={(e) => {
            onSearch(e.target.value);
            setIsDropdownOpen(true);
          }}
          onFocus={() => {
            setActivated(true);
            setIsDropdownOpen(true);
          }}
          onBlur={() => {
            setTimeout(() => {
              if (!containerRef.current?.contains(document.activeElement)) setIsDropdownOpen(false);
            }, 150);
          }}
          onKeyDown={(e) => {
            if (!isDropdownOpen || displayedResults.length === 0) return;
            if (e.key === 'ArrowDown') {
              e.preventDefault();
              setActiveIndex((i) => Math.min(i + 1, displayedResults.length - 1));
            } else if (e.key === 'ArrowUp') {
              e.preventDefault();
              setActiveIndex((i) => Math.max(i - 1, 0));
            } else if (e.key === 'Enter' && displayedResults[activeIndex]) {
              e.preventDefault();
              handleSelectAndClose(displayedResults[activeIndex]);
            } else if (e.key === 'Escape') {
              setIsDropdownOpen(false);
            }
          }}
          className="w-full"
          ref={inputRef}
          autoComplete="off"
        />
        {isDropdownOpen && activated && (
          <div className="absolute z-10 w-full bg-card border shadow-lg mt-1 max-h-96 overflow-y-auto">
            {isLoading && hasTerm ? (
              <div className="px-4 py-2 text-muted-foreground flex items-center text-sm">
                <Loader2 className="h-4 w-4 animate-spin mr-2" /> Buscando peças...
              </div>
            ) : hasTerm && displayedResults.length === 0 ? (
              <div className="px-4 py-2 text-sm text-muted-foreground">Nenhuma peça encontrada.</div>
            ) : (
              <FavoriteSuggestionsList
                items={displayedResults}
                isLoading={!hasTerm && fav.isLoading}
                activeIndex={activeIndex}
                onActiveIndexChange={setActiveIndex}
                onSelect={handleSelectAndClose}
                isFavorite={fav.isFavorite}
                onToggleFavorite={fav.toggleFavorite}
              />
            )}
          </div>
        )}
      </div>
    </div>
  );
};

export default PartSearchInput;
