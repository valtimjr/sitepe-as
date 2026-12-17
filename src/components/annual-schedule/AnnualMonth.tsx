import React from 'react';
import { format } from 'date-fns';
import { ptBR } from 'date-fns/locale';
import { opDateToDate, toOpDate, type OpDate } from '@/domain/schedule';
import { cn } from '@/lib/utils';
import { CELL_LETTER, CELL_STYLE, type CellInfo } from './dayInfo';

const WEEKDAYS = ['D', 'S', 'T', 'Q', 'Q', 'S', 'S'];

interface AnnualMonthProps {
  year: number;
  /** 0–11 */
  month: number;
  cellAt: (date: OpDate) => CellInfo;
  today: OpDate;
  selected: OpDate | null;
  onSelect: (date: OpDate) => void;
  /** Cópia para PDF/JPG: sem ids nem destaque de hoje. */
  exportMode?: boolean;
}

/** Um mês da grade anual, com as células coloridas e o detalhe do dia tocado. */
const AnnualMonth: React.FC<AnnualMonthProps> = ({ year, month, cellAt, today, selected, onSelect, exportMode }) => {
  const first = new Date(year, month, 1);
  const total = new Date(year, month + 1, 0).getDate();
  const blanks = first.getDay();
  const title = format(first, 'MMMM', { locale: ptBR });
  const selectedHere = selected && selected.startsWith(format(first, 'yyyy-MM')) ? selected : null;
  const detail = selectedHere ? cellAt(selectedHere) : null;

  return (
    <section
      id={exportMode ? undefined : `escala-month-${month}`}
      className="flat-card scroll-mt-28 p-3"
      aria-label={`${title} de ${year}`}
      data-testid={exportMode ? undefined : 'escala-month'}
    >
      <h2 className="mb-2 font-heading text-sm font-bold capitalize">{title}</h2>
      <div className="grid grid-cols-7 gap-0.5 text-center" role="grid">
        {WEEKDAYS.map((w, i) => (
          <span key={i} className="pb-1 text-[10px] font-semibold text-muted-foreground" aria-hidden="true">
            {w}
          </span>
        ))}
        {Array.from({ length: blanks }, (_, i) => (
          <span key={`b${i}`} aria-hidden="true" />
        ))}
        {Array.from({ length: total }, (_, i) => {
          const date = toOpDate(new Date(year, month, i + 1));
          const c = cellAt(date);
          const isToday = !exportMode && date === today;
          return (
            <button
              key={date}
              type="button"
              onClick={() => onSelect(date)}
              className={cn(
                'relative flex aspect-square min-h-8 flex-col items-center justify-center text-xs font-semibold leading-none tabular-nums transition-opacity can-hover:hover:opacity-80',
                CELL_STYLE[c.code ?? 'none'],
                isToday && 'outline outline-2 outline-offset-1 outline-foreground',
                selectedHere === date && 'ring-2 ring-inset ring-background',
              )}
              aria-label={`${format(opDateToDate(date), 'dd/MM')}: ${c.label}${c.hours ? ` ${c.hours}` : ''}`}
              aria-current={isToday ? 'date' : undefined}
              data-testid={exportMode ? undefined : `day-${date}`}
              data-code={c.code ?? ''}
            >
              <span>{i + 1}</span>
              {c.code && <span className="mt-0.5 text-[8px] font-bold opacity-80">{CELL_LETTER[c.code]}</span>}
            </button>
          );
        })}
      </div>
      {detail && selectedHere && (
        <p className="mt-2 border-t pt-2 text-xs" data-testid="day-detail" aria-live="polite">
          <span className="font-semibold capitalize">{format(opDateToDate(selectedHere), "EEE, dd/MM", { locale: ptBR })}</span>
          {' · '}
          {detail.label}
          {detail.hours && ` · ${detail.hours}`}
          {detail.legacy && ' (6x1)'}
        </p>
      )}
    </section>
  );
};

export default AnnualMonth;
