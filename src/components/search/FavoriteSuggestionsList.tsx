import React from 'react';
import { Star } from 'lucide-react';
import { Skeleton } from '@/components/ui/skeleton';
import { cn } from '@/lib/utils';
import type { DisplayPart, PartItemType } from '@/hooks/useFavoriteSuggestions';

export const EMPTY_FAVORITES_TEXT = 'Você ainda não tem favoritos — toque na ☆ de uma peça';

const HEADERS: Record<PartItemType, { label: string; className: string; icon?: boolean }> = {
  favorite: { label: 'Meus favoritos', className: 'text-amber-700 bg-amber-50 dark:bg-amber-950/40 dark:text-amber-300', icon: true },
  frequent: { label: 'Sugestões para sua profissão', className: 'text-primary bg-primary/5' },
  normal: { label: 'Resultados da busca', className: 'text-muted-foreground bg-muted/40' },
};

/** Cabeçalho de grupo (não selecionável pelas setas). */
export const FavoriteGroupHeader: React.FC<{ type: PartItemType; className?: string }> = ({ type, className }) => {
  const h = HEADERS[type];
  return (
    <div
      role="presentation"
      className={cn('section-label flex items-center gap-1.5 px-3 py-1.5 border-b', h.className, className)}
      data-testid={`fav-group-${type}`}
    >
      {h.icon && <Star className="h-3.5 w-3.5 fill-amber-500 text-amber-500" />}
      {h.label}
    </div>
  );
};

interface FavoriteSuggestionsListProps {
  items: DisplayPart[];
  isLoading?: boolean;
  activeIndex?: number;
  onActiveIndexChange?: (index: number) => void;
  onSelect: (part: DisplayPart) => void;
  isFavorite: (part: DisplayPart) => boolean;
  onToggleFavorite: (part: DisplayPart) => void;
  /** Conteúdo à direita de cada linha (ex.: botão de adicionar à lista). */
  renderTrailing?: (part: DisplayPart) => React.ReactNode;
  ariaLabel?: string;
  className?: string;
}

/** Lista com "Meus favoritos" e "Sugestões para sua profissão", estrela e item ativo para teclado. */
const FavoriteSuggestionsList: React.FC<FavoriteSuggestionsListProps> = ({
  items,
  isLoading,
  activeIndex = -1,
  onActiveIndexChange,
  onSelect,
  isFavorite,
  onToggleFavorite,
  renderTrailing,
  ariaLabel = 'Favoritos e sugestões',
  className,
}) => {
  if (items.length === 0) {
    if (isLoading) {
      return (
        <div className={cn('p-3 space-y-3', className)} aria-label="Carregando favoritos">
          {[0, 1, 2].map((i) => (
            <div key={i} className="space-y-1.5">
              <Skeleton className="h-4 w-24 rounded-none" />
              <Skeleton className="h-3 w-3/4 rounded-none" />
            </div>
          ))}
        </div>
      );
    }
    return (
      <p className={cn('px-3 py-4 text-sm text-muted-foreground', className)} data-testid="favorites-empty">
        {EMPTY_FAVORITES_TEXT}
      </p>
    );
  }

  const hasGroups = items.some((p) => p.itemType !== 'normal');

  return (
    <div role="listbox" aria-label={ariaLabel} className={className} data-testid="favorite-suggestions-list">
      {items.map((part, i) => {
        const showHeader = hasGroups && (i === 0 || items[i - 1].itemType !== part.itemType);
        const fav = isFavorite(part);
        const label = part.codigo || part.descricao;
        return (
          <React.Fragment key={`${part.itemType}-${part.id}-${part.codigo}`}>
            {showHeader && <FavoriteGroupHeader type={part.itemType} />}
            <div
              role="option"
              aria-selected={i === activeIndex}
              data-testid="favorite-suggestion-item"
              data-item-type={part.itemType}
              className={cn(
                'flex items-center gap-1 border-b last:border-0 pl-3 pr-1 cursor-pointer hover:bg-primary/5',
                i === activeIndex && 'bg-primary/10',
              )}
              onMouseEnter={() => onActiveIndexChange?.(i)}
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => onSelect(part)}
            >
              <div className="flex-1 min-w-0 py-2">
                <div className="flex items-center gap-1.5">
                  <span className="text-sm font-bold text-primary truncate">{part.codigo || 'S/ Cód'}</span>
                  {part.itemType === 'frequent' && (
                    <span className="text-primary text-xs font-bold" title="Peça recomendada para sua profissão">★</span>
                  )}
                </div>
                <div className="text-xs text-muted-foreground line-clamp-1">{part.name || part.descricao}</div>
              </div>
              <button
                type="button"
                className="h-9 w-9 shrink-0 flex items-center justify-center hover:bg-muted"
                onMouseDown={(e) => e.preventDefault()}
                onClick={(e) => {
                  e.stopPropagation();
                  onToggleFavorite(part);
                }}
                aria-label={fav ? `Remover ${label} dos favoritos` : `Adicionar ${label} aos favoritos`}
                aria-pressed={fav}
              >
                <Star className={cn('h-4 w-4', fav ? 'fill-amber-500 text-amber-500' : 'text-muted-foreground/40')} />
              </button>
              {renderTrailing && (
                <div onClick={(e) => e.stopPropagation()} onMouseDown={(e) => e.stopPropagation()}>
                  {renderTrailing(part)}
                </div>
              )}
            </div>
          </React.Fragment>
        );
      })}
    </div>
  );
};

export default FavoriteSuggestionsList;
