import React from 'react';
import { format, getDay } from 'date-fns';
import { ptBR } from 'date-fns/locale';
import { AlertTriangle, ChevronRight, Loader2, Plus } from 'lucide-react';
import { Apontamento } from '@/services/partListService';
import { STATUS_MAP, calculateMinutes, formatDuration, getStatusDescription, getStatusKey, isIncomplete } from '@/lib/timesheet';
import { tap } from '@/lib/haptics';
import { cn } from '@/lib/utils';

interface Props {
  day: Date;
  apontamento?: Apontamento;
  isToday: boolean;
  canQuickFill: boolean;
  isSaving: boolean;
  onOpen: () => void;
  onQuickFill: () => void;
}

const DayContent: React.FC<{ apontamento?: Apontamento }> = ({ apontamento }) => {
  const statusKey = getStatusKey(apontamento?.status);
  if (statusKey) {
    const info = STATUS_MAP[statusKey];
    const Icon = info.icon;
    const description = getStatusDescription(apontamento?.status);
    return (
      <span className="flex min-w-0 flex-col">
        <span className={cn('flex items-center gap-1.5 font-semibold', info.color)}>
          <Icon className="h-4 w-4 shrink-0" /> {info.displayName}
        </span>
        {description && <span className="truncate text-xs text-muted-foreground">{description}</span>}
      </span>
    );
  }
  if (apontamento?.entry_time || apontamento?.exit_time) {
    const incomplete = isIncomplete(apontamento);
    return (
      <span className={cn('flex items-center gap-1.5 font-semibold tabular-nums', incomplete && 'text-amber-600 dark:text-amber-400')}>
        {incomplete && <AlertTriangle className="h-4 w-4 shrink-0" aria-label="Incompleto" />}
        {apontamento.entry_time?.slice(0, 5) || '--:--'} → {apontamento.exit_time?.slice(0, 5) || '--:--'}
      </span>
    );
  }
  return <span className="text-sm text-muted-foreground">Toque para preencher</span>;
};

/** Um dia do mês: toque abre a edição; [+] preenche com o turno. */
const DayCard: React.FC<Props> = ({ day, apontamento, isToday, canQuickFill, isSaving, onOpen, onQuickFill }) => {
  const dateString = format(day, 'yyyy-MM-dd');
  const weekday = format(day, 'EEE', { locale: ptBR }).replace('.', '');
  const isWeekend = getDay(day) === 0 || getDay(day) === 6;
  const minutes = apontamento?.status ? null : calculateMinutes(apontamento?.entry_time, apontamento?.exit_time);
  const isEmptyDay = !apontamento;

  return (
    <li
      className={cn(
        // Espaço do cabeçalho fixo ao rolar até o dia (não fica escondido atrás dele)
        'flex min-h-[56px] scroll-mt-64 items-stretch overflow-hidden rounded-lg border bg-card',
        isWeekend && 'bg-muted/40',
        isToday && 'border-l-4 border-primary',
      )}
      data-testid="day-card"
      data-date={dateString}
      data-today={isToday || undefined}
    >
      <button
        type="button"
        onClick={() => {
          tap();
          onOpen();
        }}
        className="flex min-w-0 flex-1 items-center gap-3 px-3 py-2 text-left active:bg-muted"
        aria-label={`Editar ${format(day, "d 'de' MMMM", { locale: ptBR })}`}
      >
        <span className="flex w-11 shrink-0 flex-col items-center leading-tight">
          {isToday && <span className="text-[10px] font-bold uppercase text-primary">Hoje</span>}
          <span className="text-lg font-bold tabular-nums">{format(day, 'dd')}</span>
          <span className="text-xs capitalize text-muted-foreground">{weekday}</span>
        </span>
        <span className="min-w-0 flex-1">
          <DayContent apontamento={apontamento} />
        </span>
        <span className="flex shrink-0 items-center gap-1 text-sm text-muted-foreground">
          {isSaving ? <Loader2 className="h-4 w-4 animate-spin" aria-label="Salvando" /> : minutes !== null && <span className="font-medium tabular-nums text-foreground" data-testid="day-card-total">{formatDuration(minutes)}</span>}
          {!(isEmptyDay && canQuickFill) && <ChevronRight className="h-4 w-4" />}
        </span>
      </button>
      {isEmptyDay && canQuickFill && (
        <button
          type="button"
          onClick={() => {
            tap();
            onQuickFill();
          }}
          disabled={isSaving}
          className="flex w-14 shrink-0 items-center justify-center border-l text-primary active:bg-primary/10"
          aria-label={`Preencher ${format(day, 'dd/MM')} com o horário do turno`}
          data-testid="day-card-quick-fill"
        >
          <Plus className="h-5 w-5" />
        </button>
      )}
    </li>
  );
};

export default React.memo(DayCard);
