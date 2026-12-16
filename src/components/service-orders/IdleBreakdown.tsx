import React from 'react';
import { Hourglass, UtensilsCrossed } from 'lucide-react';
import { cn, formatDuration } from '@/lib/utils';

interface IdleBreakdownProps {
  waitingMinutes: number;
  lunchMinutes: number;
  className?: string;
}

/** Subcategorias da Hora parada: Aguardando serviço (verde) e Almoço (âmbar). */
const IdleBreakdown: React.FC<IdleBreakdownProps> = ({ waitingMinutes, lunchMinutes, className }) => (
  <div
    className={cn('flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[11px] text-muted-foreground', className)}
    data-testid="os-idle-breakdown"
  >
    <span className="flex items-center gap-1">
      <Hourglass className="h-3 w-3 text-green-600 dark:text-green-400" aria-hidden="true" />
      Aguardando serviço
      <span className="font-bold tabular-nums text-green-600 dark:text-green-400" data-testid="os-idle-waiting">{formatDuration(waitingMinutes)}</span>
    </span>
    <span className="flex items-center gap-1">
      <UtensilsCrossed className="h-3 w-3 text-amber-600 dark:text-amber-400" aria-hidden="true" />
      Almoço
      <span className="font-bold tabular-nums text-amber-600 dark:text-amber-400" data-testid="os-idle-lunch">{formatDuration(lunchMinutes)}</span>
    </span>
  </div>
);

export default IdleBreakdown;
