"use client";

import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { useAppRefresh } from '@/hooks/useAppRefresh';
import ResponsiveSheetContent from '@/components/responsive/ResponsiveSheetContent';
import { useParams, Link, useLocation } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { List as ListIcon, Tag, Loader2, Check, PlusCircle, XCircle, ChevronLeft, Plus } from 'lucide-react';
import { MadeWithDyad } from "@/components/made-with-dyad";
import { showSuccess, showError, showLoading, dismissToast } from '@/utils/toast';
import { getCustomListItems, getCustomListById, updateCustomListCover } from '@/services/customListService';
import type { ListCover as ListCoverData } from '@/types/listCover';
import ListCover from '@/components/list-cover/ListCover';
import AddCoverButton from '@/components/list-cover/AddCoverButton';
import CoverIconOverlap from '@/components/list-cover/CoverIconOverlap';
import { useSession } from '@/components/SessionContextProvider';
import { CustomList, CustomListItem, Part, RelatedPart, MangueiraItemData } from '@/types/supabase';
import { exportDataAsCsv, exportDataAsJson, addSimplePartItem, getAfsFromService, Af, getParts } from '@/services/partListService';
import { getListsData, addItemToList, createList, LocalList } from '@/services/localListStorage';
import ListIconView from '@/components/list-icon/ListIcon';
import type { ListIcon as CustomListIcon } from '@/types/listIcon';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { lazyGenerateCustomListPdf } from '@/utils/pdfExportUtils';
import { cn } from '@/lib/utils';
import { useIsCompact } from '@/hooks/use-compact';
import CustomListMobileHeader from '@/components/custom-list/CustomListMobileHeader';
import CustomListShareSheet from '@/components/custom-list/CustomListShareSheet';
import CustomListActionBar from '@/components/custom-list/CustomListActionBar';
import CustomListSelectionBar from '@/components/custom-list/CustomListSelectionBar';
import { Sheet, SheetHeader, SheetTitle, SheetFooter, SheetDescription } from '@/components/ui/sheet';
import { Checkbox } from '@/components/ui/checkbox';
import AfSearchInput from '@/components/AfSearchInput';
import { Label } from '@/components/ui/label';
import { useIsMobile } from '@/hooks/use-mobile';
import { ResponsivePopover, ResponsivePopoverContent, ResponsivePopoverTrigger } from '@/components/responsive/ResponsivePopover';
import { Separator } from '@/components/ui/separator';
import RelatedPartDisplay from '@/components/RelatedPartDisplay';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import { useCompany } from '@/context/CompanyContext';

const CREATE_NEW_LIST = '__create_new_list__';

/** Área de toque de 40px em volta da checkbox. */
const CheckboxHit: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <label className="flex h-10 w-10 items-center justify-center cursor-pointer">{children}</label>
);

