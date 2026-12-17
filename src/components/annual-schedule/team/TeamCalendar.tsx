import React, { useMemo } from 'react';
import type { OpDate } from '@/domain/schedule';
import TeamDayCell from './TeamDayCell';
import { bandRowsByDay, leadingBlanks, type TeamMonth } from './teamGrid';
import { useScrollToToday } from './useScrollToToday';

const WEEKDAYS = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];

interface TeamCalendarProps {
  data: TeamMonth;
  highlight: boolean;
  today?: OpDate;
  onSelectDay?: (date: OpDate) => void;
  exportMode?: boolean;
}

/** Grade do mês (domingo a sábado). No celular só a grade rola para o lado. */
const TeamCalendar: React.FC<TeamCalendarProps> = ({ data, highlight, today, onSelectDay, exportMode }) => {
  const scrollRef = useScrollToToday(`${data.year}-${data.month}`);
  const rows = useMemo(() => bandRowsByDay(data), [data]);

  return (
    <div ref={scrollRef} className={exportMode ? undefined : 'overflow-x-auto overscroll-x-contain p-0.5'} data-testid={exportMode ? undefined : 'team-calendar'}>
      <div className="grid gap-1" style={{ gridTemplateColumns: `repeat(7, minmax(${exportMode ? 0 : 108}px, 1fr))` }}>
        {WEEKDAYS.map(w => (
          <span key={w} className="pb-1 text-center text-xs font-semibold text-muted-foreground" aria-hidden="true">
            {w}
          </span>
        ))}
        {Array.from({ length: leadingBlanks(data) }, (_, i) => (
          <span key={`b${i}`} aria-hidden="true" />
        ))}
        {data.days.map((d, i) => (
          <TeamDayCell
            key={d.date}
            day={d}
            rows={rows[i]}
            highlight={highlight}
            isToday={d.date === today}
            onSelect={() => onSelectDay?.(d.date)}
            exportMode={exportMode}
          />
        ))}
      </div>
    </div>
  );
};

export default TeamCalendar;
