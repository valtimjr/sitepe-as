"use client";

import React, { useState, useEffect, useCallback, useMemo, useRef, Suspense, lazy } from 'react';
import { useAppRefresh } from '@/hooks/useAppRefresh';
import ResponsiveSheetContent from '@/components/responsive/ResponsiveSheetContent';
import { Link, useSearchParams } from 'react-router-dom';
import { MadeWithDyad } from "@/components/made-with-dyad";
import ServiceOrderListDisplay from '@/components/ServiceOrderListDisplay';
import { Skeleton } from '@/components/ui/skeleton';
import { getDailyServiceOrders, ServiceOrderData, saveDailyServiceOrder } from '@/services/partListService';
import { Button } from '@/components/ui/button';
import { ClipboardList, AlertCircle, Clock, Plus } from 'lucide-react';
import { format, addDays, subDays } from 'date-fns';
import { showSuccess, showError } from '@/utils/toast';
import { Sheet, SheetHeader, SheetTitle } from '@/components/ui/sheet';
import { useIsCompact } from '@/hooks/use-compact';
import { useKeyboardOpen } from '@/hooks/useKeyboardOpen';
import { useHorizontalSwipe } from '@/hooks/useHorizontalSwipe';
import { tap } from '@/lib/haptics';
import ServiceOrderDayHeader from '@/components/service-orders/ServiceOrderDayHeader';
import ServiceOrderShareSheet from '@/components/service-orders/ServiceOrderShareSheet';
import ServiceOrdersDesktop, { type FormDefaults } from '@/components/service-orders/desktop/ServiceOrdersDesktop';
import { useSession } from '@/components/SessionContextProvider';
import { Alert, AlertDescription } from "@/components/ui/alert";
import { lazyGenerateServiceOrderPdf } from '@/utils/pdfExportUtils';
import { cn, getOperationalDate } from '@/lib/utils';
import { calculateDailyTimesAndGaps } from '@/services/shiftService';
import {
  ExportEntry,
  validateExportTimes,
  calculateExportIntervals,
  buildInvalidTimesMessage,
} from '@/lib/serviceOrderExport';
import { useUserShift } from '@/hooks/useUserShift';
import { buildDayRows, osSpan } from '@/lib/serviceOrderDayRows';
import OsWaitingRow from '@/components/service-orders/desktop/OsWaitingRow';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";

import { useCompany } from '@/context/CompanyContext';

const ServiceOrderForm = lazy(() => import('@/components/ServiceOrderForm'));

const FormSkeleton = () => (
  <div className="space-y-5" aria-label="Carregando formulário">
    <Skeleton className="h-12 w-full rounded-xl" />
    <Skeleton className="h-11 w-full" />
    <Skeleton className="h-11 w-full" />
    <Skeleton className="h-11 w-2/3" />
    <Skeleton className="h-16 w-full" />
  </div>
);

