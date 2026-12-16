import React, { useEffect, useMemo, useState } from 'react';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import type { ServiceOrderData } from '@/types/supabase';
import type { DailyTimesBreakdown } from '@/services/shiftService';
import { opMinutesToTime } from '@/services/shiftService';
import { osSpan, toShiftMinutes } from '@/lib/serviceOrderDayRows';
import { cn } from '@/lib/utils';

const nowTime = () => {
  const d = new Date();
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
};

/** Hora atual (HH:MM), atualizada a cada minuto. */
export const useNow = (enabled: boolean) => {
  const [now, setNow] = useState(nowTime);
  useEffect(() => {
    if (!enabled) return;
    setNow(nowTime());
    const id = setInterval(() => setNow(nowTime()), 60_000);
    return () => clearInterval(id);
  }, [enabled]);
  return now;
};

/** Blocos mais estreitos que isso ganham uma área de toque maior. */
const MIN_HIT_PCT = 3;

type Segment =
  | { kind: 'os'; os: ServiceOrderData; left: number; width: number; label: string }
  | { kind: 'waiting'; start: string; end: string; left: number; width: number; label: string };

export interface OsDayBarProps {
  osList: ServiceOrderData[];
  dailyTimes: Pick<DailyTimesBreakdown, 'shiftInfo' | 'waitingIntervals'>;
  isToday: boolean;
  /** `sm`: barra fina (10px) com área de toque de 32px; `md`: barra do computador. */
  size?: 'sm' | 'md';
  onOsClick?: (id: string) => void;
  onWaitingClick?: (start: string, end: string) => void;
  /** Marcas de hora abaixo da barra (padrão: `md`). No `sm` mostra só o início e o fim. */
  showTicks?: boolean;
  /** Sem interação: só desenha a barra. */
  interactive?: boolean;
  highlightedId?: string | null;
  className?: string;
}

