import React from 'react';
import { Loader2, Star } from 'lucide-react';
import AddPartPopover from '@/components/AddPartPopover';
import FavoriteSuggestionsList from '@/components/search/FavoriteSuggestionsList';
import { cn } from '@/lib/utils';
import type { Part } from '@/types/supabase';
import type { CompanyType } from '@/types/company';
import type { CatalogState } from '@/services/partsCatalog';
import type { DisplayPart } from '@/hooks/useFavoriteSuggestions';

interface FavoriteOptions {
  isFavorite: (part: Part) => boolean;
  onToggleFavorite: (part: Part) => void;
  isLoading?: boolean;
}

interface PartQuickResultsProps {
  query: string;
  /** Com `favorites`, pode vir já com favoritos e sugestões na frente (`itemType`). */
  parts: (Part | DisplayPart)[];
  isLoading: boolean;
  company: CompanyType;
  onSelect: (part: Part) => void;
  onSeeAll: () => void;
  activeIndex?: number;
  onActiveIndexChange?: (index: number) => void;
  catalogProgress?: CatalogState;
  /** Estrela de favorito; com o campo vazio mostra "Meus favoritos" e "Sugestões". */
  favorites?: FavoriteOptions;
  className?: string;
}

const fmt = (n: number) => n.toLocaleString('pt-BR');

/** Próximo item marcado pelas setas (-1 = nenhum, volta ao campo). */
export const moveActiveIndex = (current: number, step: 1 | -1, count: number) => {
  if (count === 0) return -1;
  const next = current + step;
  if (next >= count) return -1;
  if (next < -1) return count - 1;
  return next;
};

const itemTypeOf = (part: Part | DisplayPart) => ('itemType' in part ? part.itemType : 'normal');

/** Painel de resultados rápidos abaixo de um campo de busca de peças. */
const PartQuickResults: React.FC<PartQuickResultsProps> = ({
  query,
  parts,
  isLoading,
  company,
  onSelect,
  onSeeAll,
  activeIndex = -1,
  onActiveIndexChange,
  catalogProgress,
  favorites,
  className,
}) => {
  const downloading = catalogProgress?.status === 'downloading';
  const shell = cn('absolute top-full inset-x-0 mt-1 flat-card shadow-lg overflow-hidden z-[100] bg-card', className);

  if (!query.trim()) {
    if (!favorites) return null;
    return (
      <div className={shell} data-testid="part-quick-favorites">
        <FavoriteSuggestionsList
          items={parts as DisplayPart[]}
          isLoading={favorites.isLoading}
          activeIndex={activeIndex}
          onActiveIndexChange={onActiveIndexChange}
          onSelect={onSelect}
          isFavorite={favorites.isFavorite}
          onToggleFavorite={favorites.onToggleFavorite}
          renderTrailing={(part) => <AddPartPopover part={part} company={company} />}
          className="max-h-96 overflow-y-auto"
        />
      </div>
    );
  }

  return (
    <div className={shell} data-testid="part-quick-results">
      <div className="section-label px-3 py-2 border-b bg-muted/30 flex items-center gap-2">
        Resultados rápidos
        {isLoading && <Loader2 className="h-3 w-3 animate-spin" aria-label="Buscando" />}
      </div>
      {!isLoading && parts.length === 0 && (
        <p className="px-3 py-4 text-sm text-muted-foreground">Nenhuma peça encontrada.</p>
      )}
      <div role="listbox" aria-label={`Resultados para ${query}`}>
        {parts.map((part, i) => {
          const type = itemTypeOf(part);
          const fav = favorites?.isFavorite(part) ?? false;
          return (
            <div
              key={`${type}-${part.id}`}
              role="option"
              aria-selected={i === activeIndex}
              data-testid="part-quick-result"
              data-item-type={type}
              className={cn(
                'px-3 py-2.5 hover:bg-primary/5 cursor-pointer border-b last:border-0 flex items-center justify-between gap-3',
                i === activeIndex && 'bg-primary/10',
              )}
              onMouseEnter={() => onActiveIndexChange?.(i)}
              onClick={() => onSelect(part)}
            >
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-1.5">
                  <span className="font-bold text-sm text-primary">{part.codigo}</span>
                  {type === 'frequent' && (
                    <span className="text-xs text-primary" title="Sugestão para sua profissão">★</span>
                  )}
                </div>
                <div className="text-xs text-muted-foreground line-clamp-1">{part.name || part.descricao}</div>
              </div>
              {favorites && (
                <button
                  type="button"
                  className="h-8 w-8 shrink-0 flex items-center justify-center hover:bg-muted"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={(e) => {
                    e.stopPropagation();
                    favorites.onToggleFavorite(part);
                  }}
                  aria-label={fav ? `Remover ${part.codigo} dos favoritos` : `Adicionar ${part.codigo} aos favoritos`}
                  aria-pressed={fav}
                >
                  <Star className={cn('h-4 w-4', fav ? 'fill-amber-500 text-amber-500' : 'text-muted-foreground/40')} />
                </button>
              )}
              <AddPartPopover part={part} company={company} />
            </div>
          );
        })}
      </div>
      <button
        type="button"
        className="w-full px-3 py-2 text-center text-xs font-semibold text-muted-foreground bg-muted/30 hover:bg-muted/60"
        onClick={onSeeAll}
      >
        Enter para ver todos os resultados
      </button>
      {downloading && (
        <p className="px-3 py-1.5 border-t text-[11px] text-muted-foreground" data-testid="catalog-progress">
          Baixando catálogo… {fmt(catalogProgress!.loaded)}
          {catalogProgress!.total > 0 && ` de ${fmt(catalogProgress!.total)}`}
        </p>
      )}
    </div>
  );
};

export default PartQuickResults;
