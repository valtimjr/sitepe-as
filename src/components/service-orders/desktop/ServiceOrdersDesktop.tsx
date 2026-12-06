import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { format } from 'date-fns';
import { ptBR } from 'date-fns/locale';
import { AlertCircle, Calendar as CalendarIcon, ChevronLeft, ChevronRight, ClipboardList, Clock, Plus, Share2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Calendar } from '@/components/ui/calendar';
import { Skeleton } from '@/components/ui/skeleton';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { ServiceOrderCharts } from '@/components/ServiceOrderCharts';
import { isTypingTarget } from '@/components/AppHeader';
import type { ServiceOrderData } from '@/types/supabase';
import type { DailyTimesBreakdown } from '@/services/shiftService';
import { buildDayRows, osSpan } from '@/lib/serviceOrderDayRows';
import { cn, formatDuration } from '@/lib/utils';
import OsDayTimeline from './OsDayTimeline';
import OsDesktopCard from './OsDesktopCard';
import OsWaitingRow from './OsWaitingRow';
import OsFormColumn from './OsFormColumn';
import OsPageIcon from '../OsPageIcon';

export interface FormDefaults {
  start?: string;
  end?: string;
}

interface ServiceOrdersDesktopProps {
  hasSession: boolean;
  selectedDate: Date;
  isToday: boolean;
  onPrev: () => void;
  onNext: () => void;
  onToday: () => void;
  onDateChange: (date: Date | undefined) => void;
  osList: ServiceOrderData[];
  sortedOsList: ServiceOrderData[];
  dailyTimes: DailyTimesBreakdown;
  isLoading: boolean;
  sortDirection: 'asc' | 'desc';
  onToggleSort: () => void;
  selectedIds: string[];
  onToggleSelect: (id: string) => void;
  onSelectAll: (checked: boolean) => void;
  onShare: () => void;
  formOpen: boolean;
  /** OS aberta no painel (edição). */
  editingOsId: string | null;
  onOpenForm: (os?: ServiceOrderData, defaults?: FormDefaults) => void;
  onRequestCloseForm: () => void;
  formElement: React.ReactNode;
  onSaveOs: (os: ServiceOrderData) => void;
  onDeleteOs: (id: string) => void;
  /** OS a destacar quando a tela abre (?focus=<id>). */
  focusRequestId?: string | null;
  onFocusHandled?: () => void;
}

const isDialogOpen = () =>
  !!document.querySelector('[role="dialog"][data-state="open"], [role="alertdialog"][data-state="open"], [role="menu"]');

