import React from 'react';
import { format } from 'date-fns';
import { ptBR } from 'date-fns/locale';
import { fourByTwoPreview, opDateToDate, type DayCode, type OpDate } from '@/domain/schedule';
import { cn } from '@/lib/utils';

const STYLE: Record<DayCode, { className: string; name: string }> = {
  D: { className: 'bg-primary text-primary-foreground', name: 'Dia' },
  N: { className: 'bg-foreground text-background', name: 'Noite' },
  F: { className: 'bg-muted text-muted-foreground border', name: 'Folga' },
};

interface SchedulePreviewProps {
  scheduleKey: string;
  from: OpDate;
  days?: number;
  className?: string;
}

/** Prévia dos próximos dias de um grupo da 4x2 em mini-blocos D / N / F. */
const SchedulePreview: React.FC<SchedulePreviewProps> = ({ scheduleKey, from, days = 12, className }) => {
  const list = fourByTwoPreview(scheduleKey, from, days);
  return (
    <ol
      className={cn('grid gap-0.5', className)}
      style={{ gridTemplateColumns: `repeat(${days}, minmax(0, 1fr))` }}
      aria-label={`Próximos ${days} dias`}
      data-testid="schedule-preview"
    >
      {list.map(({ date, code }) => {
        const c = code ?? 'F';
        const d = opDateToDate(date);
        return (
          <li
            key={date}
            className={cn('flex h-7 flex-col items-center justify-center text-[10px] font-bold leading-none tabular-nums', STYLE[c].className)}
            title={`${format(d, 'EEE dd/MM', { locale: ptBR })}: ${STYLE[c].name}`}
            aria-label={`${format(d, 'dd/MM')}: ${STYLE[c].name}`}
          >
            <span>{c}</span>
            <span className="mt-0.5 text-[8px] font-semibold opacity-70">{format(d, 'dd')}</span>
          </li>
        );
      })}
    </ol>
  );
};

export default SchedulePreview;
