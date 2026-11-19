import React from 'react';
import { Hourglass, Plus } from 'lucide-react';
import { Button } from '@/components/ui/button';

interface OsWaitingRowProps {
  start: string;
  end: string;
  durationMinutes: number;
  onRegister: () => void;
  /** Celular: faixa inteira tocável (44px) com "+ Registrar OS". */
  compact?: boolean;
}

const formatMinutes = (minutes: number) => {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  if (!h) return `${m} min`;
  return m ? `${h}h${String(m).padStart(2, '0')}` : `${h}h`;
};

/** Faixa verde de "Aguardando Serviço" entre as OS. */
const OsWaitingRow: React.FC<OsWaitingRowProps> = ({ start, end, durationMinutes, onRegister, compact }) => {
  if (compact) {
    return (
      <button
        type="button"
        className="flex h-11 w-full items-center gap-2 border border-dashed border-green-400 bg-green-50/70 dark:bg-green-950/20 px-3 text-left active:bg-green-100 dark:active:bg-green-950/40"
        onClick={onRegister}
        aria-label={`Aguardando Serviço ${start}–${end}: registrar OS neste horário`}
        data-testid="os-waiting-row"
        data-start={start}
        data-end={end}
      >
        <Hourglass className="h-4 w-4 shrink-0 text-green-600" />
        <span className="flex-1 min-w-0 truncate text-sm text-green-800 dark:text-green-300">
          <span className="font-semibold tabular-nums">
            {start}–{end}
          </span>
          {' · '}
          {formatMinutes(durationMinutes)} de espera
        </span>
        <span className="shrink-0 text-sm font-semibold text-green-700 dark:text-green-300">+ Registrar OS</span>
      </button>
    );
  }

  return (
    <div
      className="flex items-center gap-3 border border-dashed border-green-400 bg-green-50/70 dark:bg-green-950/20 pl-4 pr-2 py-1.5"
      data-testid="os-waiting-row"
    >
      <Hourglass className="h-4 w-4 shrink-0 text-green-600" />
      <span className="flex-1 min-w-0 truncate text-sm text-green-800 dark:text-green-300">
        <span className="font-semibold tabular-nums">
          {start}–{end}
        </span>
        {' · '}Aguardando Serviço · {formatMinutes(durationMinutes)}
      </span>
      <Button
        variant="ghost"
        size="sm"
        className="h-8 shrink-0 rounded-none text-green-700 hover:bg-green-100 hover:text-green-800 dark:text-green-300"
        onClick={onRegister}
      >
        <Plus className="h-4 w-4 mr-1" /> Registrar OS neste horário
      </Button>
    </div>
  );
};

export default OsWaitingRow;
