import React, { Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ArrowDownUp, Eraser, Loader2, Package, Plus, Search, Share2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { ListCarousel } from '@/components/ListCarousel';
import ListIcon from '@/components/list-icon/ListIcon';
import ListCover from '@/components/list-cover/ListCover';
import AddCoverButton from '@/components/list-cover/AddCoverButton';
import type { CoverUploadMode } from '@/components/list-cover/tabs/UploadTab';
import AfSearchInput from '@/components/AfSearchInput';
import { isTypingTarget } from '@/components/AppHeader';
import QuantityStepper from '@/components/service-orders/QuantityStepper';
import PartResultRow from '@/components/service-orders/PartResultRow';
import { usePartSearch, type DisplayPart } from '@/components/service-orders/usePartSearch';
import FavoriteSuggestionsList, { FavoriteGroupHeader } from '@/components/search/FavoriteSuggestionsList';
import { useCompany } from '@/context/CompanyContext';
import { addItemsToList, type LocalList } from '@/services/localListStorage';
import type { SimplePartItem } from '@/services/partListService';
import type { ListIcon as ListIconData } from '@/types/listIcon';
import type { ListCover as ListCoverData } from '@/types/listCover';
import { showSuccess } from '@/utils/toast';
import { cn } from '@/lib/utils';
import { animateRemoval } from '@/lib/motion';
import PartsListTable from './PartsListTable';
import PartsListSortSheet, { sortItems, type SortDirection, type SortField } from './PartsListSortSheet';
import { useListShareSheet } from './useListShareSheet';
import { useFlashNewItems } from './useFlashNewItems';
import { nameFor, relatedFor, useRelatedParts } from './useRelatedParts';
import { useAfs } from './useAfs';

const AddPartsSheet = lazy(() => import('./AddPartsSheet'));
const PartEditSheet = lazy(() => import('./PartEditSheet'));

export interface PartsListDesktopProps {
  lists: LocalList[];
  activeList: LocalList | null;
  items: SimplePartItem[];
  isLoading: boolean;
  /** Atualiza a tela na hora e grava (com espera opcional de 400 ms). */
  onItemsChange: (items: SimplePartItem[], opts?: { debounce?: boolean }) => void;
  onReload: () => Promise<void>;
  onSelectList: (id: string) => void;
  onCreateList: (name: string, icon?: ListIconData | null) => void;
  onRenameList: (id: string, newName: string, icon?: ListIconData | null) => void;
  onDuplicateList: (id: string) => void;
  onDeleteList: (id: string) => void;
  onReorderLists: (orderedIds: string[]) => void;
  onCoverChange: (cover: ListCoverData | null) => void;
  coverUploadMode: CoverUploadMode;
}

const formatLastUpdated = (isoString: string) => {
  if (!isoString) return '';
  const date = new Date(isoString);
  const now = new Date();
  const timeStr = date.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
  if (date.toDateString() === now.toDateString()) return `hoje às ${timeStr}`;
  return `${date.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric' })} às ${timeStr}`;
};

const isDialogOpen = () =>
  !!document.querySelector('[role="dialog"][data-state="open"], [role="alertdialog"][data-state="open"], [role="menu"]');

const DesktopSkeleton = () => (
  <div className="grid grid-cols-[260px_minmax(0,1fr)] xl:grid-cols-[260px_minmax(0,1fr)_320px] gap-6" aria-label="Carregando lista" data-testid="parts-list-desktop-skeleton">
    <div className="space-y-2">
      <Skeleton className="h-4 w-32 rounded-none" />
      {[0, 1, 2, 3].map((i) => (
        <Skeleton key={i} className="h-14 w-full rounded-none" />
      ))}
    </div>
    <div className="space-y-4">
      <div className="flat-card p-4 flex items-center gap-3">
        <Skeleton className="h-12 w-12 rounded-none" />
        <div className="flex-1 space-y-2">
          <Skeleton className="h-6 w-1/3 rounded-none" />
          <Skeleton className="h-4 w-1/4 rounded-none" />
        </div>
        <Skeleton className="h-9 w-64 rounded-none" />
      </div>
      <Skeleton className="h-14 w-full rounded-none" />
      <div className="flat-card divide-y">
        {[0, 1, 2, 3, 4].map((i) => (
          <div key={i} className="flex items-center gap-3 p-3">
            <Skeleton className="h-6 w-6 rounded-none" />
            <div className="flex-1 space-y-2">
              <Skeleton className="h-4 w-40 rounded-none" />
              <Skeleton className="h-3 w-3/4 rounded-none" />
            </div>
            <Skeleton className="h-4 w-16 rounded-none" />
            <Skeleton className="h-4 w-20 rounded-none" />
            <Skeleton className="h-6 w-8 rounded-none" />
          </div>
        ))}
      </div>
    </div>
    <Skeleton className="hidden xl:block h-80 w-full rounded-none" />
  </div>
);

/** Minha Lista no computador: listas | lista ativa com barra de adição e tabela | painel Editar peça. */
const PartsListDesktop: React.FC<PartsListDesktopProps> = ({
  lists,
  activeList,
  items,
  isLoading,
  onItemsChange,
  onReload,
  onSelectList,
  onCreateList,
  onRenameList,
  onDuplicateList,
  onDeleteList,
  onReorderLists,
  onCoverChange,
  coverUploadMode,
}) => {
  const { company, branding } = useCompany();
  const listName = activeList?.name ?? 'Minha Lista';
  const relatedMap = useRelatedParts(items);
  const flashIds = useFlashNewItems(items, activeList?.id);
  const afs = useAfs();
  // Favoritos e sugestões só são buscados no primeiro foco
  const [searchActivated, setSearchActivated] = useState(false);
  const search = usePartSearch({ enabled: searchActivated });

  const [qty, setQty] = useState<number | ''>(1);
  const [af, setAf] = useState('');
  const [activeResult, setActiveResult] = useState(0);
  const [showResults, setShowResults] = useState(false);
  const [detailedOpen, setDetailedOpen] = useState(false);
  const [sortOpen, setSortOpen] = useState(false);
  const [groupByAf, setGroupByAf] = useState(false);
  const [clearConfirm, setClearConfirm] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [pendingRemove, setPendingRemove] = useState<SimplePartItem | null>(null);
  const searchRef = useRef<HTMLInputElement>(null);
  const barRef = useRef<HTMLDivElement>(null);

  const reloadVoid = useCallback(() => {
    onReload();
  }, [onReload]);

  const share = useListShareSheet({
    items,
    title: listName,
    icon: activeList?.icon,
    cover: activeList?.cover,
    listId: activeList?.id,
    onClear: () => setClearConfirm(true),
    onReload: reloadVoid,
  });

  const itemsRef = useRef(items);
  itemsRef.current = items;

  useEffect(() => {
    setSelectedId(null);
    setEditingId(null);
    setPendingRemove(null);
    setGroupByAf(false);
  }, [activeList?.id]);

  // Com termo, Enter adiciona a 1ª opção; campo vazio só seleciona pelas setas
  const hasTerm = !!search.query.trim();
  useEffect(() => setActiveResult(hasTerm ? 0 : -1), [hasTerm, search.query]);

  // Fecha os resultados ao clicar fora da barra
  useEffect(() => {
    const onDown = (e: MouseEvent) => {
      if (barRef.current && !barRef.current.contains(e.target as Node)) setShowResults(false);
    };
    document.addEventListener('mousedown', onDown);
    return () => document.removeEventListener('mousedown', onDown);
  }, []);

  const editingItem = editingId ? items.find((i) => i.id === editingId) ?? null : null;

  const groups = useMemo(() => {
    if (!groupByAf) return null;
    const map = new Map<string, SimplePartItem[]>();
    items.forEach((i) => {
      const key = (i.af || '').trim();
      const arr = map.get(key);
      if (arr) arr.push(i);
      else map.set(key, [i]);
    });
    return Array.from(map.entries()).sort(([a], [b]) => {
      if (!a) return 1;
      if (!b) return -1;
      return a.localeCompare(b, undefined, { numeric: true });
    });
  }, [items, groupByAf]);

  // Ordem visível (para ↑↓), igual à da tabela
  const visibleOrder = useMemo(() => (groups ? groups.flatMap(([, g]) => g) : items), [groups, items]);

  const addParts = async (parts: { codigo_peca: string; descricao: string; quantidade: number }[], afValue: string) => {
    if (!activeList || parts.length === 0) return;
    await onReload(); // grava pendências antes de somar
    await addItemsToList(
      company,
      activeList.id,
      parts.map((p) => ({ ...p, af: afValue || undefined })),
      { mergeDuplicates: true },
    );
    await onReload();
    showSuccess(parts.length === 1 ? '1 peça adicionada' : `${parts.length} peças adicionadas`);
  };

  const addFromBar = async (part?: DisplayPart) => {
    const quantity = qty === '' || qty <= 0 ? 1 : qty;
    const term = search.query.trim();
    if (part) {
      await addParts([{ codigo_peca: part.codigo, descricao: part.descricao, quantidade: quantity }], af.trim());
    } else if (term) {
      // Peça fora do catálogo: entra com o texto digitado como descrição
      await addParts([{ codigo_peca: '', descricao: term, quantidade: quantity }], af.trim());
    } else {
      return;
    }
    search.setQuery('');
    setQty(1);
    setShowResults(false);
    searchRef.current?.focus();
  };

  const searchResults = hasTerm ? search.results.slice(0, 8) : search.suggestions;

  const handleBarKey = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'ArrowDown' && searchResults.length) {
      e.preventDefault();
      setShowResults(true);
      setActiveResult((i) => Math.min(i + 1, searchResults.length - 1));
    } else if (e.key === 'ArrowUp' && searchResults.length) {
      e.preventDefault();
      setActiveResult((i) => Math.max(i - 1, 0));
    } else if (e.key === 'Enter') {
      e.preventDefault();
      if (searchResults[activeResult]) addFromBar(searchResults[activeResult]);
    } else if (e.key === 'Escape') {
      setShowResults(false);
    }
  };

  const handleRequestRemove = useCallback((id: string) => {
    const item = itemsRef.current.find((i) => i.id === id);
    if (item) setPendingRemove(item);
  }, []);

  const confirmRemove = () => {
    if (!pendingRemove) return;
    const id = pendingRemove.id;
    const wasEditing = editingId === id;
    const wasSelected = selectedId === id;
    setPendingRemove(null);
    animateRemoval(id, () => {
      const order = itemsRef.current;
      const idx = order.findIndex((i) => i.id === id);
      const next = order.filter((i) => i.id !== id);
      onItemsChange(next);
      if (wasEditing) setEditingId(null);
      if (wasSelected) setSelectedId(next[Math.min(idx, next.length - 1)]?.id ?? null);
    });
  };

  const handleEdit = useCallback((item: SimplePartItem) => {
    setSelectedId(item.id);
    setEditingId(item.id);
  }, []);

  const handleSaveEdit = useCallback(
    (updated: SimplePartItem, opts?: { debounce?: boolean }) => {
      onItemsChange(itemsRef.current.map((i) => (i.id === updated.id ? updated : i)), opts);
    },
    [onItemsChange],
  );

  const handleReorder = useCallback(
    (ids: string[]) => {
      const byId = new Map(itemsRef.current.map((i) => [i.id, i]));
      onItemsChange(ids.map((id) => byId.get(id)!).filter(Boolean));
    },
    [onItemsChange],
  );

  const handleSort = (field: SortField, direction: SortDirection) => {
    onItemsChange(sortItems(itemsRef.current, field, direction));
  };

  // Teclado da tabela: ↑↓ navegar · Enter editar · Del remover (fora de campos de texto)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (isTypingTarget(e.target) || isDialogOpen() || e.ctrlKey || e.metaKey || e.altKey) return;
      if ((e.target as HTMLElement)?.closest?.('[data-list-column]')) return;
      const order = visibleOrder;
      if (order.length === 0) return;
      const idx = order.findIndex((i) => i.id === selectedId);
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        e.preventDefault();
        const next = idx < 0 ? 0 : Math.max(0, Math.min(order.length - 1, idx + (e.key === 'ArrowDown' ? 1 : -1)));
        setSelectedId(order[next].id);
        if (editingId) setEditingId(order[next].id);
        document.querySelector(`[data-item-id="${order[next].id}"]`)?.scrollIntoView({ block: 'nearest' });
      } else if (e.key === 'Enter' && idx >= 0) {
        // Enter num botão focado continua clicando o botão
        if ((e.target as HTMLElement)?.closest?.('button, a, [role="button"]')) return;
        e.preventDefault();
        setEditingId(order[idx].id);
      } else if (e.key === 'Delete' && idx >= 0) {
        e.preventDefault();
        setPendingRemove(order[idx]);
      } else if (e.key === 'Escape' && editingId) {
        setEditingId(null);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [visibleOrder, selectedId, editingId]);

  const nameOf = useCallback((item: SimplePartItem) => nameFor(relatedMap, item), [relatedMap]);
  const relatedOf = useCallback((item: SimplePartItem) => relatedFor(relatedMap, item.codigo_peca), [relatedMap]);

  if (isLoading) {
    return (
      <div className="page-shell max-w-[1500px]">
        <DesktopSkeleton />
      </div>
    );
  }

  const units = items.reduce((sum, i) => sum + (Number(i.quantidade) || 0), 0);

  return (
    <div className="page-shell max-w-[1500px]">
      <div
        className={cn(
          'grid gap-6 items-start',
          editingItem ? 'grid-cols-[240px_minmax(0,1fr)_320px]' : 'grid-cols-[260px_minmax(0,1fr)]',
        )}
      >
        {/* Coluna esquerda: listas */}
        <div className="sticky top-24">
          <ListCarousel
            layout="column"
            lists={lists}
            activeListId={activeList?.id ?? ''}
            company={company}
            companyName={branding.name}
            onSelectList={onSelectList}
            onCreateList={onCreateList}
            onRenameList={onRenameList}
            onDuplicateList={onDuplicateList}
            onDeleteList={onDeleteList}
            onReorderLists={onReorderLists}
            onListChanged={reloadVoid}
          />
        </div>

        {/* Centro: lista ativa */}
        <div className="min-w-0 space-y-4">
          {activeList && (
            <div data-testid="parts-list-cover-area">
              {activeList.cover && (
                <ListCover
                  key={activeList.id}
                  cover={activeList.cover}
                  onChange={onCoverChange}
                  uploadMode={coverUploadMode}
                  className="border border-b-0 border-border/60"
                />
              )}
              <div className={cn('group relative flat-card px-4 py-3 flex flex-wrap items-center justify-between gap-3', activeList.cover && 'pt-10')}>
                <div className="flex items-center gap-3 min-w-0">
                  <div
                    className={cn(activeList.cover && 'absolute -top-8 left-4')}
                    data-testid={activeList.cover ? 'list-cover-icon' : undefined}
                  >
                    <ListIcon
                      name={activeList.name}
                      icon={activeList.icon}
                      size={activeList.cover ? 'lg' : 'md'}
                      elevated={!!activeList.cover}
                      className={activeList.cover ? undefined : 'p-2'}
                    />
                  </div>
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-x-2">
                      <h1 className="page-title truncate">{activeList.name}</h1>
                      {!activeList.cover && (
                        <AddCoverButton
                          onChange={onCoverChange}
                          uploadMode={coverUploadMode}
                          className="opacity-0 group-hover:opacity-100 focus-visible:opacity-100 data-[state=open]:opacity-100"
                        />
                      )}
                    </div>
                    <p className="page-summary">
                      <span key={items.length} className="count-pop">{items.length}</span> {items.length === 1 ? 'peça' : 'peças'} · {units} {units === 1 ? 'unidade' : 'unidades'}
                      {activeList.updatedAt && ` · alterada ${formatLastUpdated(activeList.updatedAt)}`}
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-1.5">
                  <Button variant="outline" size="sm" className="rounded-none h-9" onClick={() => setSortOpen(true)} disabled={items.length < 2}>
                    <ArrowDownUp className="h-4 w-4 mr-1.5" /> Ordenar
                  </Button>
                  <Button variant="outline" size="sm" className="rounded-none h-9" onClick={() => setClearConfirm(true)} disabled={items.length === 0}>
                    <Eraser className="h-4 w-4 mr-1.5" /> Limpar
                  </Button>
                  <Button size="sm" className="rounded-none h-9" onClick={share.open}>
                    <Share2 className="icon-pop h-4 w-4 mr-1.5" /> Compartilhar
                  </Button>
                </div>
              </div>
            </div>
          )}

          {/* Barra de adição */}
          <div ref={barRef} className="relative flat-card p-3" data-testid="parts-list-add-bar">
            <div className="flex items-end gap-2">
              <div className="relative flex-1 min-w-0">
                <span className="section-label mb-1 block">Adicionar peça</span>
                <Search className="pointer-events-none absolute left-3 bottom-3 h-4 w-4 text-muted-foreground" />
                <input
                  ref={searchRef}
                  type="search"
                  value={search.query}
                  onChange={(e) => {
                    search.setQuery(e.target.value);
                    setShowResults(true);
                  }}
                  onFocus={() => {
                    setSearchActivated(true);
                    setShowResults(true);
                  }}
                  onKeyDown={handleBarKey}
                  placeholder="Código, descrição ou tags"
                  aria-label="Buscar peça para adicionar"
                  autoComplete="off"
                  data-testid="parts-list-add-search"
                  className="h-10 w-full rounded-none border bg-background pl-9 pr-9 text-sm outline-none focus:border-primary"
                />
                {search.isSearching && <Loader2 className="absolute right-3 bottom-3 h-4 w-4 animate-spin text-muted-foreground" />}
              </div>
              <div>
                <span className="section-label mb-1 block">Qtd</span>
                <QuantityStepper size="sm" value={qty} onChange={setQty} className="[&_button]:rounded-none [&_input]:rounded-none" />
              </div>
              <div className="w-44">
                <span className="section-label mb-1 block">AF</span>
                <AfSearchInput
                  value={af}
                  onChange={setAf}
                  onSelectAf={setAf}
                  availableAfs={afs}
                  inputProps={{ className: 'h-9 rounded-none', placeholder: 'AF (opcional)' }}
                />
              </div>
              <Button
                className="h-9 rounded-none"
                onClick={() => addFromBar(searchResults[activeResult])}
                disabled={!searchResults[activeResult]}
                data-testid="parts-list-add-button"
              >
                <Plus className="icon-spin h-4 w-4 mr-1" /> Adicionar <span className="kbd ml-2 bg-primary-foreground/20 text-primary-foreground border-primary-foreground/30">Enter</span>
              </Button>
            </div>

            {showResults && searchActivated && !hasTerm && (
              <div className="absolute left-3 right-3 top-full z-30 mt-1 flat-card shadow-lg max-h-96 overflow-y-auto" data-testid="parts-list-add-favorites">
                <FavoriteSuggestionsList
                  items={searchResults}
                  isLoading={search.listsLoading}
                  activeIndex={activeResult}
                  onActiveIndexChange={setActiveResult}
                  onSelect={(p) => addFromBar(p)}
                  isFavorite={search.isFavorite}
                  onToggleFavorite={search.toggleFavorite}
                />
              </div>
            )}

            {showResults && hasTerm && (
              <div className="absolute left-3 right-3 top-full z-30 mt-1 flat-card shadow-lg max-h-96 overflow-y-auto" data-testid="parts-list-add-results">
                {searchResults.map((part, i) => (
                  <div
                    key={`${part.itemType}-${part.id}-${part.codigo}`}
                    className={cn(i === activeResult && 'bg-primary/5')}
                    onMouseEnter={() => setActiveResult(i)}
                  >
                    {part.itemType !== 'normal' && (i === 0 || searchResults[i - 1].itemType !== part.itemType) && (
                      <FavoriteGroupHeader type={part.itemType} />
                    )}
                    <PartResultRow
                      part={part}
                      quantity={0}
                      isFavorite={search.isFavorite(part)}
                      isFrequent={search.frequentCodes.has((part.codigo || '').toLowerCase())}
                      onAdd={(p) => addFromBar(p)}
                      onSetQuantity={() => {}}
                      onToggleFavorite={search.toggleFavorite}
                    />
                  </div>
                ))}
                {!search.isSearching && searchResults.length === 0 && (
                  <div className="flex items-center gap-2 pl-3 pr-2 min-h-14" data-testid="parts-list-add-empty">
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-semibold">Não está no catálogo</p>
                      <p className="text-xs text-muted-foreground truncate">Adicionar "{search.query.trim()}" como descrição</p>
                    </div>
                    <Button
                      variant="outline"
                      size="icon"
                      className="h-11 w-11 shrink-0 text-primary rounded-none"
                      aria-label={`Adicionar ${search.query.trim()} fora do catálogo`}
                      onClick={() => addFromBar()}
                    >
                      <Plus className="h-5 w-5" />
                    </Button>
                  </div>
                )}
              </div>
            )}

            <button
              type="button"
              className="mt-2 text-xs font-semibold text-primary hover:underline"
              onClick={() => setDetailedOpen(true)}
              data-testid="parts-list-add-detailed"
            >
              Adicionar detalhado (nome, AF, tags)
            </button>
          </div>

          {/* Tabela */}
          {items.length === 0 ? (
            <div className="flex flex-col items-center text-center gap-2 border border-dashed px-6 py-12 bg-card" data-testid="parts-list-empty">
              <Package className="h-12 w-12 text-muted-foreground/30" />
              <p className="font-semibold">Sua lista está vazia</p>
              <p className="text-sm text-muted-foreground">
                Use a barra acima para buscar uma peça (atalho <span className="kbd">/</span> na busca do topo).
              </p>
            </div>
          ) : (
            <PartsListTable
              variant="desktop"
              items={items}
              groups={groups}
              visibleCount={Number.MAX_SAFE_INTEGER}
              flashIds={flashIds}
              nameOf={nameOf}
              relatedOf={relatedOf}
              onReorder={handleReorder}
              onRequestRemove={handleRequestRemove}
              onEdit={handleEdit}
              selectedId={selectedId}
            />
          )}
        </div>

        {/* Painel direito: Editar peça */}
        {editingItem && (
          <div className="sticky top-24">
            <Suspense fallback={<Skeleton className="h-80 w-full rounded-none" />}>
              <PartEditSheet
                inline
                key={editingItem.id}
                item={editingItem}
                name={nameFor(relatedMap, editingItem)}
                related={relatedFor(relatedMap, editingItem.codigo_peca)}
                onOpenChange={(open) => !open && setEditingId(null)}
                onSave={handleSaveEdit}
                onRequestDelete={handleRequestRemove}
              />
            </Suspense>
          </div>
        )}
      </div>

      <PartsListSortSheet
        open={sortOpen}
        onOpenChange={setSortOpen}
        onSort={handleSort}
        groupByAf={groupByAf}
        onToggleGroupByAf={() => setGroupByAf((v) => !v)}
      />

      {share.element}

      <Suspense fallback={null}>
        {detailedOpen && (
          <AddPartsSheet
            initialMode="detailed"
            onOpenChange={setDetailedOpen}
            listName={listName}
            onConfirm={(parts, afValue) => addParts(parts, afValue)}
            onDetailedAdded={reloadVoid}
          />
        )}
      </Suspense>

      <AlertDialog open={!!pendingRemove} onOpenChange={(open) => !open && setPendingRemove(null)}>
        <AlertDialogContent data-testid="part-remove-confirm">
          <AlertDialogHeader>
            <AlertDialogTitle>Remover peça?</AlertDialogTitle>
            <AlertDialogDescription>
              A peça "{pendingRemove?.codigo_peca || pendingRemove?.descricao || 'S/ Cód'}" será removida desta lista.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction className="bg-red-600 hover:bg-red-700" onClick={confirmRemove}>
              Remover
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog open={clearConfirm} onOpenChange={setClearConfirm}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Limpar a lista?</AlertDialogTitle>
            <AlertDialogDescription>
              Todas as {items.length} peças de "{listName}" serão removidas. Esta ação não pode ser desfeita.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction
              className="bg-red-600 hover:bg-red-700"
              onClick={() => {
                onItemsChange([]);
                setEditingId(null);
                setSelectedId(null);
                showSuccess('Lista limpa.');
              }}
            >
              Limpar
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
};

export default PartsListDesktop;