/** A barra do dia: OS (azul), Percurso (vermelho), Almoço (âmbar), Espera (verde) e a hora atual. */
const OsDayBar: React.FC<OsDayBarProps> = ({
  osList,
  dailyTimes,
  isToday,
  size = 'md',
  onOsClick,
  onWaitingClick,
  showTicks = size === 'md',
  interactive = true,
  highlightedId,
  className,
}) => {
  const now = useNow(isToday);
  const sm = size === 'sm';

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

  const pct = (min: number) => (range ? ((min - range.start) / (range.end - range.start)) * 100 : 0);

  const segments: Segment[] = useMemo(() => {
    if (!range) return [];
    const p = (min: number) => ((min - range.start) / (range.end - range.start)) * 100;
    const waiting: Segment[] = dailyTimes.waitingIntervals.map(w => {
      const s = toShiftMinutes(w.start) ?? 0;
      const left = p(s);
      return {
        kind: 'waiting',
        start: w.start,
        end: w.end,
        left,
        width: p(s + w.durationMinutes) - left,
        label: `Espera ${w.start}–${w.end}: registrar OS neste horário`,
      };
    });
    const os: Segment[] = spans.map(({ os: o, span }) => {
      const left = p(span[0]);
      return {
        kind: 'os',
        os: o,
        left,
        width: p(span[1]) - left,
        label: `${o.is_almoco ? 'Almoço' : o.is_percurso ? 'Percurso' : 'OS'} ${o.hora_inicio}–${o.hora_final}${o.af && !o.is_almoco ? ` · AF ${o.af}` : ''}`,
      };
    });
    return [...waiting, ...os];
  }, [range, dailyTimes.waitingIntervals, spans]);

  const ticks = useMemo(() => {
    if (!range) return [];
    if (!showTicks) return [range.start, range.end];
    const hours = (range.end - range.start) / 60;
    const step = hours > 12 ? 120 : 60;
    const list: number[] = [];
    for (let m = range.start; m <= range.end; m += step) list.push(m);
    return list;
  }, [range, showTicks]);

  if (!range) return null;

  const nowMin = isToday ? toShiftMinutes(now) : null;
  const showNow = nowMin !== null && nowMin >= range.start && nowMin <= range.end;

  const activate = (seg: Segment) => {
    if (seg.kind === 'os') onOsClick?.(seg.os.id);
    else onWaitingClick?.(seg.start, seg.end);
  };

  // Toque fora de um bloco: vai para o vizinho mais próximo (até 3%)
  const onTrackClick = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!interactive || (e.target as HTMLElement).closest('button')) return;
    const rect = e.currentTarget.getBoundingClientRect();
    if (rect.width === 0) return;
    const x = ((e.clientX - rect.left) / rect.width) * 100;
    let best: Segment | null = null;
    let bestDist = MIN_HIT_PCT;
    for (const seg of segments) {
      const dist = x < seg.left ? seg.left - x : x > seg.left + seg.width ? x - seg.left - seg.width : 0;
      if (dist <= bestDist) {
        best = seg;
        bestDist = dist;
      }
    }
    if (best) {
      e.stopPropagation();
      activate(best);
    }
  };

  const renderSegment = (seg: Segment) => {
    const isOs = seg.kind === 'os';
    const visual = cn(
      isOs
        ? cn('border-x border-background/60', seg.os.is_almoco ? 'bg-amber-500' : seg.os.is_percurso ? 'bg-red-500' : 'bg-primary')
        : 'bg-green-500/25 border-x border-green-600/30',
      isOs && highlightedId === seg.os.id && 'ring-2 ring-offset-1 ring-primary',
    );
    const width = isOs ? Math.max(seg.width, 0.5) : seg.width;
    const key = isOs ? seg.os.id : `w-${seg.start}`;
    const testId = isOs ? 'os-timeline-block' : 'os-timeline-waiting';

    if (!interactive) {
      return (
        <div
          key={key}
          className={cn('absolute', sm ? 'top-1/2 -translate-y-1/2 h-2.5' : 'inset-y-0', visual)}
          style={{ left: `${seg.left}%`, width: `${width}%` }}
          data-testid={testId}
          aria-hidden="true"
        />
      );
    }

    // Área de toque: pelo menos 3% de largura e a altura toda (32px no `sm`), centrada no bloco
    const hitWidth = sm ? Math.max(width, MIN_HIT_PCT) : width;
    const hitLeft = seg.left - (hitWidth - width) / 2;
    const button = (
      <button
        key={key}
        type="button"
        className={cn('group absolute inset-y-0', !sm && cn(visual, 'transition-opacity hover:opacity-80'))}
        style={{ left: `${hitLeft}%`, width: `${hitWidth}%` }}
        onClick={e => {
          e.stopPropagation();
          activate(seg);
        }}
        aria-label={seg.label}
        data-testid={testId}
        data-os-id={isOs ? seg.os.id : undefined}
        data-kind={isOs ? (seg.os.is_almoco ? 'almoco' : seg.os.is_percurso ? 'percurso' : 'os') : 'waiting'}
        data-start={isOs ? undefined : seg.start}
        data-end={isOs ? undefined : seg.end}
      >
        {sm && (
          <span
            className={cn('absolute top-1/2 -translate-y-1/2 h-2.5 group-active:opacity-70', visual)}
            style={{ left: `${((hitWidth - width) / 2 / hitWidth) * 100}%`, width: `${(width / hitWidth) * 100}%` }}
            aria-hidden="true"
          />
        )}
      </button>
    );
    if (sm) return button;
    return (
      <Tooltip key={key}>
        <TooltipTrigger asChild>{button}</TooltipTrigger>
        <TooltipContent className="rounded-none">
          {isOs ? seg.label : `${seg.start}–${seg.end} · Aguardando Serviço`}
        </TooltipContent>
      </Tooltip>
    );
  };

  // Percursos e OS por cima das esperas; no `sm`, os estreitos por último (ficam por cima)
  const ordered = sm
    ? [...segments].sort((a, b) => Number(a.kind === 'os') - Number(b.kind === 'os') || b.width - a.width)
    : segments;

  return (
    <div className={className} data-no-swipe>
      <div
        role="group"
        aria-label="O dia em uma barra"
        className={cn('relative', sm ? 'h-8' : 'h-8 bg-muted/60 border')}
        onClick={onTrackClick}
        data-testid="os-timeline-bar"
      >
        {sm && (
          <div className="pointer-events-none absolute inset-x-0 top-1/2 -translate-y-1/2 h-2.5 bg-muted border" aria-hidden="true" />
        )}
        {ordered.map(renderSegment)}
        {showNow && (
          <div
            className={cn(
              'pointer-events-none absolute w-0.5 bg-foreground',
              sm ? 'top-1/2 -translate-y-1/2 h-4' : '-inset-y-1',
            )}
            style={{ left: `${pct(nowMin!)}%` }}
            aria-hidden="true"
            data-testid="os-timeline-now"
          />
        )}
      </div>
      <div
        className={cn('relative h-4 text-[10px] font-semibold text-muted-foreground tabular-nums', sm ? '-mt-1' : 'mt-1')}
        aria-hidden="true"
      >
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
  );
};

export default OsDayBar;
