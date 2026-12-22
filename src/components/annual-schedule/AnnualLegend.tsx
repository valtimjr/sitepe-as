import React from 'react';
import { cn } from '@/lib/utils';
import { CELL_STYLE, type CellCode } from './dayInfo';

const Item: React.FC<{ code: CellCode | 'none'; letter?: string; label: string }> = ({ code, letter, label }) => (
  <span className="flex items-center gap-1.5">
    <span className={cn('flex h-5 w-5 items-center justify-center text-[10px] font-bold', CELL_STYLE[code], code === 'none' && 'border')}>{letter}</span>
    {label}
  </span>
);

/** Legenda das cores. Com `legacy`, mostra também os turnos da 6x1; com `changes`, a marca da troca de escala. */
const AnnualLegend: React.FC<{ legacy?: boolean; changes?: boolean; className?: string }> = ({ legacy, changes, className }) => (
  <div className={cn('flex flex-wrap items-center gap-x-4 gap-y-2 text-xs text-muted-foreground', className)} data-testid="escala-legend">
    <Item code="D" letter="D" label="Dia 07:00–19:00" />
    <Item code="N" letter="N" label="Noite 19:00–07:00" />
    <Item code="F" letter="F" label="Folga" />
    <Item code="V" letter="Fé" label="Férias" />
    <Item code="none" label="Sem escala" />
    {changes && (
      <span className="flex items-center gap-1.5">
        <span className="flex h-5 w-5 items-center justify-center border border-l-4 border-l-foreground text-[11px] font-bold">↻</span>
        Troca de escala
      </span>
    )}
    {legacy && (
      <span className="flex flex-wrap items-center gap-x-4 gap-y-2 border-l pl-4">
        <span className="font-semibold">6x1 (até 15/12/2026):</span>
        <Item code="D" letter="D" label="Dia" />
        <Item code="I" letter="I" label="Intermediário" />
        <Item code="N" letter="N" label="Noite" />
        <span>· toque no dia para ver o horário</span>
      </span>
    )}
  </div>
);

export default AnnualLegend;
