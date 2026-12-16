import React from 'react';
import { cn } from '@/lib/utils';

const MONTHS = ['Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun', 'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez'];

export const scrollToMonth = (month: number, behavior: ScrollBehavior = 'smooth') =>
  document.getElementById(`escala-month-${month}`)?.scrollIntoView({ behavior, block: 'start' });

/** Celular: chips dos meses fixos no topo. */
const MonthJumpBar: React.FC<{ current?: number }> = ({ current }) => (
  <nav
    className="sticky top-0 z-30 -mx-4 flex gap-1 overflow-x-auto border-b bg-background/95 px-4 py-2 backdrop-blur lg:hidden"
    aria-label="Ir para o mês"
    data-testid="escala-month-bar"
  >
    {MONTHS.map((m, i) => (
      <button
        key={m}
        type="button"
        onClick={() => scrollToMonth(i)}
        className={cn(
          'shrink-0 border px-3 py-1.5 text-xs font-semibold active:bg-muted',
          i === current ? 'border-primary bg-primary/10 text-primary' : 'bg-card',
        )}
      >
        {m}
      </button>
    ))}
  </nav>
);

export default MonthJumpBar;
