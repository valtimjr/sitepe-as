import React, { useEffect, useMemo, useState } from 'react';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import type { ServiceOrderData } from '@/types/supabase';
import type { DailyTimesBreakdown } from '@/services/shiftService';
import { opMinutesToTime } from '@/services/shiftService';
import { osSpan, toShiftMinutes } from '@/lib/serviceOrderDayRows';
import { cn, formatDuration } from '@/lib/utils';

interface OsDayTimelineProps {
  osList: ServiceOrderData[];
  dailyTimes: DailyTimesBreakdown;
  isToday: boolean;
  onOsClick: (id: string) => void;
  onWaitingClick: (start: string, end: string) => void;
}

const nowTime = () => {
  const d = new Date();
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
};

/** Hora atual (HH:MM), atualizada a cada minuto. */
const useNow = (enabled: boolean) => {
  const [now, setNow] = useState(nowTime);
  useEffect(() => {
    if (!enabled) return;
    setNow(nowTime());
    const id = setInterval(() => setNow(nowTime()), 60_000);
    return () => clearInterval(id);
  }, [enabled]);
  return now;
};

/** "O dia em uma barra": totais e a linha do tempo do turno. */
const OsDayTimeline: React.FC<OsDayTimelineProps> = ({ osList, dailyTimes, isToday, onOsClick, onWaitingClick }) => {
  const now = useNow(isToday);

  const spans = useMemo(
    () =>
      osList
        .map(os => ({ os, span: osSpan(os) }))
        .filter((x): x is { os: ServiceOrderData; span: [number, number] } => !!x.span),
    [osList],
  );

  const range = useMemo(() => {
    const { entry, exit } = dailyTimes.shiftInfo;
    let start = Infinity;
    let end = -Infinity;
    const shiftStart = toShiftMinutes(entry);
    let shiftEnd = toShiftMinutes(exit);
    if (shiftStart !== null && shiftEnd !== null) {
      if (shiftEnd <= shiftStart) shiftEnd += 24 * 60;
      start = shiftStart;
      end = shiftEnd;
    }
    spans.forEach(({ span }) => {
      start = Math.min(start, span[0]);
      end = Math.max(end, span[1]);
    });
    if (!isFinite(start) || !isFinite(end)) return null;
    start = Math.floor(start / 60) * 60;
    end = Math.max(Math.ceil(end / 60) * 60, start + 60);
    return { start, end };
  }, [dailyTimes.shiftInfo, spans]);

  const summary = [
    { label: 'OS', value: dailyTimes.osMinutes, className: 'text-primary' },
    { label: 'Percurso', value: dailyTimes.percursoMinutes, className: 'text-red-600 dark:text-red-400' },
    { label: 'Espera', value: dailyTimes.waitingMinutes, className: 'text-green-600 dark:text-green-400' },
    { label: 'Total', value: dailyTimes.totalMinutes, className: 'text-foreground' },
  ];

  const pct = (min: number) => (range ? ((min - range.start) / (range.end - range.start)) * 100 : 0);

  const ticks = useMemo(() => {
    if (!range) return [];
    const hours = (range.end - range.start) / 60;
    const step = hours > 12 ? 120 : 60;
    const list: number[] = [];
    for (let m = range.start; m <= range.end; m += step) list.push(m);
    return list;
  }, [range]);

  const nowMin = isToday ? toShiftMinutes(now) : null;
  const showNow = range && nowMin !== null && nowMin >= range.start && nowMin <= range.end;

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

      {range && (
        <div className="mt-3">
          <div className="relative h-8 bg-muted/60 border" data-testid="os-timeline-bar">
            {dailyTimes.waitingIntervals.map(w => {
              const s = toShiftMinutes(w.start) ?? 0;
              const left = pct(s);
              const width = pct(s + w.durationMinutes) - left;
              return (
                <Tooltip key={`w-${w.start}`}>
                  <TooltipTrigger asChild>
                    <button
                      type="button"
                      className="absolute inset-y-0 bg-green-500/25 hover:bg-green-500/40 border-x border-green-600/30 transition-colors"
                      style={{ left: `${left}%`, width: `${width}%` }}
                      onClick={() => onWaitingClick(w.start, w.end)}
                      aria-label={`Espera ${w.start}–${w.end}: registrar OS neste horário`}
                      data-testid="os-timeline-waiting"
                    />
                  </TooltipTrigger>
                  <TooltipContent className="rounded-none">
                    {w.start}–{w.end} · Aguardando Serviço
                  </TooltipContent>
                </Tooltip>
              );
            })}
            {spans.map(({ os, span }) => {
              const left = pct(span[0]);
              const width = pct(span[1]) - left;
              const label = `${os.is_percurso ? 'Percurso' : 'OS'} ${os.hora_inicio}–${os.hora_final}${os.af ? ` · AF ${os.af}` : ''}`;
              return (
                <Tooltip key={os.id}>
                  <TooltipTrigger asChild>
                    <button
                      type="button"
                      className={cn(
                        'absolute inset-y-0 border-x border-background/60 transition-opacity hover:opacity-80',
                        os.is_percurso ? 'bg-red-500' : 'bg-primary',
                      )}
                      style={{ left: `${left}%`, width: `${Math.max(width, 0.5)}%` }}
                      onClick={() => onOsClick(os.id)}
                      aria-label={label}
                      data-testid="os-timeline-block"
                      data-os-id={os.id}
                    />
                  </TooltipTrigger>
                  <TooltipContent className="rounded-none">{label}</TooltipContent>
                </Tooltip>
              );
            })}
            {showNow && (
              <div
                className="pointer-events-none absolute -inset-y-1 w-0.5 bg-foreground"
                style={{ left: `${pct(nowMin!)}%` }}
                aria-hidden="true"
                data-testid="os-timeline-now"
              />
            )}
          </div>
          <div className="relative h-4 mt-1 text-[10px] font-semibold text-muted-foreground tabular-nums" aria-hidden="true">
            {ticks.map((m, i) => (
              <span
                key={m}
                className={cn(
                  'absolute top-0',
                  i === 0 ? 'translate-x-0' : i === ticks.length - 1 ? '-translate-x-full' : '-translate-x-1/2',
                )}
                style={{ left: `${pct(m)}%` }}
              >
                {opMinutesToTime(m)}
              </span>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};

export default OsDayTimeline;
