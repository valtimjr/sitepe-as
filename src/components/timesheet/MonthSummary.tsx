import React from 'react';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Skeleton } from '@/components/ui/skeleton';
import { MonthSummaryData, formatDuration } from '@/lib/timesheet';
import { cn } from '@/lib/utils';

interface Props {
  summary: MonthSummaryData;
  isLoading: boolean;
}

const tileClass = 'flex min-w-0 flex-col items-center justify-center rounded-lg border bg-card px-1 py-1.5 text-center leading-tight';

const Tile: React.FC<{ value: string | number; label: string; testId: string; isLoading: boolean; className?: string }> = ({ value, label, testId, isLoading, className }) => (
  <>
    {isLoading ? <Skeleton className="h-5 w-10" /> : <span className={cn('max-w-full truncate text-base font-extrabold tabular-nums', className)} data-testid={testId}>{value}</span>}
    <span className="max-w-full truncate text-[10px] font-semibold uppercase text-muted-foreground">{label}</span>
  </>
);

/** Total de horas, dias trabalhados, folgas, férias (se houver) e ausências do mês. */
const MonthSummary: React.FC<Props> = ({ summary, isLoading }) => (
  <div className={cn('grid gap-1.5', summary.ferias > 0 ? 'grid-cols-5' : 'grid-cols-4')} data-no-swipe data-testid="timesheet-summary">
    <div className={tileClass}>
      <Tile value={formatDuration(summary.totalMinutes)} label="horas" testId="summary-hours" isLoading={isLoading} className="text-primary" />
    </div>
    <div className={tileClass}>
      <Tile value={summary.workedDays} label="dias" testId="summary-days" isLoading={isLoading} />
    </div>
    <div className={tileClass}>
      <Tile value={summary.folgas} label="folgas" testId="summary-folgas" isLoading={isLoading} className="text-green-600 dark:text-green-400" />
    </div>
    {summary.ferias > 0 && (
      <div className={tileClass}>
        <Tile value={summary.ferias} label="férias" testId="summary-ferias" isLoading={isLoading} className="text-violet-600 dark:text-violet-400" />
      </div>
    )}
    <Popover>
      <PopoverTrigger asChild>
        <button type="button" className={cn(tileClass, 'active:bg-muted')} aria-label="Ver ausências do mês">
          <Tile value={summary.absences} label="ausências" testId="summary-absences" isLoading={isLoading} className={summary.absences > 0 ? 'text-red-600 dark:text-red-400' : undefined} />
        </button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-48 p-3 text-sm" data-testid="summary-absences-breakdown">
        <p className="mb-1 font-semibold">Ausências</p>
        <ul className="space-y-0.5">
          <li className="flex justify-between"><span>Faltas</span><span className="tabular-nums">{summary.breakdown.Falta}</span></li>
          <li className="flex justify-between"><span>Atestados</span><span className="tabular-nums">{summary.breakdown.Atestado}</span></li>
          <li className="flex justify-between"><span>Suspensões</span><span className="tabular-nums">{summary.breakdown.Suspensao}</span></li>
        </ul>
      </PopoverContent>
    </Popover>
  </div>
);

export default MonthSummary;
