import React from 'react';
import { format } from 'date-fns';
import { ptBR } from 'date-fns/locale';
import { opDateToDate, type OpDate } from '@/domain/schedule';
import { cn } from '@/lib/utils';
import { CELL_LETTER, CELL_STYLE } from '../dayInfo';
import ChangeMark, { changeTitle } from './ChangeMark';
import { GAP_LABEL, type TeamMonth } from './teamGrid';
import { useScrollToToday } from './useScrollToToday';

/** Largura da coluna fixa dos nomes (px). */
const NAME_W = 148;

interface TeamTableProps {
  data: TeamMonth;
  highlight: boolean;
  today?: OpDate;
  onSelectDay?: (date: OpDate) => void;
  /** Toque no nome: abre a troca de escala da pessoa. */
  onSelectPerson?: (personId: string) => void;
  exportMode?: boolean;
}

/** Pessoa × dia, com a coluna dos nomes fixa. */
const TeamTable: React.FC<TeamTableProps> = ({ data, highlight, today, onSelectDay, onSelectPerson, exportMode }) => {
  const scrollRef = useScrollToToday(`${data.year}-${data.month}`, NAME_W);
  const nameWidth = exportMode ? 260 : NAME_W;

  const columns = data.days.map(d => {
    const date = opDateToDate(d.date);
    const weekend = date.getDay() === 0 || date.getDay() === 6;
    const isToday = d.date === today;
    return { ...d, label: date, gap: highlight && d.gaps.length > 0, isToday, className: cn(weekend && 'bg-muted', isToday && 'border-x-2 border-x-foreground') };
  });

  return (
    <div ref={scrollRef} className={exportMode ? undefined : 'overflow-x-auto overscroll-x-contain border'} data-testid={exportMode ? undefined : 'team-table'}>
      <table className="w-full border-separate border-spacing-0 text-xs">
        <thead>
          <tr>
            <th scope="col" className={cn('border-b border-r bg-card px-2 py-1.5 text-left', !exportMode && 'sticky left-0 z-10')} style={{ width: nameWidth, minWidth: nameWidth }}>
              Pessoa
            </th>
            {columns.map(c => {
              const content = (
                <>
                  <span className="block text-sm font-bold leading-5 tabular-nums">{c.label.getDate()}</span>
                  <span className="block text-[10px] font-normal leading-4 text-muted-foreground">{format(c.label, 'EEEEEE', { locale: ptBR })}</span>
                  <span className={cn('mx-auto block h-4 w-4 text-[11px] font-bold leading-4', c.gap && 'bg-amber-400 text-black')}>{c.gap ? '!' : ''}</span>
                </>
              );
              return (
                <th key={c.date} scope="col" className={cn('min-w-8 border-b p-0 text-center', c.className)} aria-current={c.isToday ? 'date' : undefined}>
                  {exportMode ? (
                    <div className="py-1">{content}</div>
                  ) : (
                    <button
                      type="button"
                      className="w-full py-1 can-hover:hover:bg-accent"
                      onClick={() => onSelectDay?.(c.date)}
                      aria-label={[format(c.label, 'dd/MM'), ...(c.gap ? c.gaps.map(g => GAP_LABEL[g]) : [])].join('. ')}
                      data-testid={`team-col-${c.date}`}
                      data-gap={c.gap || undefined}
                    >
                      {content}
                    </button>
                  )}
                </th>
              );
            })}
          </tr>
        </thead>
        <tbody>
          {data.rows.map(r => (
            <tr key={r.person.id} data-testid={exportMode ? undefined : 'team-row'}>
              <th
                scope="row"
                className={cn('border-b border-r bg-card p-0 text-left font-normal', !exportMode && 'sticky left-0 z-10')}
                style={{ width: nameWidth, minWidth: nameWidth, maxWidth: nameWidth }}
              >
                {(() => {
                  const content = (
                    <>
                      <span className={cn('block font-semibold leading-5', !exportMode && 'truncate')}>{r.person.name}</span>
                      <span className="block text-[10px] leading-4 text-muted-foreground">
                        {r.person.kind === 'guest' && 'Sem conta · '}
                        {r.scheduleLabel}
                      </span>
                    </>
                  );
                  if (exportMode || !onSelectPerson || r.person.kind === 'removed') return <div className="px-2 py-1">{content}</div>;
                  return (
                    <button
                      type="button"
                      className="block w-full px-2 py-1 text-left can-hover:hover:bg-accent"
                      onClick={() => onSelectPerson(r.person.id)}
                      aria-label={`Trocar escala de ${r.person.name}`}
                      data-testid="team-row-name"
                    >
                      {content}
                    </button>
                  );
                })()}
              </th>
              {r.cells.map((cell, i) => {
                const change = r.changes.find(c => c.index === i);
                const base = `${cell.label}${cell.hours ? ` ${cell.hours}` : ''}`;
                return (
                  <td key={columns[i].date} className={cn('border-b p-0.5', columns[i].className)}>
                    <div
                      className={cn(
                        'relative flex h-8 items-center justify-center font-bold',
                        cell.code && CELL_STYLE[cell.code],
                        change && 'border-l-4 border-l-foreground',
                      )}
                      title={exportMode ? undefined : change ? `${base}. ${changeTitle(change)}` : base}
                      data-testid={exportMode ? undefined : `cell-${columns[i].date}`}
                      data-change={change ? 'true' : undefined}
                    >
                      {cell.code && CELL_LETTER[cell.code]}
                      {change && <ChangeMark exportMode={exportMode} className="absolute right-0.5 top-0 text-[9px] leading-3" />}
                    </div>
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
};

export default TeamTable;
