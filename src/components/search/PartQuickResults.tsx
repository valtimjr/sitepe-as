import React from 'react';
import { Loader2 } from 'lucide-react';
import AddPartPopover from '@/components/AddPartPopover';
import { cn } from '@/lib/utils';
import type { Part } from '@/types/supabase';
import type { CompanyType } from '@/types/company';
import type { CatalogState } from '@/services/partsCatalog';

interface PartQuickResultsProps {
  query: string;
  parts: Part[];
  isLoading: boolean;
  company: CompanyType;
  onSelect: (part: Part) => void;
  onSeeAll: () => void;
  activeIndex?: number;
  onActiveIndexChange?: (index: number) => void;
  catalogProgress?: CatalogState;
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
  className,
}) => {
  const downloading = catalogProgress?.status === 'downloading';

  return (
    <div
      className={cn('absolute top-full inset-x-0 mt-1 flat-card shadow-lg overflow-hidden z-[100] bg-card', className)}
      data-testid="part-quick-results"
    >
      <div className="section-label px-3 py-2 border-b bg-muted/30 flex items-center gap-2">
        Resultados rápidos
        {isLoading && <Loader2 className="h-3 w-3 animate-spin" aria-label="Buscando" />}
      </div>
      {!isLoading && parts.length === 0 && (
        <p className="px-3 py-4 text-sm text-muted-foreground">Nenhuma peça encontrada.</p>
      )}
      <div role="listbox" aria-label={`Resultados para ${query}`}>
        {parts.map((part, i) => (
          <div
            key={part.id}
            role="option"
            aria-selected={i === activeIndex}
            data-testid="part-quick-result"
            className={cn(
              'px-3 py-2.5 hover:bg-primary/5 cursor-pointer border-b last:border-0 flex items-center justify-between gap-3',
              i === activeIndex && 'bg-primary/10',
            )}
            onMouseEnter={() => onActiveIndexChange?.(i)}
            onClick={() => onSelect(part)}
          >
            <div className="flex-1 min-w-0">
              <div className="font-bold text-sm text-primary">{part.codigo}</div>
              <div className="text-xs text-muted-foreground line-clamp-1">{part.name || part.descricao}</div>
            </div>
            <AddPartPopover part={part} company={company} />
          </div>
        ))}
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
