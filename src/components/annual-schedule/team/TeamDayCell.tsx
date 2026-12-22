import React from 'react';
import { format } from 'date-fns';
import { opDateToDate } from '@/domain/schedule';
import { cn } from '@/lib/utils';
import { CELL_STYLE } from '../dayInfo';
import ChangeMark from './ChangeMark';
import type { BandRows, TeamDay } from './teamGrid';

const BAND_LABEL = { D: 'Dia', N: 'Noite', I: 'Intermed.', F: 'Folga', V: 'Férias' } as const;
type Band = keyof typeof BAND_LABEL;

/** Alturas fixas (px) para a Noite começar no mesmo ponto em todos os dias da semana. */
const LABEL_H = 16;
const LINE_H = 18;
const PADDING = 8;

interface TeamDayCellProps {
  day: TeamDay;
  rows: BandRows;
  highlight: boolean;
  isToday: boolean;
  onSelect?: () => void;
  exportMode?: boolean;
}

/** Quadrado do dia: número no topo e as faixas Dia, Noite, Folga e Férias com um nome por linha. */
const TeamDayCell: React.FC<TeamDayCellProps> = ({ day, rows, highlight, isToday, onSelect, exportMode }) => {
  const date = opDateToDate(day.date);
  // Dia e Noite sempre; as outras só quando há alguém
  const bands = (['D', 'N', 'I', 'F', 'V'] as const).filter(b => b === 'D' || b === 'N' || day.bands[b].length);
  const isGap = (b: Band) => highlight && (b === 'D' || b === 'N') && day.gaps.includes(b);

  const summary = bands
    .map(b => `${BAND_LABEL[b]}: ${day.bands[b].map(p => p.shortName).join(', ') || (isGap(b) ? 'ninguém' : '—')}`)
    .join('; ');

  const content = (
    <>
      <span className="block shrink-0 px-1.5 py-1 text-sm font-bold leading-none tabular-nums">{date.getDate()}</span>
      {bands.map(b => {
        const people = day.bands[b];
        const gap = isGap(b);
        const reserved = b === 'D' || b === 'N' ? rows[b] : people.length;
        return (
          <span
            key={b}
            className={cn(
              'block px-1.5 py-1 text-left',
              gap ? 'bg-amber-100 text-amber-950 ring-2 ring-inset ring-amber-500' : CELL_STYLE[people.length ? b : 'none'],
            )}
            // As faixas dividem igualmente a altura do quadrado, sem sobrar espaço em branco
            style={{ flex: '1 1 0', minHeight: LABEL_H + LINE_H * reserved + PADDING }}
            data-testid={exportMode ? undefined : `band-${b}`}
          >
            <span className="block text-[10px] font-bold uppercase opacity-80" style={{ lineHeight: `${LABEL_H}px` }}>
              {BAND_LABEL[b]}
            </span>
            {people.map(p => (
              <span
                key={p.id}
                className={cn('block whitespace-nowrap text-xs font-semibold', !exportMode && 'overflow-hidden text-ellipsis')}
                style={{ lineHeight: `${LINE_H}px` }}
              >
                {p.shortName}
                {day.changed.has(p.id) && <ChangeMark exportMode={exportMode} className="ml-0.5 text-[10px]" />}
              </span>
            ))}
            {!people.length && (
              <span className="block whitespace-nowrap text-xs font-semibold" style={{ lineHeight: `${LINE_H}px` }}>
                {gap ? '! Ninguém' : '—'}
              </span>
            )}
          </span>
        );
      })}
    </>
  );

  const className = cn('flex min-w-0 flex-col border bg-card text-left', isToday && 'outline outline-2 outline-foreground');
  if (exportMode) return <div className={className}>{content}</div>;

  return (
    <button
      type="button"
      onClick={onSelect}
      className={cn(className, 'transition-opacity can-hover:hover:opacity-80')}
      aria-label={`${format(date, 'dd/MM')}. ${summary}`}
      aria-current={isToday ? 'date' : undefined}
      data-testid={`team-day-${day.date}`}
    >
      {content}
    </button>
  );
};

export default TeamDayCell;
