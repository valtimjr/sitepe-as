import React from 'react';
import { ChevronLeft, ChevronRight, MoreHorizontal } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { tap } from '@/lib/haptics';

interface Props {
  monthTitle: string;
  subtitle: string;
  isCurrentMonth: boolean;
  onPrev: () => void;
  onNext: () => void;
  onToday: () => void;
  onOpenActions: () => void;
}

/** Setas de mês, nome do mês (toque volta ao mês atual) e menu de ações. */
const MonthHeader: React.FC<Props> = ({ monthTitle, subtitle, isCurrentMonth, onPrev, onNext, onToday, onOpenActions }) => {
  const press = (fn: () => void) => () => {
    tap();
    fn();
  };

  return (
    <div>
      <div className="flex items-center gap-1">
        <Button variant="ghost" size="icon" className="h-11 w-11 shrink-0" onClick={press(onPrev)} aria-label="Mês anterior">
          <ChevronLeft className="h-5 w-5" />
        </Button>
        <button
          type="button"
          onClick={press(onToday)}
          className="h-11 min-w-0 flex-1 truncate rounded-md px-2 text-center text-lg font-bold capitalize active:bg-muted"
          aria-label={isCurrentMonth ? monthTitle : `${monthTitle}, voltar ao mês atual`}
          data-testid="timesheet-month-title"
        >
          {monthTitle}
        </button>
        <Button variant="ghost" size="icon" className="h-11 w-11 shrink-0" onClick={press(onNext)} aria-label="Próximo mês">
          <ChevronRight className="h-5 w-5" />
        </Button>
        <Button variant="outline" size="icon" className="h-11 w-11 shrink-0" onClick={press(onOpenActions)} aria-label="Mais ações" data-testid="timesheet-actions-button">
          <MoreHorizontal className="h-5 w-5" />
        </Button>
      </div>
      <p className="truncate px-1 text-center text-xs text-muted-foreground">{subtitle}</p>
    </div>
  );
};

export default MonthHeader;
