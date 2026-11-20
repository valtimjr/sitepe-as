import React from 'react';
import { GripVertical } from 'lucide-react';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { SortableTableBody } from '@/components/sortable/SortableList';
import type { SimplePartItem } from '@/services/partListService';
import type { RelatedPart } from '@/types/supabase';
import PartsListMobileRow from './PartsListMobileRow';
import { useAnimateOnce } from '@/hooks/use-animate-once';
import { cn } from '@/lib/utils';

interface PartsListTableProps {
  items: SimplePartItem[];
  /** Grupos por AF (quando "Agrupar por AF" está ligado; o arrastar fica desligado). */
  groups: [string, SimplePartItem[]][] | null;
  visibleCount: number;
  flashIds: Set<string>;
  nameOf: (item: SimplePartItem) => string | undefined;
  relatedOf: (item: SimplePartItem) => RelatedPart[];
  onReorder: (ids: string[]) => void;
  onRequestRemove: (id: string) => void;
  onEdit: (item: SimplePartItem) => void;
  /** "desktop": colunas AF e Relacionados, linha selecionada e rodapé com totais. */
  variant?: 'mobile' | 'desktop';
  selectedId?: string | null;
}

/** Tabela da Minha Lista no celular: linhas separadas por traço, alça | peça | Qtd | lixeira. */
const PartsListTable: React.FC<PartsListTableProps> = ({
  items,
  groups,
  visibleCount,
  flashIds,
  nameOf,
  relatedOf,
  onReorder,
  onRequestRemove,
  onEdit,
  variant = 'mobile',
  selectedId = null,
}) => {
  const dragEnabled = !groups;
  const isDesktop = variant === 'desktop';
  const colCount = isDesktop ? 6 : 4;
  // Cascata só no primeiro carregamento; só opacidade (o @dnd-kit controla o transform das linhas)
  const animateIn = useAnimateOnce(items.length > 0);

  const renderRow = (item: SimplePartItem) => (
    <PartsListMobileRow
      key={item.id}
      item={item}
      name={nameOf(item)}
      related={relatedOf(item)}
      dragEnabled={dragEnabled}
      flash={flashIds.has(item.id)}
      onRequestRemove={onRequestRemove}
      onEdit={onEdit}
      variant={variant}
      selected={item.id === selectedId}
    />
  );

  const renderOverlay = (id: string) => {
    const item = items.find((i) => i.id === id);
    if (!item) return null;
    const name = nameOf(item);
    return (
      <div className="flex items-center gap-1 py-1.5 pr-2">
        <span className="flex h-11 w-9 shrink-0 items-center justify-center text-muted-foreground">
          <GripVertical className="h-4 w-4" />
        </span>
        <div className="flex-1 min-w-0">
          <span className="block text-sm font-bold text-blue-600 dark:text-blue-400 truncate">
            {item.codigo_peca || 'S/ Cód'}
            {name && ` · ${name}`}
          </span>
          <span className="block text-xs text-muted-foreground uppercase truncate">{item.descricao || 'S/ Desc'}</span>
        </div>
        <span className="w-11 text-center text-base font-bold tabular-nums">{item.quantidade ?? 1}</span>
      </div>
    );
  };

  const renderGroups = () => {
    let shown = 0;
    return groups!.map(([af, groupItems]) => {
      if (shown >= visibleCount) return null;
      const slice = groupItems.slice(0, visibleCount - shown);
      shown += slice.length;
      return (
        <React.Fragment key={af || '__none'}>
          <TableRow className="border-b bg-muted/40 hover:bg-muted/40" data-testid="parts-list-af-group">
            <TableCell colSpan={colCount} className="px-2 py-1.5 text-xs font-bold uppercase tracking-wide text-muted-foreground">
              {af ? `AF ${af}` : 'Sem AF'} ({groupItems.length})
            </TableCell>
          </TableRow>
          {slice.map(renderRow)}
        </React.Fragment>
      );
    });
  };

  const table = (
    <Table className="table-fixed" data-testid="parts-list-table">
      <TableHeader>
        <TableRow className="hover:bg-transparent">
          <TableHead className="w-9 h-8 p-0">
            <span className="sr-only">Arrastar</span>
          </TableHead>
          <TableHead className={isDesktop ? 'h-9 pl-0 pr-2 section-label' : 'h-8 pl-0 pr-2 text-xs font-bold'}>
            {isDesktop ? 'Código · Descrição' : 'Código / Descrição'}
          </TableHead>
          {isDesktop && <TableHead className="w-28 h-9 px-2 section-label">AF</TableHead>}
          {isDesktop && <TableHead className="w-36 h-9 px-2 section-label">Relacionados</TableHead>}
          <TableHead className={isDesktop ? 'w-16 h-9 px-1 text-center section-label' : 'w-11 h-8 px-1 text-center text-xs font-bold'}>Qtd</TableHead>
          <TableHead className="w-10 h-8 p-0">
            <span className="sr-only">Remover</span>
          </TableHead>
        </TableRow>
      </TableHeader>
      {dragEnabled ? (
        <SortableTableBody ids={items.map((i) => i.id)} onReorder={onReorder} renderOverlay={renderOverlay} className={cn(animateIn && 'stagger-fade')}>
          {items.map(renderRow)}
        </SortableTableBody>
      ) : (
        <TableBody className={cn(animateIn && 'stagger-fade')}>{renderGroups()}</TableBody>
      )}
    </Table>
  );

  if (!isDesktop) return table;

  const units = items.reduce((sum, i) => sum + (Number(i.quantidade) || 0), 0);
  return (
    <div className="flat-card animate-content-in">
      {table}
      <div className="flex flex-wrap items-center justify-between gap-2 border-t bg-muted/30 px-3 py-2 text-xs text-muted-foreground" data-testid="parts-list-footer">
        <span className="font-semibold text-foreground/80">
          {items.length} {items.length === 1 ? 'peça' : 'peças'} · {units} {units === 1 ? 'unidade' : 'unidades'}
        </span>
        <span className="flex items-center gap-1.5">
          <span className="kbd">↑↓</span> navegar · <span className="kbd">Enter</span> editar · <span className="kbd">Del</span> remover
        </span>
      </div>
    </div>
  );
};

export default PartsListTable;