const CustomListPage: React.FC = () => {
  const { listId } = useParams<{ listId: string }>();
  const { company, branding } = useCompany();
  const location = useLocation();
  const [items, setItems] = useState<CustomListItem[]>([]);
  const [listTitle, setListTitle] = useState('Carregando Lista...');
  const [listIconData, setListIconData] = useState<CustomListIcon | null>(null);
  const [listCover, setListCover] = useState<ListCoverData | null>(null);
  const [bigIconVisible, setBigIconVisible] = useState(true);
  const { profile } = useSession();
  const canEditCover = profile?.role === 'admin' || profile?.role === 'moderator';
  const [isLoading, setIsLoading] = useState(true);

  const [selectedItemIds, setSelectedItemIds] = useState<Set<string>>(new Set());
  const [isExportSheetOpen, setIsExportSheetOpen] = useState(false);
  const [afForExport, setAfForExport] = useState('');
  const [allAvailableAfs, setAllAvailableAfs] = useState<Af[]>([]);
  const [isLoadingAfs, setIsLoadingAfs] = useState(true);
  const [allAvailableParts, setAllAvailableParts] = useState<Part[]>([]);
  const [lists, setLists] = useState<LocalList[]>([]);
  const [selectedListId, setSelectedListId] = useState<string>('');
  const [isCreatingList, setIsCreatingList] = useState(false);
  const [newListName, setNewListName] = useState('');
  const [isSubmittingList, setIsSubmittingList] = useState(false);

  // Estados temporários para a edição de quantidades durante a exportação
  const [exportQuantities, setExportQuantities] = useState<Record<string, number | "">>({});
  const [exportQuantityErrors, setExportQuantityErrors] = useState<Record<string, boolean>>({});

  const [openRelatedItemsPopoverId, setOpenRelatedItemsPopoverId] = useState<string | null>(null);

  const isMobile = useIsMobile();
  const isCompact = useIsCompact();
  const [isShareOpen, setIsShareOpen] = useState(false);

  useEffect(() => {
    if (isExportSheetOpen) {
      setIsCreatingList(false);
      getListsData(company).then(data => {
        setLists(data.lists);
        setSelectedListId(data.activeListId);
      });
    }
  }, [isExportSheetOpen, company]);

  const handleCreateExportList = async () => {
    if (!newListName.trim()) return;
    setIsSubmittingList(true);
    try {
      const created = await createList(company, newListName);
      const data = await getListsData(company);
      setLists(data.lists);
      setSelectedListId(created.id);
      setIsCreatingList(false);
      setNewListName('');
      showSuccess(`Lista "${created.name}" criada!`);
    } catch {
      showError('Erro ao criar nova lista.');
    } finally {
      setIsSubmittingList(false);
    }
  };

  const loadList = useCallback(async () => {
    if (!listId) return;
    setIsLoading(true);
    try {
      const listData = await getCustomListById(listId, company);
      if (listData) {
        setListTitle(listData.title);
        setListIconData(listData.icon ?? null);
        setListCover(listData.cover ?? null);
      } else {
        setListTitle('Lista Não Encontrada');
        showError('Lista não encontrada ou você não tem permissão para acessá-la.');
        setIsLoading(false);
        return;
      }
      const fetchedItems = await getCustomListItems(listId, company);
      setItems(fetchedItems);
    } catch (error) {
      console.error('Erro ao carregar a lista personalizada:', error);
      showError('Erro ao carregar a lista personalizada.');
      setItems([]);
    } finally {
      setIsLoading(false);
    }
  }, [listId, company]);

  const handleCoverChange = async (cover: ListCoverData | null) => {
    if (!listId) return;
    const previous = listCover;
    setListCover(cover);
    try {
      await updateCustomListCover(listId, cover);
    } catch (error) {
      setListCover(previous);
      showError((error as Error).message || 'Erro ao salvar a capa.');
    }
  };
  const coverOnChange = canEditCover ? handleCoverChange : undefined;

  const loadAfsAndParts = useCallback(async () => {
    setIsLoadingAfs(true);
    try {
      const [afs, parts] = await Promise.all([getAfsFromService(company), getParts(company)]);
      setAllAvailableAfs(afs);
      setAllAvailableParts(parts);
    } catch (error) {
      console.error('Erro ao carregar AFs e Peças:', error);
    } finally {
      setIsLoadingAfs(false);
    }
  }, [company]);

  useEffect(() => {
    loadList();
    loadAfsAndParts();
  }, [loadList, loadAfsAndParts]);

  useAppRefresh(() => Promise.all([loadList(), loadAfsAndParts()]));

  useEffect(() => {
    document.title = `${listTitle} - AutoBoard (${branding.name})`;
  }, [listTitle, branding.name]);

  useEffect(() => {
    if (!isLoading && location.hash) {
      const id = location.hash.substring(1);
      const element = document.getElementById(id);
      if (element) {
        setTimeout(() => {
          element.scrollIntoView({ behavior: 'smooth', block: 'start' });
        }, 100);
      }
    }
  }, [isLoading, location.hash, items]);

  const itemsToProcess = useMemo(() => {
    if (selectedItemIds.size === 0) {
      return items;
    }

    // Filtra para incluir itens selecionados e os subtítulos/separadores relevantes
    const finalItems = items.filter((item, index) => {
      // Sempre inclui itens selecionados
      if (selectedItemIds.has(item.id)) {
        return true;
      }

      // Inclui subtítulos ou separadores apenas se houver um item selecionado dentro de seu "grupo"
      if (item.type === 'subtitle' || item.type === 'separator') {
        // Encontra o próximo subtítulo ou separador para definir o limite do grupo
        let nextBoundaryIndex = items.findIndex((nextItem, nextIndex) => 
          nextIndex > index && (nextItem.type === 'subtitle' || nextItem.type === 'separator')
        );
        if (nextBoundaryIndex === -1) {
          nextBoundaryIndex = items.length;
        }
        
        // Verifica se algum item dentro deste grupo está selecionado
        const itemsInGroup = items.slice(index + 1, nextBoundaryIndex);
        return itemsInGroup.some(groupItem => selectedItemIds.has(groupItem.id));
      }

      return false;
    });

    return finalItems;
  }, [items, selectedItemIds]);

  const formatListText = (itemsToFormat: CustomListItem[]) => {
    if (itemsToFormat.length === 0) return '';
    let formattedText = `${listTitle} (${branding.name})\n\n`;
    itemsToFormat.forEach(item => {
      if (item.type === 'separator') {
        formattedText += '--------------------\n';
        return;
      }
      if (item.type === 'subtitle') {
        formattedText += `\n--- ${item.item_name.toUpperCase()} ---\n`;
        return;
      }
      if (item.type === 'mangueira' && item.mangueira_data) {
        const data = item.mangueira_data;
        formattedText += `1 - Mangueira: ${data.mangueira.name || data.mangueira.codigo} (Cód: ${data.mangueira.codigo}) - Corte: ${data.corte_cm} cm\n`;
        formattedText += `    Conexão 1: ${data.conexao1.name || data.conexao1.codigo} (Cód: ${data.conexao1.codigo})\n`;
        formattedText += `    Conexão 2: ${data.conexao2.name || data.conexao2.codigo} (Cód: ${data.conexao2.codigo})\n`;
        return;
      }
      const quantidade = item.quantity;
      const nome = item.item_name || '';
      const codigo = item.part_code ? ` (Cód: ${item.part_code})` : '';
      const descricao = item.description || '';
      formattedText += `${quantidade} - ${nome} ${descricao}${codigo}`.trim() + '\n';
    });
    return formattedText.trim();
  };

  const handleCopyList = async () => {
    if (itemsToProcess.length === 0) {
      showError('A lista está vazia ou nenhum item selecionado para copiar.');
      return;
    }
    const textToCopy = formatListText(itemsToProcess);
    try {
      await navigator.clipboard.writeText(textToCopy);
      showSuccess('Lista de peças copiada para a área de transferência!');
    } catch (err) {
      console.error('Erro ao copiar a lista:', err);
      showError('Erro ao copiar a lista. Por favor, tente novamente.');
    }
  };

  const handleExportCsv = () => {
    if (itemsToProcess.length === 0) {
      showError('Nenhum item para exportar.');
      return;
    }
    exportDataAsCsv(itemsToProcess, `${listTitle.replace(/\s/g, '_')}_itens.csv`);
    showSuccess('Lista exportada para CSV com sucesso!');
  };

  const handleExportPdf = async () => {
    if (itemsToProcess.length === 0) {
      showError('Nenhum item para exportar.');
      return;
    }
    try {
      await lazyGenerateCustomListPdf(itemsToProcess, {
        title: listTitle,
        listIcon: listIconData,
        cover: listCover,
        companyName: branding.name,
        logoUrl: branding.logo,
      });
      showSuccess('PDF gerado com sucesso!');
    } catch (error) {
      console.error('Erro ao gerar PDF:', error);
      showError('Erro ao gerar o PDF.');
    }
  };

  const canNativeShare = typeof navigator !== 'undefined' && typeof navigator.share === 'function';

  const handleNativeShare = async () => {
    if (itemsToProcess.length === 0) {
      showError('Nenhum item para compartilhar.');
      return;
    }
    try {
      await navigator.share({ title: listTitle, text: formatListText(itemsToProcess) });
    } catch (err) {
      if ((err as DOMException)?.name !== 'AbortError') {
        console.error('Erro ao compartilhar a lista:', err);
        showError('Não foi possível compartilhar a lista.');
      }
    }
  };

  const selectableItems = useMemo(() => items.filter(i => i.type === 'item' || i.type === 'mangueira'), [items]);
  const isAllSelected = selectableItems.length > 0 && selectedItemIds.size === selectableItems.length;
  const isIndeterminate = selectedItemIds.size > 0 && !isAllSelected;

  const handleToggleSelectAll = () => {
    if (isAllSelected) {
      setSelectedItemIds(new Set());
    } else {
      const allItemIds = new Set(selectableItems.map(item => item.id));
      setSelectedItemIds(allItemIds);
    }
  };

  const handleSelectItem = (id: string, checked: boolean) => {
    setSelectedItemIds(prev => {
      const newSelection = new Set(prev);
      if (checked) {
        newSelection.add(id);
      } else {
        newSelection.delete(id);
      }
      return newSelection;
    });
  };

  const handleSubtitleSelect = (subtitleItem: CustomListItem, isChecked: boolean) => {
    const startIndex = items.findIndex(i => i.id === subtitleItem.id);
    if (startIndex === -1) return;
    let endIndex = items.findIndex((i, idx) => idx > startIndex && i.type === 'subtitle');
    if (endIndex === -1) {
      endIndex = items.length;
    }
    const itemsInGroup = items.slice(startIndex, endIndex);
    const selectableIdsInGroup = itemsInGroup
      .filter(i => i.type === 'item' || i.type === 'mangueira')
      .map(item => item.id);
    setSelectedItemIds(prev => {
      const newSelection = new Set(prev);
      if (isChecked) {
        selectableIdsInGroup.forEach(id => newSelection.add(id));
      } else {
        selectableIdsInGroup.forEach(id => newSelection.delete(id));
      }
      return newSelection;
    });
  };

  const getTargetExportItems = useCallback(() => {
    if (selectedItemIds.size > 0) {
      return items.filter(item => selectedItemIds.has(item.id) && (item.type === 'item' || item.type === 'mangueira'));
    }
    return items.filter(item => item.type === 'item' || item.type === 'mangueira');
  }, [items, selectedItemIds]);

  const handleExportSelectedToMyList = () => {
    const targetItems = getTargetExportItems();
    if (targetItems.length === 0) {
      showError('Nenhum item disponível para exportar.');
      return;
    }

    const initialQuantities: Record<string, number | ""> = {};
    targetItems.forEach(item => {
      if (item.type === 'mangueira' && item.mangueira_data) {
        initialQuantities[`${item.id}_mangueira`] = 1;
        initialQuantities[`${item.id}_conexao1`] = 1;
        initialQuantities[`${item.id}_conexao2`] = 1;
      } else {
        initialQuantities[item.id] = item.quantity || 1;
      }
    });

    setExportQuantities(initialQuantities);
    setExportQuantityErrors({});
    setAfForExport('');
    setIsExportSheetOpen(true);
  };

  const handleConfirmExport = async () => {
    if (!afForExport.trim()) {
      showError('Por favor, selecione um AF para os itens exportados.');
      return;
    }
    if (!selectedListId) {
      showError('Por favor, selecione uma lista de destino.');
      return;
    }
    const targetItems = getTargetExportItems();
    if (targetItems.length === 0) {
      showError('Nenhum item selecionado para exportar.');
      return;
    }

    // Validação de quantidades
    const errors: Record<string, boolean> = {};
    let hasValidationError = false;
    let firstErrorItemName = '';

    for (const item of targetItems) {
      if (item.type === 'mangueira' && item.mangueira_data) {
        const keys = [
          { key: `${item.id}_mangueira`, name: `Mangueira (${item.mangueira_data.mangueira.name || item.mangueira_data.mangueira.codigo})` },
          { key: `${item.id}_conexao1`, name: `Conexão 1 (${item.mangueira_data.conexao1.name || item.mangueira_data.conexao1.codigo})` },
          { key: `${item.id}_conexao2`, name: `Conexão 2 (${item.mangueira_data.conexao2.name || item.mangueira_data.conexao2.codigo})` }
        ];

        for (const k of keys) {
          const val = exportQuantities[k.key];
          const num = val === '' ? 0 : Number(val);
          if (val === '' || isNaN(num) || num <= 0) {
            errors[k.key] = true;
            if (!hasValidationError) {
              hasValidationError = true;
              firstErrorItemName = k.name;
            }
          }
        }
      } else {
        const val = exportQuantities[item.id];
        const num = val === '' ? 0 : Number(val);
        if (val === '' || isNaN(num) || num <= 0) {
          errors[item.id] = true;
          if (!hasValidationError) {
            hasValidationError = true;
            firstErrorItemName = item.item_name || item.part_code || 'Peça';
          }
        }
      }
    }

    if (hasValidationError) {
      setExportQuantityErrors(errors);
      showError(`Informe uma quantidade válida (maior que 0) para "${firstErrorItemName}".`);
      return;
    }

    const loadingToastId = showLoading(`Exportando ${targetItems.length} itens...`);
    try {
      for (const item of targetItems) {
        if (item.type === 'mangueira' && item.mangueira_data) {
          const data = item.mangueira_data;
          const mQty = Number(exportQuantities[`${item.id}_mangueira`]);
          const c1Qty = Number(exportQuantities[`${item.id}_conexao1`]);
          const c2Qty = Number(exportQuantities[`${item.id}_conexao2`]);

          await addItemToList(company, selectedListId, {
            codigo_peca: data.mangueira.codigo || '',
            descricao: `Mangueira: ${data.mangueira.name || data.mangueira.codigo} - Corte: ${data.corte_cm} cm`,
            quantidade: mQty,
            af: afForExport.trim(),
          });

          await addItemToList(company, selectedListId, {
            codigo_peca: data.conexao1.codigo || '',
            descricao: `Conexão 1: ${data.conexao1.name || data.conexao1.codigo}`,
            quantidade: c1Qty,
            af: afForExport.trim(),
          });

          await addItemToList(company, selectedListId, {
            codigo_peca: data.conexao2.codigo || '',
            descricao: `Conexão 2: ${data.conexao2.name || data.conexao2.codigo}`,
            quantidade: c2Qty,
            af: afForExport.trim(),
          });

        } else if (item.type === 'item') {
          const qty = Number(exportQuantities[item.id]);
          await addItemToList(company, selectedListId, {
            codigo_peca: item.part_code || '',
            descricao: item.description || item.item_name,
            quantidade: qty,
            af: afForExport.trim(),
          });
        }
      }
      showSuccess(`${targetItems.length} item(s) exportado(s) com sucesso!`);
      setSelectedItemIds(new Set());
      setIsExportSheetOpen(false);
      setAfForExport('');
      setExportQuantities({});
      setExportQuantityErrors({});
    } catch (error) {
      console.error('Erro ao exportar itens:', error);
      showError(`Erro ao exportar itens para 'Minha Lista de Peças'.`);
    } finally {
      dismissToast(loadingToastId);
    }
  };

  const renderItemRow = (item: CustomListItem, index: number) => {
    const isSeparator = item.type === 'separator';
    const isSubtitle = item.type === 'subtitle';
    const isMangueira = item.type === 'mangueira';
    const isItem = item.type === 'item';

    const previousItem = index > 0 ? items[index - 1] : null;
    const showMangueiraHeader = isMangueira && (!previousItem || previousItem.type !== 'mangueira');

    if (isSeparator) {
      return (
        <TableRow key={item.id} id={item.id} className="bg-muted/50 border-y border-dashed">
          <TableCell colSpan={isMobile ? 4 : 6} className="text-center font-mono text-sm font-bold text-foreground italic p-2">
            <Separator className="my-0 bg-foreground/50 h-px" />
          </TableCell>
        </TableRow>
      );
    }

    if (isSubtitle) {
      const startIndex = items.findIndex(i => i.id === item.id);
      let endIndex = items.findIndex((i, idx) => idx > startIndex && i.type === 'subtitle');
      if (endIndex === -1) endIndex = items.length;
      const groupSelectableItems = items.slice(startIndex, endIndex).filter(i => i.type === 'item' || i.type === 'mangueira');
      const selectedInGroupCount = groupSelectableItems.filter(i => selectedItemIds.has(i.id)).length;
      const isGroupAllSelected = groupSelectableItems.length > 0 && selectedInGroupCount === groupSelectableItems.length;
      const isGroupIndeterminate = selectedInGroupCount > 0 && !isGroupAllSelected;

      return (
        <TableRow key={item.id} id={item.id} className="bg-accent/10 hover:bg-accent/50 border-y-2 border-primary/50 scroll-mt-40 lg:scroll-mt-24">
          <TableCell className="w-[44px] p-0.5">
            <CheckboxHit>
              <Checkbox
                checked={isGroupAllSelected ? true : isGroupIndeterminate ? 'indeterminate' : false}
                onCheckedChange={(checked) => handleSubtitleSelect(item, checked === true)}
                aria-label={`Selecionar todos os itens em ${item.item_name}`}
              />
            </CheckboxHit>
          </TableCell>
          <TableCell colSpan={isMobile ? 3 : 5} className="text-left font-bold text-lg text-primary p-2">
            {item.item_name}
          </TableCell>
        </TableRow>
      );
    }

    if (isMangueira) {
      const data = item.mangueira_data;
      if (!data) return null;

      return (
        <React.Fragment key={item.id}>
          {showMangueiraHeader && (
            <TableRow className="bg-muted/50 border-y border-primary/50">
              <TableHead className="w-[40px] p-2"></TableHead>
              <TableHead className="w-[4rem] p-2 text-center font-bold text-sm">Qtd</TableHead>
              <TableHead className="w-auto whitespace-normal break-words p-2 text-left font-bold text-sm">Mangueira</TableHead>
              <TableHead className="w-[6rem] p-2 text-center font-bold text-sm">Corte (cm)</TableHead>
              {isMobile ? (
                <TableHead className="w-auto whitespace-normal break-words p-2 text-left font-bold text-sm" colSpan={2}>Conexões</TableHead>
              ) : (
                <>
                  <TableHead className="w-auto whitespace-normal break-words p-2 text-left font-bold text-sm">Conexão 1</TableHead>
                  <TableHead className="w-auto whitespace-normal break-words p-2 text-left font-bold text-sm">Conexão 2</TableHead>
                </>
              )}
            </TableRow>
          )}
          <TableRow key={item.id} id={item.id}>
            <TableCell className="w-[44px] p-0.5">
              <CheckboxHit>
                <Checkbox
                  checked={selectedItemIds.has(item.id)}
                  onCheckedChange={(checked) => handleSelectItem(item.id, checked === true)}
                  aria-label={`Selecionar item ${item.item_name}`}
                />
              </CheckboxHit>
            </TableCell>
            <TableCell className="w-[4rem] p-2 text-center font-medium">1</TableCell>
            <TableCell className="w-auto whitespace-normal break-words p-2 text-left">
              <div className="flex flex-col items-start">
                <span className="font-medium text-sm text-primary whitespace-normal break-words">Cód.: {data.mangueira.codigo}</span>
                <span className="text-[9pt] text-foreground whitespace-normal break-words">{data.mangueira.name}</span>
                {data.mangueira.description && (
                  <span className="text-[8pt] italic text-foreground/90 max-w-full whitespace-normal break-words">{data.mangueira.description}</span>
                )}
              </div>
            </TableCell>
            <TableCell className="w-[6rem] p-2 text-center font-medium text-lg">
              {data.corte_cm}
            </TableCell>
            {isMobile ? (
              <TableCell className="w-auto p-2" colSpan={2}>
                <div className="flex flex-col items-start space-y-2">
                  <div>
                    <span className="font-medium text-sm text-primary">C1: {data.conexao1.codigo}</span>
                    <span className="text-[9pt] text-foreground block">{data.conexao1.name}</span>
                    {data.conexao1.description && <span className="text-[8pt] italic text-foreground/90 block">{data.conexao1.description}</span>}
                  </div>
                  <div>
                    <span className="font-medium text-sm text-primary">C2: {data.conexao2.codigo}</span>
                    <span className="text-[9pt] text-foreground block">{data.conexao2.name}</span>
                    {data.conexao2.description && <span className="text-[8pt] italic text-foreground/90 block">{data.conexao2.description}</span>}
                  </div>
                </div>
              </TableCell>
            ) : (
              <>
                <TableCell className="w-auto p-2">
                  <div className="flex flex-col items-start">
                    <span className="font-medium text-sm text-primary whitespace-normal break-words">Cód.: {data.conexao1.codigo}</span>
                    <span className="text-[9pt] text-foreground whitespace-normal break-words">{data.conexao1.name}</span>
                    {data.conexao1.description && (
                      <span className="text-[8pt] italic text-foreground/90 max-w-full whitespace-normal break-words">{data.conexao1.description}</span>
                    )}
                  </div>
                </TableCell>
                <TableCell className="w-auto p-2">
                  <div className="flex flex-col items-start">
                    <span className="font-medium text-sm text-primary whitespace-normal break-words">Cód.: {data.conexao2.codigo}</span>
                    <span className="text-[9pt] text-foreground whitespace-normal break-words">{data.conexao2.name}</span>
                    {data.conexao2.description && (
                      <span className="text-[8pt] italic text-foreground/90 max-w-full whitespace-normal break-words">{data.conexao2.description}</span>
                    )}
                  </div>
                </TableCell>
              </>
            )}
          </TableRow>
        </React.Fragment>
      );
    }

    return (
      <TableRow key={item.id} id={item.id}>
        <TableCell className="w-[44px] p-0.5">
          <CheckboxHit>
            <Checkbox
              checked={selectedItemIds.has(item.id)}
              onCheckedChange={(checked) => handleSelectItem(item.id, checked === true)}
              aria-label={`Selecionar item ${item.item_name}`}
            />
          </CheckboxHit>
        </TableCell>
        <TableCell className="font-medium p-2 text-center">{item.quantity}</TableCell>
        <TableCell className="w-auto whitespace-normal break-words p-2 text-left" colSpan={isMobile ? 4 : 3}>
            <div className="flex flex-col items-start">
              {item.part_code && (
                <span className="font-medium text-sm text-primary whitespace-normal break-words">
                  Cód.: {item.part_code}
                </span>
              )}
              <span className={cn("text-sm whitespace-normal break-words", !item.part_code && 'font-medium')}>{item.item_name}</span>
              {item.description && (
                <span className="text-xs text-muted-foreground italic max-w-full whitespace-normal break-words">{item.description}</span>
              )}
              {item.itens_relacionados && item.itens_relacionados.length > 0 && (
                <ResponsivePopover
                  key={`popover-${item.id}`}
                  open={openRelatedItemsPopoverId === item.id} 
                  onOpenChange={(open) => setOpenRelatedItemsPopoverId(open ? item.id : null)}
                >
                  <ResponsivePopoverTrigger>
                    <Button 
                      variant="ghost" 
                      size="sm" 
                      className="text-blue-600 dark:text-blue-400 mt-1 flex items-center gap-1 cursor-pointer h-auto py-0 px-1"
                    >
                      <Tag className="h-3 w-3" /> {item.itens_relacionados.length} item(s) relacionado(s)
                    </Button>
                  </ResponsivePopoverTrigger>
                  <ResponsivePopoverContent title="Itens Relacionados" popoverClassName="w-auto max-w-xs p-2">
                    <p className="font-bold mb-1 text-sm hidden lg:block">Itens Relacionados:</p>
                    <ScrollArea className={isMobile ? "max-h-[60vh]" : "max-h-96"}>
                      <ul className="list-disc list-inside text-xs text-muted-foreground space-y-1">
                        {item.itens_relacionados.map(rel => (
                          <li key={rel.codigo} className="list-none ml-0">
                            <RelatedPartDisplay item={rel} />
                          </li>
                        ))}
                      </ul>
                    </ScrollArea>
                  </ResponsivePopoverContent>
                </ResponsivePopover>
              )}
            </div>
        </TableCell>
      </TableRow>
    );
  };

  const SimpleItemHeader = () => (
    <TableRow className="bg-muted/50 border-y border-primary/50">
      <TableHead className="w-[44px] p-0.5">
        <CheckboxHit>
          <Checkbox
            checked={isAllSelected ? true : isIndeterminate ? 'indeterminate' : false}
            onCheckedChange={handleToggleSelectAll}
            aria-label="Selecionar todos os itens"
          />
        </CheckboxHit>
      </TableHead>
      <TableHead className="w-[4rem] p-2 text-center font-bold text-sm">Qtd</TableHead>
      <TableHead className="w-auto p-2 text-left font-bold text-sm" colSpan={isMobile ? 4 : 3}>Item / Código / Descrição</TableHead>
    </TableRow>
  );

  const selectedCount = selectedItemIds.size;
  const exportDisabled = isLoadingAfs || items.length === 0;
  const clearSelection = () => setSelectedItemIds(new Set());

  return (
    <div
      className={cn(
        'min-h-screen p-4 bg-background text-foreground bg-[radial-gradient(ellipse_at_top,_var(--tw-gradient-stops))] from-primary/5 via-background to-background',
        isCompact ? 'pb-28' : 'flex flex-col items-center',
      )}
    >
      {isCompact ? (
        <>
          {listCover && (
            <div className="-mx-4 -mt-4">
              <ListCover cover={listCover} onChange={coverOnChange} uploadMode="remote" variant="mobile" />
            </div>
          )}
          {listCover && <CoverIconOverlap name={listTitle} icon={listIconData} onVisibleChange={setBigIconVisible} />}
          <CustomListMobileHeader
            hasCover={!!listCover}
            hideIcon={!!listCover && bigIconVisible}
            coverAction={
              canEditCover && !listCover ? (
                <AddCoverButton onChange={handleCoverChange} uploadMode="remote" className="h-6" />
              ) : undefined
            }
            company={company}
            title={listTitle}
            icon={listIconData}
            itemCount={selectableItems.length}
            selectedCount={selectedCount}
            onShare={() => setIsShareOpen(true)}
            onClearSelection={clearSelection}
          />
          <Button
            className="w-full h-11 mb-3 text-base"
            onClick={handleExportSelectedToMyList}
            disabled={exportDisabled}
            data-testid="custom-list-export-button"
          >
            <PlusCircle className="h-5 w-5 mr-2" />
            {selectedCount > 0
              ? `Exportar ${selectedCount} ${selectedCount === 1 ? 'selecionado' : 'selecionados'}`
              : 'Exportar para Minha Lista'}
          </Button>
        </>
      ) : (
        <>
          <div className="w-full max-w-4xl flex flex-wrap justify-between items-center gap-2 mb-4 mt-8">
            <Button variant="outline" asChild>
              <Link to={`/${company}/custom-menu-view`} className="flex items-center gap-2">
                <ChevronLeft className="h-4 w-4" /> Voltar ao Catálogo
              </Link>
            </Button>
            <Button variant="outline" asChild>
              <Link to={`/${company}/parts-list`} className="flex items-center gap-2">
                <ListIcon className="h-4 w-4" /> Minha Lista de Peças
              </Link>
            </Button>
          </div>

          <div className="w-full max-w-4xl mb-6">
            {listCover && (
              <ListCover cover={listCover} onChange={coverOnChange} uploadMode="remote" className="border border-border/60" />
            )}
            <div className={cn('group relative flex items-center gap-3', listCover && 'px-4 pt-12')}>
              <div className={cn(listCover && 'absolute -top-8 left-4')} data-testid={listCover ? 'list-cover-icon' : undefined}>
                <ListIconView
                  name={listTitle}
                  icon={listIconData}
                  size={listCover ? 'lg' : 'md'}
                  elevated={!!listCover}
                  className={listCover ? undefined : 'rounded-lg'}
                />
              </div>
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-x-2">
                  <h1 className="text-2xl sm:text-3xl font-extrabold text-primary leading-tight" data-testid="custom-list-title">
                    {listTitle}
                  </h1>
                  {canEditCover && !listCover && (
                    <AddCoverButton
                      onChange={handleCoverChange}
                      uploadMode="remote"
                      className="opacity-0 group-hover:opacity-100 focus-visible:opacity-100 data-[state=open]:opacity-100"
                    />
                  )}
                </div>
                <p className="text-sm text-muted-foreground">{branding.name}</p>
              </div>
            </div>
          </div>
        </>
      )}

      <Card className={cn('w-full mx-auto', isCompact ? 'mb-4' : 'max-w-4xl mb-8')}>
        {!isCompact && (
          <>
            <CardHeader className="pb-3">
              <CardTitle className="text-lg font-bold">Itens da Lista</CardTitle>
            </CardHeader>
            <CustomListActionBar
              selectedCount={selectedCount}
              disabled={items.length === 0}
              exportDisabled={exportDisabled}
              onExport={handleExportSelectedToMyList}
              onCopy={handleCopyList}
              onCsv={handleExportCsv}
              onPdf={handleExportPdf}
              onClearSelection={clearSelection}
            />
          </>
        )}
        <CardContent className={cn(isCompact ? 'p-1.5' : 'pt-4')}>
          {isLoading ? (
            <div className="space-y-2 py-2" aria-label="Carregando itens da lista" data-testid="custom-list-skeleton">
              {[0, 1, 2, 3, 4].map(i => (
                <Skeleton key={i} className="h-12 w-full rounded-none" />
              ))}
            </div>
          ) : items.length === 0 ? (
            <p className="text-center text-muted-foreground py-8">Nenhum item nesta lista.</p>
          ) : (
            <div className="overflow-x-auto">
              <Table>
                <TableBody>
                  {(() => {
                    let lastItemType: string | null = null;
                    const rows: React.ReactNode[] = [];

                    items.forEach((item, index) => {
                      const currentItemType = item.type;

                      if (currentItemType === 'subtitle' || currentItemType === 'separator') {
                        rows.push(renderItemRow(item, index));
                        lastItemType = null;
                        return;
                      }

                      if (currentItemType !== lastItemType) {
                        if (currentItemType === 'item') {
                          rows.push(<SimpleItemHeader key={`header-item-${index}`} />);
                        }
                        lastItemType = currentItemType;
                      }

                      rows.push(renderItemRow(item, index));
                    });

                    return rows;
                  })()}
                </TableBody>
              </Table>
            </div>
          )}
        </CardContent>
      </Card>
      {!isCompact && <MadeWithDyad />}

      {isCompact && (
        <>
          {selectedCount > 0 && !isExportSheetOpen && !isShareOpen && (
            <CustomListSelectionBar
              count={selectedCount}
              disabled={exportDisabled}
              onClear={clearSelection}
              onExport={handleExportSelectedToMyList}
            />
          )}
          <CustomListShareSheet
            open={isShareOpen}
            onOpenChange={setIsShareOpen}
            selectedCount={selectedCount}
            disabled={items.length === 0}
            onCopy={handleCopyList}
            onPdf={handleExportPdf}
            onCsv={handleExportCsv}
            onNativeShare={canNativeShare ? handleNativeShare : undefined}
          />
        </>
      )}

      <Sheet open={isExportSheetOpen} onOpenChange={setIsExportSheetOpen}>
        <ResponsiveSheetContent side="right" className="sm:max-w-md flex flex-col h-full max-h-screen">
          <SheetHeader>
            <SheetTitle>Exportar Itens para Minha Lista</SheetTitle>
            <SheetDescription>
              Selecione a lista de destino, o AF (Número de Frota) e ajuste as quantidades que deseja exportar.
            </SheetDescription>
          </SheetHeader>
          <div className="flex-1 overflow-y-auto py-4 space-y-4 pr-1">
            <div className="space-y-2">
              <Label htmlFor="list-for-export">Lista de Destino</Label>
              {isCreatingList ? (
                <div className="space-y-2 border p-2.5 rounded-lg bg-primary/5 border-primary/20" data-testid="export-create-list-panel">
                  <Input
                    placeholder="Nome da nova lista (ex: Caminhão 42032)"
                    value={newListName}
                    onChange={(e) => setNewListName(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        handleCreateExportList();
                      }
                    }}
                    aria-label="Nome da nova lista"
                    autoFocus
                    disabled={isSubmittingList}
                  />
                  <div className="flex gap-2 justify-end">
                    <Button type="button" variant="ghost" size="sm" onClick={() => setIsCreatingList(false)} disabled={isSubmittingList}>
                      Cancelar
                    </Button>
                    <Button type="button" size="sm" onClick={handleCreateExportList} disabled={isSubmittingList || !newListName.trim()}>
                      {isSubmittingList ? <Loader2 className="h-4 w-4 animate-spin" /> : 'Criar'}
                    </Button>
                  </div>
                </div>
              ) : (
                <Select
                  value={selectedListId}
                  onValueChange={(value) => {
                    if (value === CREATE_NEW_LIST) {
                      setNewListName('');
                      setIsCreatingList(true);
                      return;
                    }
                    setSelectedListId(value);
                  }}
                >
                  <SelectTrigger id="list-for-export">
                    <SelectValue placeholder="Selecione a lista" />
                  </SelectTrigger>
                  <SelectContent>
                    {lists.map(list => (
                      <SelectItem key={list.id} value={list.id}>
                        <span className="flex items-center gap-1.5">
                          <ListIconView name={list.name} icon={list.icon} size="xs" />
                          {list.name} ({list.items?.length || 0} peças)
                        </span>
                      </SelectItem>
                    ))}
                    <div className="h-px bg-muted my-1" />
                    <SelectItem value={CREATE_NEW_LIST} className="text-primary font-bold focus:text-primary">
                      <span className="flex items-center gap-1.5">
                        <Plus className="h-3.5 w-3.5" />
                        Criar nova lista
                      </span>
                    </SelectItem>
                  </SelectContent>
                </Select>
              )}
            </div>
            <div className="space-y-2">
              <Label htmlFor="af-for-export">AF (Número de Frota)</Label>
              {isLoadingAfs ? (
                <Input value="Carregando AFs..." readOnly className="bg-muted" />
              ) : (
                <AfSearchInput
                  value={afForExport}
                  onChange={setAfForExport}
                  availableAfs={allAvailableAfs}
                  onSelectAf={setAfForExport}
                />
              )}
            </div>

            <Separator className="my-2" />

            <div className="space-y-3">
              <Label className="font-bold text-sm text-foreground block">
                Peças para exportação ({getTargetExportItems().length})
              </Label>
              <div className="border rounded-md p-3 bg-muted/20 max-h-[280px] overflow-y-auto space-y-3">
                {getTargetExportItems().map((item) => {
                  if (item.type === 'mangueira' && item.mangueira_data) {
                    const mData = item.mangueira_data;
                    const subEntries = [
                      { key: `${item.id}_mangueira`, code: mData.mangueira.codigo, name: `Mangueira: ${mData.mangueira.name || mData.mangueira.codigo} (${mData.corte_cm}cm)` },
                      { key: `${item.id}_conexao1`, code: mData.conexao1.codigo, name: `Conexão 1: ${mData.conexao1.name || mData.conexao1.codigo}` },
                      { key: `${item.id}_conexao2`, code: mData.conexao2.codigo, name: `Conexão 2: ${mData.conexao2.name || mData.conexao2.codigo}` },
                    ];

                    return (
                      <div key={item.id} className="space-y-2 pb-2 border-b last:border-b-0 last:pb-0">
                        {subEntries.map((sub) => (
                          <div key={sub.key} className="flex items-center justify-between gap-2 text-xs">
                            <div className="flex-1 min-w-0">
                              <span className="font-bold text-primary block truncate">{sub.code ? `Cód: ${sub.code}` : ''}</span>
                              <span className="text-foreground truncate block">{sub.name}</span>
                            </div>
                            <div className="flex items-center gap-1 shrink-0">
                              <Label className="text-[10px] text-muted-foreground">Qtd:</Label>
                              <Input
                                type="number"
                                inputMode="numeric"
                                aria-label={`Quantidade de ${sub.name}`}
                                value={exportQuantities[sub.key] ?? ''}
                                onFocus={(e) => e.target.select()}
                                onChange={(e) => {
                                  const val = e.target.value;
                                  setExportQuantities(prev => ({
                                    ...prev,
                                    [sub.key]: val === '' ? '' : parseInt(val, 10)
                                  }));
                                  setExportQuantityErrors(prev => ({ ...prev, [sub.key]: false }));
                                }}
                                className={cn("w-20 h-10 text-center text-sm", exportQuantityErrors[sub.key] && "border-destructive focus-visible:ring-destructive")}
                              />
                            </div>
                          </div>
                        ))}
                      </div>
                    );
                  }

                  return (
                    <div key={item.id} className="flex items-center justify-between gap-2 border-b last:border-b-0 pb-2 last:pb-0 text-xs">
                      <div className="flex-1 min-w-0">
                        <span className="font-bold text-primary block truncate">{item.part_code ? `Cód: ${item.part_code}` : ''}</span>
                        <span className="text-foreground font-medium truncate block">{item.item_name}</span>
                        {item.description && (
                          <span className="text-[10px] text-muted-foreground truncate block">{item.description}</span>
                        )}
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        <Label className="text-[10px] text-muted-foreground">Qtd:</Label>
                        <Input
                          type="number"
                          inputMode="numeric"
                          aria-label={`Quantidade de ${item.item_name || item.part_code || 'peça'}`}
                          value={exportQuantities[item.id] ?? ''}
                          onFocus={(e) => e.target.select()}
                          onChange={(e) => {
                            const val = e.target.value;
                            setExportQuantities(prev => ({
                              ...prev,
                              [item.id]: val === '' ? '' : parseInt(val, 10)
                            }));
                            setExportQuantityErrors(prev => ({ ...prev, [item.id]: false }));
                          }}
                          className={cn("w-20 h-10 text-center text-sm", exportQuantityErrors[item.id] && "border-destructive focus-visible:ring-destructive")}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
          <SheetFooter className="grid grid-cols-2 gap-2 sm:space-x-0 pt-3 border-t pb-[env(safe-area-inset-bottom)]" data-testid="export-sheet-footer">
            <Button type="button" variant="outline" className="h-11 w-full" onClick={() => setIsExportSheetOpen(false)}>
              <XCircle className="h-4 w-4 mr-2" /> Cancelar
            </Button>
            <Button type="button" className="h-11 w-full" onClick={handleConfirmExport} disabled={!afForExport.trim() || !selectedListId || isLoadingAfs}>
              <Check className="h-4 w-4 mr-2" /> Confirmar
            </Button>
          </SheetFooter>
        </ResponsiveSheetContent>
      </Sheet>
    </div>
  );
};

export default CustomListPage;