const ServiceOrderList: React.FC = () => {
  const { user, session, profile } = useSession();
  const isCompact = useIsCompact();
  const keyboardOpen = useKeyboardOpen();
  const { company, branding } = useCompany();
  
  const [selectedDate, setSelectedDate] = useState<Date>(getOperationalDate(new Date()));
  const [osList, setOsList] = useState<ServiceOrderData[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [editingOs, setEditingOs] = useState<ServiceOrderData | null>(null);
  const [sortDirection, setSortDirection] = useState<'asc' | 'desc'>('asc');
  
  const [selectedOsIds, setSelectedOsIds] = useState<string[]>([]);
  const shiftRef = useUserShift();
  const [focusedOsId, setFocusedOsId] = useState<string | null>(null);
  const [desktopFocusId, setDesktopFocusId] = useState<string | null>(null);
  const [searchParams, setSearchParams] = useSearchParams();
  const urlHandled = useRef(false);
  const [invalidTimesDialog, setInvalidTimesDialog] = useState<{ title: string; lines: string[] } | null>(null);
  const [isShareOpen, setIsShareOpen] = useState(false);
  const [expandedIds, setExpandedIds] = useState<string[]>([]);
  const [formDefaults, setFormDefaults] = useState<FormDefaults>({});
  const [formKey, setFormKey] = useState(0);
  const [pendingOpen, setPendingOpen] = useState<{ os?: ServiceOrderData; defaults?: FormDefaults } | null>(null);
  const [slideFrom, setSlideFrom] = useState<'left' | 'right' | null>(null);
  const [formDirty, setFormDirty] = useState(false);
  const [confirmDiscardForm, setConfirmDiscardForm] = useState(false);

  const isAdmin = profile?.role === 'admin' || profile?.role === 'moderator';

  const dateStr = useMemo(() => {
    if (!session) return 'visitor';
    return format(selectedDate, 'yyyy-MM-dd');
  }, [selectedDate, session]);

  // Limpa as seleções se o dia mudar
  useEffect(() => {
    setSelectedOsIds([]);
  }, [dateStr]);

  useEffect(() => {
    document.title = `Ordens de Serviço - AutoBoard (${branding.name})`;
  }, [branding.name]);

  // Atualização automática do dia operacional caso mude no relógio do sistema (ex: ao bater 07:00 AM)
  useEffect(() => {
    let prevNowOp = getOperationalDate(new Date());

    const interval = setInterval(() => {
      const currentNowOp = getOperationalDate(new Date());
      if (currentNowOp.toDateString() !== prevNowOp.toDateString()) {
        setSelectedDate(prevSelected => {
          if (prevSelected.toDateString() === prevNowOp.toDateString()) {
            return currentNowOp;
          }
          return prevSelected;
        });
        prevNowOp = currentNowOp;
      }
    }, 1000);

    return () => clearInterval(interval);
  }, []);

  const loadDailyOrders = useCallback(async () => {
    setIsLoading(true);
    try {
      const data = await getDailyServiceOrders(user?.id, dateStr, company);
      setOsList(data);
    } catch (error) {
      showError('Erro ao carregar ordens do dia.');
    } finally {
      setIsLoading(false);
    }
  }, [user?.id, dateStr, company]);

  useEffect(() => {
    loadDailyOrders();
  }, [loadDailyOrders]);

  useAppRefresh(loadDailyOrders);

  const sortedOsList = useMemo(() => {
    const getSortValue = (time?: string) => {
      if (!time) return sortDirection === 'asc' ? Infinity : -Infinity;
      
      const [h, m] = time.split(':').map(Number);
      let adjustedH = h - 7;
      if (adjustedH < 0) adjustedH += 24;
      
      return adjustedH * 60 + m;
    };

    return [...osList].sort((a, b) => {
      const valA = getSortValue(a.hora_inicio);
      const valB = getSortValue(b.hora_inicio);
      return sortDirection === 'asc' ? valA - valB : valB - valA;
    });
  }, [osList, sortDirection]);

  const dailyTimes = useMemo(
    () => calculateDailyTimesAndGaps(osList, selectedDate, shiftRef),
    [osList, selectedDate, shiftRef],
  );

  // Celular: OS e faixas de espera em ordem de horário
  const dayRows = useMemo(
    () => (osList.length > 0 ? buildDayRows(sortedOsList, dailyTimes.waitingIntervals, sortDirection) : []),
    [osList.length, sortedOsList, dailyTimes.waitingIntervals, sortDirection],
  );

  // Hora final mais tarde do dia: sugestão para a próxima OS
  const lastEnd = useMemo(() => {
    let best: { end: number; time: string } | null = null;
    for (const os of osList) {
      const span = osSpan(os);
      if (span && (!best || span[1] > best.end)) best = { end: span[1], time: os.hora_final };
    }
    return best?.time;
  }, [osList]);

  // Destaque do card tocado na barra some sozinho
  useEffect(() => {
    if (!focusedOsId) return;
    const t = setTimeout(() => setFocusedOsId(null), 2500);
    return () => clearTimeout(t);
  }, [focusedOsId]);

  const handleToggleSelect = (id: string) => {
    setSelectedOsIds(prev =>
      prev.includes(id) ? prev.filter(item => item !== id) : [...prev, id]
    );
  };

  const handleToggleSelectAll = (checked: boolean) => {
    if (checked) {
      setSelectedOsIds(sortedOsList.map(os => os.id));
    } else {
      setSelectedOsIds([]);
    }
  };

  // Função reutilizável para recuperar todas as OS ou apenas as selecionadas se houver alguma
  const getTargetOsList = useCallback((onlySelectedIfAny = true) => {
    const selected = sortedOsList.filter(os => selectedOsIds.includes(os.id));
    if (onlySelectedIfAny && selected.length > 0) {
      return selected;
    }
    return sortedOsList;
  }, [sortedOsList, selectedOsIds]);

  const handleDateChange = (date: Date | undefined) => {
    if (date) {
      setSelectedDate(date);
    }
  };

  const isToday = selectedDate.toDateString() === getOperationalDate(new Date()).toDateString();

  const changeDay = (delta: number) => {
    tap();
    setSlideFrom(delta > 0 ? 'right' : 'left');
    setSelectedDate(prev => (delta > 0 ? addDays(prev, 1) : subDays(prev, 1)));
  };

  const goToToday = () => {
    tap();
    const today = getOperationalDate(new Date());
    setSlideFrom(today > selectedDate ? 'right' : 'left');
    setSelectedDate(today);
  };

  const swipeHandlers = useHorizontalSwipe({
    onSwipeLeft: () => changeDay(1),
    onSwipeRight: () => changeDay(-1),
    enabled: isCompact && !!session && !isFormOpen && !isShareOpen,
  });

  const setExpanded = (id: string, expanded: boolean) => {
    setExpandedIds(prev => (expanded ? [...prev.filter(i => i !== id), id] : prev.filter(i => i !== id)));
  };

  /** Celular: abre o card, rola até ele e destaca. */
  const focusOs = (id: string) => {
    tap();
    setExpanded(id, true);
    setFocusedOsId(id);
    requestAnimationFrame(() => {
      document
        .querySelector(`[data-testid="os-card"][data-os-id="${id}"]`)
        ?.scrollIntoView({ block: 'center', behavior: 'smooth' });
    });
  };

  const openFormNow = (os?: ServiceOrderData, defaults?: FormDefaults) => {
    setEditingOs(os || null);
    setFormDefaults(defaults || {});
    setFormDirty(false);
    setFormKey(k => k + 1);
    setIsFormOpen(true);
  };

  /** Abre o formulário; trocando de OS com dados digitados, pede confirmação antes. */
  const handleOpenForm = (os?: ServiceOrderData, defaults?: FormDefaults) => {
    if (isFormOpen && formDirty) {
      setPendingOpen({ os, defaults });
      setConfirmDiscardForm(true);
      return;
    }
    openFormNow(os, defaults);
  };

  /** Fecha o formulário; com dados digitados, pede confirmação antes. */
  const requestCloseForm = () => {
    if (formDirty) setConfirmDiscardForm(true);
    else setIsFormOpen(false);
  };

  const handleSaveOS = async (updatedOs: ServiceOrderData, opts?: { fromForm?: boolean }) => {
    // 1. Garantir que a OS atualizada tenha crachá se estiver sem
    const osWithBadge = {
      ...updatedOs,
      cracha: updatedOs.cracha || profile?.badge || ""
    };

    // 2. Construir a nova lista, garantindo a migração lazy para outros itens da lista salvos
    const newList = osList.some(o => o.id === osWithBadge.id)
      ? osList.map(o => o.id === osWithBadge.id ? osWithBadge : o)
      : [...osList, osWithBadge];
    
    // Lazy migration de crachá para outros itens da mesma lista que estão sendo salvos de novo
    const migratedList = newList.map(o => ({
      ...o,
      cracha: o.cracha || profile?.badge || ""
    }));

    try {
      await saveDailyServiceOrder(user?.id, dateStr, migratedList, company);
      setOsList(migratedList);
      if (opts?.fromForm) {
        // Card novo ou acabado de editar abre sozinho (celular)
        if (isCompact) setExpanded(osWithBadge.id, true);
        setFormDirty(false);
        setIsFormOpen(false);
        showSuccess(editingOs ? 'OS atualizada!' : 'OS adicionada!');
      } else {
        // Silent success for inline updates
        showSuccess('OS atualizada!');
      }
    } catch (error) {
      showError('Erro ao salvar as ordens.');
    }
  };

  const handleDeleteOS = async (id: string) => {
    const newList = osList.filter(o => o.id !== id);
    // Lazy migration para o restante da lista de OS
    const migratedList = newList.map(o => ({
      ...o,
      cracha: o.cracha || profile?.badge || ""
    }));
    try {
      await saveDailyServiceOrder(user?.id, dateStr, migratedList, company);
      setOsList(migratedList);
      setSelectedOsIds(prev => prev.filter(item => item !== id));
      if (isFormOpen && editingOs?.id === id) {
        setFormDirty(false);
        setIsFormOpen(false);
      }
      showSuccess('OS removida.');
    } catch (error) {
      showError('Erro ao remover OS.');
    }
  };

  const formatListText = (items: ExportEntry[]) => {
    if (items.length === 0) return '';

    let text = `Ordens de Serviço (${branding.name}) - ${format(selectedDate, 'dd/MM/yyyy')}\n\n`;

    items.forEach((entry, idx) => {
      if (entry.kind === 'waiting') {
        text += `Aguardando Serviço\n${entry.start}-${entry.end}\n`;
        if (idx < items.length - 1) text += `\n`;
        return;
      }

      const group = entry.os;
      const isPercurso = !!group.is_percurso;
      if (group.is_almoco) {
        text += `Almoço\n${group.hora_inicio || '??'}-${group.hora_final || '??'}\n`;
        if (idx < items.length - 1) text += `\n`;
        return;
      }
      if (isPercurso) {
        text += `Percurso${group.af ? ` (AF: ${group.af})` : ''}\n`;
      } else {
        text += `AF: ${group.af}${group.os ? ` OS: ${group.os}` : ''}\n`;
        if (group.agregado && group.numero_agregado) {
          text += `Agregado: ${group.numero_agregado}\n`;
        }
      }
      if (group.hora_inicio || group.hora_final) {
        text += `${group.hora_inicio || '??'}-${group.hora_final || '??'}\n`;
      }
      if (group.servico_executado && !isPercurso) {
        text += `${group.servico_executado}\n`;
      }
      if (group.parts && group.parts.length > 0) {
        text += `Peças:\n`;
        group.parts.forEach(p => {
          text += `${p.quantidade} - ${p.descricao}\n`;
          if (p.codigo_peca) {
            text += `Cód: ${p.codigo_peca}\n`;
          }
        });
      }
      if (idx < items.length - 1) text += `\n`;
    });

    return text.trim();
  };

  // Gera o texto de exportação (Copiar / WhatsApp). Retorna null se a exportação deve ser bloqueada.
  const buildExportText = (): string | null => {
    try {
      let entries: ExportEntry[];

      if (selectedOsIds.length > 0) {
        entries = getTargetOsList().map(os => ({ kind: 'activity' as const, os }));
      } else {
        const problems = validateExportTimes(osList);
        if (problems.length > 0) {
          setInvalidTimesDialog(buildInvalidTimesMessage(problems));
          return null;
        }
        entries = calculateExportIntervals(
          osList,
          sortDirection,
          selectedDate,
          shiftRef
        );
      }

      return formatListText(entries);
    } catch (err) {
      console.error('Erro ao gerar exportação de OS:', err);
      showError('Não foi possível gerar a exportação.');
      return null;
    }
  };

  const handleCopyList = async () => {
    const textToCopy = buildExportText();
    if (!textToCopy) return;

    try {
      await navigator.clipboard.writeText(textToCopy);
      showSuccess(selectedOsIds.length > 0
        ? 'Ordens selecionadas copiadas para a área de transferência!'
        : 'Ordens copiadas para a área de transferência!'
      );
    } catch (err) {
      showError('Falha ao copiar.');
    }
  };

  const handleShareOnWhatsApp = () => {
    const textToShare = buildExportText();
    if (!textToShare) return;

    const encodedText = encodeURIComponent(textToShare);
    window.open(`https://wa.me/?text=${encodedText}`, '_blank');
    showSuccess('Pronto para compartilhar no WhatsApp!');
  };

  const handleExportPdf = async () => {
    const targetItems = getTargetOsList();
    if (targetItems.length === 0) {
      showError('Nenhuma OS para exportar neste dia.');
      return;
    }
    const isSelectedMode = selectedOsIds.length > 0;
    const title = isSelectedMode
      ? `Ordens de Serviço Selecionadas (${branding.name}) - ${format(selectedDate, 'dd/MM/yyyy')}`
      : `Ordens de Serviço (${branding.name}) - ${format(selectedDate, 'dd/MM/yyyy')}`;

    await lazyGenerateServiceOrderPdf(targetItems.map(os => ({
      ...os,
      createdAt: selectedDate,
      parts: os.parts
    })), title);
    showSuccess(isSelectedMode ? 'PDF com as OS selecionadas gerado com sucesso!' : 'PDF gerado com sucesso!');
  };

  // ?focus=<id> e ?novo=HH:MM-HH:MM (vindos do Início): executa uma vez e limpa a URL
  useEffect(() => {
    if (isLoading || urlHandled.current) return;
    const focus = searchParams.get('focus');
    const novo = searchParams.get('novo');
    if (!focus && !novo) return;
    urlHandled.current = true;
    if (focus && osList.some(o => o.id === focus)) {
      if (isCompact) focusOs(focus);
      else setDesktopFocusId(focus);
    } else if (novo) {
      const [start, end] = novo.split('-');
      const valid = (t?: string) => (t && /^\d{2}:\d{2}$/.test(t) ? t : undefined);
      handleOpenForm(undefined, { start: valid(start), end: valid(end) });
    }
    const next = new URLSearchParams(searchParams);
    next.delete('focus');
    next.delete('novo');
    setSearchParams(next, { replace: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isLoading, searchParams]);

  const formElement = (
    <Suspense fallback={<div className={isCompact ? undefined : 'p-4'}><FormSkeleton /></div>}>
      <ServiceOrderForm
        key={formKey}
        variant={isCompact ? 'sheet' : 'panel'}
        initialStartTime={formDefaults.start}
        initialEndTime={formDefaults.end}
        initialData={editingOs}
        onSave={(os) => handleSaveOS(os, { fromForm: true })}
        onCancel={requestCloseForm}
        existingOsList={osList}
        selectedDate={selectedDate}
        onDirtyChange={setFormDirty}
      />
    </Suspense>
  );

  const dialogs = (
    <>
      <ServiceOrderShareSheet
        open={isShareOpen}
        onOpenChange={setIsShareOpen}
        dateLabel={format(selectedDate, 'dd/MM')}
        selectedCount={selectedOsIds.length}
        disabled={osList.length === 0}
        onCopy={handleCopyList}
        onWhatsApp={handleShareOnWhatsApp}
        onPdf={handleExportPdf}
        reportPath={isAdmin ? `/${company}/admin-report` : undefined}
      />

      <AlertDialog
        open={confirmDiscardForm}
        onOpenChange={(open) => {
          setConfirmDiscardForm(open);
          if (!open) setPendingOpen(null);
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Descartar alterações?</AlertDialogTitle>
            <AlertDialogDescription>Os dados digitados nesta OS serão perdidos.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Continuar editando</AlertDialogCancel>
            <AlertDialogAction
              className="bg-red-600 hover:bg-red-700"
              onClick={() => {
                setFormDirty(false);
                if (pendingOpen) openFormNow(pendingOpen.os, pendingOpen.defaults);
                else setIsFormOpen(false);
                setPendingOpen(null);
              }}
            >
              Descartar
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog open={!!invalidTimesDialog} onOpenChange={(open) => { if (!open) setInvalidTimesDialog(null); }}>
        <AlertDialogContent data-testid="invalid-times-dialog">
          <AlertDialogHeader>
            <AlertDialogTitle>{invalidTimesDialog?.title}</AlertDialogTitle>
            <AlertDialogDescription asChild>
              <div className="whitespace-pre-line text-sm text-muted-foreground">
                {invalidTimesDialog?.lines.join('\n')}
              </div>
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogAction onClick={() => setInvalidTimesDialog(null)}>Entendi</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );

  if (!isCompact) {
    return (
      <div className="min-h-screen bg-background text-foreground">
        <ServiceOrdersDesktop
          hasSession={!!session}
          selectedDate={selectedDate}
          isToday={isToday}
          onPrev={() => setSelectedDate(prev => subDays(prev, 1))}
          onNext={() => setSelectedDate(prev => addDays(prev, 1))}
          onToday={() => setSelectedDate(getOperationalDate(new Date()))}
          onDateChange={handleDateChange}
          osList={osList}
          sortedOsList={sortedOsList}
          dailyTimes={dailyTimes}
          isLoading={isLoading}
          sortDirection={sortDirection}
          onToggleSort={() => setSortDirection(prev => (prev === 'asc' ? 'desc' : 'asc'))}
          selectedIds={selectedOsIds}
          onToggleSelect={handleToggleSelect}
          onSelectAll={handleToggleSelectAll}
          onShare={() => setIsShareOpen(true)}
          formOpen={isFormOpen}
          editingOsId={editingOs?.id ?? null}
          onOpenForm={handleOpenForm}
          onRequestCloseForm={requestCloseForm}
          formElement={formElement}
          onSaveOs={handleSaveOS}
          onDeleteOs={handleDeleteOS}
          focusRequestId={desktopFocusId}
          onFocusHandled={() => setDesktopFocusId(null)}
        />
        {dialogs}
        <MadeWithDyad />
      </div>
    );
  }
  return (
    <div className="min-h-screen p-4 bg-background text-foreground max-w-5xl mx-auto w-full bg-[radial-gradient(ellipse_at_top,_var(--tw-gradient-stops))] from-primary/5 via-background to-background">
      <ServiceOrderDayHeader
        selectedDate={selectedDate}
        isToday={isToday}
        showDateNav={!!session}
        onPrev={() => changeDay(-1)}
        onNext={() => changeDay(1)}
        onToday={goToToday}
        onDateChange={handleDateChange}
        osList={osList}
        dailyTimes={dailyTimes}
        onOsClick={focusOs}
        onWaitingClick={(start, end) => { tap(); handleOpenForm(undefined, { start, end }); }}
        highlightedOsId={focusedOsId}
        selectedCount={selectedOsIds.length}
        allSelected={sortedOsList.length > 0 && sortedOsList.every(os => selectedOsIds.includes(os.id))}
        onShare={() => setIsShareOpen(true)}
        onClearSelection={() => setSelectedOsIds([])}
        onSelectAll={() => handleToggleSelectAll(true)}
      />

      {!session && (
        <Alert variant="default" className="bg-amber-50 border-amber-200 dark:bg-amber-950/20 mb-3 py-2.5">
          <AlertCircle className="h-4 w-4 text-amber-600" />
          <AlertDescription className="text-sm">
            <span className="font-semibold">Modo Visitante:</span> salvo só neste aparelho.
            <Link to="/login" className="font-bold underline ml-1 text-primary">Entrar</Link>
          </AlertDescription>
        </Alert>
      )}

      <div {...swipeHandlers} className="min-h-[50vh] pb-28" data-testid="os-swipe-area">
        <div
          key={dateStr}
          className={cn(
            slideFrom === 'right' && 'animate-in fade-in slide-in-from-right-8 duration-200',
            slideFrom === 'left' && 'animate-in fade-in slide-in-from-left-8 duration-200'
          )}
        >
          {sortedOsList.length > 1 && (
            <div className="flex justify-end mb-1">
              <Button
                variant="ghost"
                size="sm"
                className="h-9 text-muted-foreground"
                onClick={() => setSortDirection(prev => prev === 'asc' ? 'desc' : 'asc')}
              >
                <Clock className="h-4 w-4 mr-1.5" />
                Horário {sortDirection === 'asc' ? '↑' : '↓'}
              </Button>
            </div>
          )}

          {isLoading ? (
            <div className="space-y-2.5" aria-label="Carregando ordens" data-testid="os-list-skeleton">
              {[0, 1, 2].map(i => (
                <Skeleton key={i} className="h-20 w-full rounded-none" />
              ))}
            </div>
          ) : sortedOsList.length === 0 ? (
            <div className="flex flex-col items-center text-center text-muted-foreground py-16 px-6 border border-dashed rounded-lg">
              <ClipboardList className="h-12 w-12 mb-3 opacity-20" />
              <p>Nenhuma ordem de serviço para esta data.</p>
              <p className="text-xs mt-1">Toque em + para criar. Deslize para o lado para trocar de dia.</p>
            </div>
          ) : (
            <div className="space-y-2.5" data-testid="os-day-list">
              {dayRows.map(row =>
                row.kind === 'waiting' ? (
                  <OsWaitingRow
                    key={`w-${row.start}`}
                    compact
                    start={row.start}
                    end={row.end}
                    durationMinutes={row.durationMinutes}
                    onRegister={() => { tap(); handleOpenForm(undefined, { start: row.start, end: row.end }); }}
                  />
                ) : (
                  <ServiceOrderListDisplay
                    key={row.os.id}
                    compact
                    group={row.os}
                    expanded={expandedIds.includes(row.os.id)}
                    onExpandedChange={(value) => setExpanded(row.os.id, value)}
                    onEdit={() => handleOpenForm(row.os)}
                    onDuplicate={() => handleOpenForm(undefined, { start: row.os.hora_final })}
                    onDelete={() => handleDeleteOS(row.os.id)}
                    onSave={handleSaveOS}
                    isSelected={selectedOsIds.includes(row.os.id)}
                    onSelectChange={() => handleToggleSelect(row.os.id)}
                    highlighted={focusedOsId === row.os.id || (isFormOpen && editingOs?.id === row.os.id)}
                  />
                ),
              )}
              <button
                type="button"
                className="flex h-11 w-full items-center justify-center gap-1.5 rounded-lg border border-dashed text-sm font-semibold text-primary active:bg-primary/10"
                onClick={() => { tap(); handleOpenForm(undefined, lastEnd ? { start: lastEnd } : undefined); }}
                data-testid="os-new-after"
              >
                <Plus className="h-4 w-4" /> {lastEnd ? `Nova OS a partir de ${lastEnd}` : 'Nova OS'}
              </button>
            </div>
          )}
        </div>
      </div>

      {!keyboardOpen && !isFormOpen && !isShareOpen && (
        <Button
          className="fixed right-4 z-40 h-14 w-14 rounded-full p-0 shadow-lg shadow-primary/30 bg-primary text-primary-foreground hover:bg-primary/90"
          style={{ bottom: 'calc(4rem + env(safe-area-inset-bottom) + 16px)' }}
          onClick={() => { tap(); handleOpenForm(); }}
          aria-label="Nova OS"
          data-testid="os-fab"
        >
          <Plus className="h-7 w-7" />
        </Button>
      )}

      <Sheet open={isFormOpen} onOpenChange={(open) => (open ? setIsFormOpen(true) : requestCloseForm())}>
        <ResponsiveSheetContent
          side="right"
          className="w-full sm:max-w-lg overflow-y-auto"
          onOpenAutoFocus={(e) => e.preventDefault()}
          data-testid="os-form-sheet"
        >
          <SheetHeader className="text-left">
            <SheetTitle>{editingOs ? 'Editar Ordem de Serviço' : 'Nova Ordem de Serviço'}</SheetTitle>
          </SheetHeader>
          {/* O conteúdo da gaveta só é montado aberto; o formulário é baixado na 1ª abertura. */}
          <div className="pt-4">{formElement}</div>
        </ResponsiveSheetContent>
      </Sheet>

      {dialogs}
    </div>
  );
};

export default ServiceOrderList;