/** Ordens de Serviço no computador: linha do tempo, cards largos e formulário que empurra a lista. */
const ServiceOrdersDesktop: React.FC<ServiceOrdersDesktopProps> = ({
  hasSession,
  selectedDate,
  isToday,
  onPrev,
  onNext,
  onToday,
  onDateChange,
  osList,
  sortedOsList,
  dailyTimes,
  isLoading,
  sortDirection,
  onToggleSort,
  selectedIds,
  onToggleSelect,
  onSelectAll,
  onShare,
  formOpen,
  editingOsId,
  onOpenForm,
  onRequestCloseForm,
  formElement,
  onSaveOs,
  onDeleteOs,
  focusRequestId,
  onFocusHandled,
}) => {
  const [expandedIds, setExpandedIds] = useState<string[]>([]);
  const [focusedOsId, setFocusedOsId] = useState<string | null>(null);
  const openerRef = useRef<HTMLElement | null>(null);
  const newButtonRef = useRef<HTMLButtonElement>(null);
  const wasOpen = useRef(formOpen);

  const rows = useMemo(
    () => (osList.length > 0 ? buildDayRows(sortedOsList, dailyTimes.waitingIntervals, sortDirection) : []),
    [osList.length, sortedOsList, dailyTimes.waitingIntervals, sortDirection],
  );

  // Hora final mais tarde do dia: sugestão para a próxima OS
  const lastEnd = useMemo(() => {
    let best: { end: number; time: string } | null = null;
    osList.forEach(os => {
      const span = osSpan(os);
      if (span && (!best || span[1] > best.end)) best = { end: span[1], time: os.hora_final };
    });
    return (best as { end: number; time: string } | null)?.time;
  }, [osList]);

  const allSelected = sortedOsList.length > 0 && sortedOsList.every(os => selectedIds.includes(os.id));
  const selectedCount = selectedIds.length;

  const setExpanded = (id: string, value: boolean) =>
    setExpandedIds(prev => (value ? [...prev.filter(i => i !== id), id] : prev.filter(i => i !== id)));

  /** Abre o painel lembrando o botão de origem, para devolver o foco ao fechar. */
  const openForm = (os?: ServiceOrderData, defaults?: FormDefaults) => {
    const active = document.activeElement as HTMLElement | null;
    openerRef.current = active && active !== document.body ? active : null;
    if (os) openerRef.current = null; // menu ⋯ some ao fechar; volta para o botão do card
    onOpenForm(os, defaults);
  };

  // Foco volta para quem abriu o painel
  useEffect(() => {
    if (wasOpen.current && !formOpen) {
      const target =
        (openerRef.current?.isConnected ? openerRef.current : null) ??
        (editingOsId
          ? document.querySelector<HTMLElement>(`[data-os-id="${editingOsId}"] [data-testid="os-card-menu"]`)
          : null) ??
        newButtonRef.current;
      target?.focus({ preventScroll: true });
    }
    wasOpen.current = formOpen;
  }, [formOpen, editingOsId]);

  // Destaque da linha do tempo some sozinho
  useEffect(() => {
    if (!focusedOsId) return;
    const t = setTimeout(() => setFocusedOsId(null), 2500);
    return () => clearTimeout(t);
  }, [focusedOsId]);

  const focusOs = (id: string) => {
    setExpanded(id, true);
    setFocusedOsId(id);
    requestAnimationFrame(() => {
      document
        .querySelector(`[data-testid="os-desktop-card"][data-os-id="${id}"]`)
        ?.scrollIntoView({ block: 'center', behavior: 'smooth' });
    });
  };

  useEffect(() => {
    if (!focusRequestId) return;
    focusOs(focusRequestId);
    onFocusHandled?.();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [focusRequestId]);

  // Atalhos: N · ← → · Esc
  const keyState = useRef({ formOpen, hasSession, onPrev, onNext, onRequestCloseForm, openForm });
  keyState.current = { formOpen, hasSession, onPrev, onNext, onRequestCloseForm, openForm };
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const s = keyState.current;
      if (e.key === 'Escape') {
        if (s.formOpen && !e.defaultPrevented && !isDialogOpen()) {
          e.preventDefault();
          s.onRequestCloseForm();
        }
        return;
      }
      if (e.ctrlKey || e.metaKey || e.altKey || isTypingTarget(e.target) || isDialogOpen()) return;
      if (e.key === 'n' || e.key === 'N') {
        e.preventDefault();
        newButtonRef.current?.focus();
        s.openForm();
      } else if (s.hasSession && e.key === 'ArrowLeft') {
        e.preventDefault();
        s.onPrev();
      } else if (s.hasSession && e.key === 'ArrowRight') {
        e.preventDefault();
        s.onNext();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const dateLabel = format(selectedDate, "EEE, dd 'de' MMMM", { locale: ptBR });

  return (
    <div className="page-shell max-w-[1500px]" data-testid="os-desktop">
      <div className="flex items-start">
        <div className="min-w-0 flex-1 space-y-4" data-testid="os-main-column">
          {/* Cabeçalho */}
          <div className="flat-card flex flex-wrap items-center gap-3 px-4 py-3">
            <span className="icon-tile bg-transparent">
              <OsPageIcon className="h-10 w-10" />
            </span>
            <div className="min-w-0">
              <h1 className="page-title">Ordens de Serviço</h1>
              <p className="page-summary">
                {osList.length} {osList.length === 1 ? 'registro' : 'registros'} · {formatDuration(dailyTimes.osMinutes)} em OS
              </p>
            </div>

            {hasSession && (
              <div className="ml-2 flex items-center">
                <Button variant="ghost" size="icon" className="h-9 w-9 rounded-none" onClick={onPrev} aria-label="Dia anterior">
                  <ChevronLeft className="h-4 w-4" />
                </Button>
                <Popover>
                  <PopoverTrigger asChild>
                    <Button variant="outline" className="h-9 rounded-none px-3 font-semibold capitalize" data-testid="os-date-label">
                      <CalendarIcon className="mr-2 h-4 w-4 text-primary" />
                      {dateLabel}
                    </Button>
                  </PopoverTrigger>
                  <PopoverContent className="w-auto rounded-none p-0" align="start">
                    <Calendar mode="single" selected={selectedDate} onSelect={onDateChange} locale={ptBR} initialFocus />
                  </PopoverContent>
                </Popover>
                <Button variant="ghost" size="icon" className="h-9 w-9 rounded-none" onClick={onNext} aria-label="Próximo dia">
                  <ChevronRight className="h-4 w-4" />
                </Button>
              </div>
            )}
            {isToday ? (
              <span className="bg-primary/10 px-2 py-0.5 text-[11px] font-bold uppercase tracking-wider text-primary" data-testid="os-today-badge">
                Hoje
              </span>
            ) : (
              hasSession && (
                <Button variant="link" size="sm" className="h-9 px-1" onClick={onToday}>
                  Ir para hoje
                </Button>
              )
            )}

            <div className="flex-1" />

            <div className="flex items-center gap-2">
              <ServiceOrderCharts osList={osList} currentDate={selectedDate} />
              <Button
                variant="outline"
                className="h-9 rounded-none text-primary"
                onClick={onShare}
                data-testid="os-share-button"
              >
                <Share2 className="mr-1.5 h-4 w-4" /> Compartilhar
                {selectedCount > 0 && <span data-testid="os-share-count" className="ml-1">({selectedCount})</span>}
              </Button>
              <Button
                ref={newButtonRef}
                className="h-9 rounded-none"
                onClick={() => openForm()}
                aria-label="Nova OS"
                aria-keyshortcuts="N"
                data-testid="os-new-button"
              >
                <Plus className="mr-1 h-4 w-4" /> Nova OS
                <span className="kbd ml-2 border-primary-foreground/30 bg-primary-foreground/20 text-primary-foreground">N</span>
              </Button>
            </div>
          </div>

          {!hasSession && (
            <div
              className="flex items-center gap-2 border border-amber-200 bg-amber-50 px-3 py-1.5 text-xs text-amber-900 dark:bg-amber-950/20 dark:text-amber-200"
              data-testid="os-visitor-notice"
            >
              <AlertCircle className="h-3.5 w-3.5 text-amber-600" />
              Salvo só neste computador ·
              <Link to="/login" className="font-bold text-primary underline">Entrar</Link>
            </div>
          )}

          <OsDayTimeline
            osList={osList}
            dailyTimes={dailyTimes}
            isToday={isToday}
            onOsClick={focusOs}
            onWaitingClick={(start, end) => openForm(undefined, { start, end })}
          />

          {selectedCount > 0 && (
            <div className="flex items-center gap-1 text-sm" data-testid="os-selection-bar">
              <span className="font-semibold text-primary">
                {selectedCount} {selectedCount === 1 ? 'selecionada' : 'selecionadas'}
              </span>
              <span className="text-muted-foreground">·</span>
              <Button variant="link" size="sm" className="h-7 px-1" onClick={() => onSelectAll(false)}>
                Limpar
              </Button>
              {!allSelected && (
                <>
                  <span className="text-muted-foreground">·</span>
                  <Button variant="link" size="sm" className="h-7 px-1" onClick={() => onSelectAll(true)}>
                    Selecionar todas
                  </Button>
                </>
              )}
            </div>
          )}

          {/* Lista do dia */}
          {isLoading ? (
            <div className="space-y-2" aria-label="Carregando ordens" data-testid="os-list-skeleton">
              {[0, 1, 2].map(i => (
                <Skeleton key={i} className="h-14 w-full rounded-none" />
              ))}
            </div>
          ) : osList.length === 0 ? (
            <div className="flex flex-col items-center gap-3 border border-dashed bg-card px-6 py-14 text-center" data-testid="os-empty">
              <ClipboardList className="h-12 w-12 text-muted-foreground/30" />
              <p className="font-semibold">Nenhuma OS neste dia</p>
              <Button className="h-9 rounded-none" onClick={() => openForm()}>
                <Plus className="mr-1 h-4 w-4" /> Nova OS
              </Button>
            </div>
          ) : (
            <div className="space-y-2" data-testid="os-day-list">
              <div className="flex items-center justify-between px-1">
                <label className="flex cursor-pointer items-center gap-3">
                  <Checkbox
                    checked={allSelected}
                    onCheckedChange={(c) => onSelectAll(!!c)}
                    aria-label="Selecionar todas as OS"
                    className="h-5 w-5 rounded-none border-primary/40"
                  />
                  <span className="section-label">
                    {osList.length} {osList.length === 1 ? 'registro' : 'registros'}
                  </span>
                </label>
                <Button variant="ghost" size="sm" className="h-8 rounded-none text-muted-foreground" onClick={onToggleSort}>
                  <Clock className="mr-1.5 h-4 w-4" /> Horário {sortDirection === 'asc' ? '↑' : '↓'}
                </Button>
              </div>

              {rows.map(row =>
                row.kind === 'waiting' ? (
                  <OsWaitingRow
                    key={`w-${row.start}`}
                    start={row.start}
                    end={row.end}
                    durationMinutes={row.durationMinutes}
                    onRegister={() => openForm(undefined, { start: row.start, end: row.end })}
                  />
                ) : (
                  <OsDesktopCard
                    key={row.os.id}
                    os={row.os}
                    isSelected={selectedIds.includes(row.os.id)}
                    onSelectChange={() => onToggleSelect(row.os.id)}
                    expanded={expandedIds.includes(row.os.id)}
                    onExpandedChange={(v) => setExpanded(row.os.id, v)}
                    highlighted={focusedOsId === row.os.id || (formOpen && editingOsId === row.os.id)}
                    editingInPanel={formOpen && editingOsId === row.os.id}
                    onEdit={() => openForm(row.os)}
                    onDuplicate={() => openForm(undefined, { start: row.os.hora_final })}
                    onDelete={() => onDeleteOs(row.os.id)}
                    onSave={onSaveOs}
                  />
                ),
              )}

              <button
                type="button"
                className="flex h-11 w-full items-center justify-center gap-1.5 border border-dashed text-sm font-semibold text-primary transition-colors hover:bg-primary/5"
                onClick={() => openForm(undefined, lastEnd ? { start: lastEnd } : undefined)}
                data-testid="os-new-after"
              >
                <Plus className="h-4 w-4" /> {lastEnd ? `Nova OS a partir de ${lastEnd}` : 'Nova OS'}
              </button>
            </div>
          )}
        </div>

        <OsFormColumn open={formOpen}>{formElement}</OsFormColumn>
      </div>
    </div>
  );
};

export default ServiceOrdersDesktop;
