import React from 'react';
import type { ServiceOrderData } from '@/types/supabase';
import type { DailyTimesBreakdown } from '@/services/shiftService';
import OsDayBar from '../OsDayBar';
import { cn, formatDuration } from '@/lib/utils';
import IdleBreakdown from '../IdleBreakdown';

interface OsDayTimelineProps {
  osList: ServiceOrderData[];
  dailyTimes: DailyTimesBreakdown;
  isToday: boolean;
  onOsClick: (id: string) => void;
  onWaitingClick: (start: string, end: string) => void;
}

/** "O dia em uma barra": totais e a linha do tempo do turno. */
const OsDayTimeline: React.FC<OsDayTimelineProps> = ({ osList, dailyTimes, isToday, onOsClick, onWaitingClick }) => {
  const summary = [
    { label: 'OS', value: dailyTimes.osMinutes, className: 'text-primary' },
    { label: 'Percurso', value: dailyTimes.percursoMinutes, className: 'text-red-600 dark:text-red-400' },
    { label: 'Hora parada', value: dailyTimes.idleMinutes, className: 'text-amber-600 dark:text-amber-400' },
    { label: 'Total', value: dailyTimes.totalMinutes, className: 'text-foreground' },
  ];

  return (
    <div className="flat-card px-4 py-3" data-testid="os-day-timeline">
      <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-2">
        <span className="section-label">O dia em uma barra</span>
        <div className="flex items-center gap-6" data-testid="os-day-summary">
          {summary.map(item => (
            <div key={item.label} className="flex flex-col items-end leading-tight">
              <span className="section-label">{item.label}</span>
              <span className={cn('text-lg font-extrabold tabular-nums', item.className)}>{formatDuration(item.value)}</span>
            </div>
          ))}
        </div>
      </div>

      <IdleBreakdown className="mt-1 justify-end" waitingMinutes={dailyTimes.waitingMinutes} lunchMinutes={dailyTimes.lunchMinutes} />

      <OsDayBar
        className="mt-3"
        size="md"
        osList={osList}
        dailyTimes={dailyTimes}
        isToday={isToday}
        onOsClick={onOsClick}
        onWaitingClick={onWaitingClick}
      />
    </div>
  );
};

export default OsDayTimeline;
