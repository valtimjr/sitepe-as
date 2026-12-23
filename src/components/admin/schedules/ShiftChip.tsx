import React from 'react';
import { textOn } from '@/domain/schedule';
import { cn } from '@/lib/utils';

interface ShiftChipProps {
  code: string;
  color: string;
  className?: string;
  /** Mais claro (grupo que segue a base com defasagem). */
  faded?: boolean;
}

/** Quadrado com a cor e a sigla do horário. O texto fica preto ou branco conforme o fundo. */
const ShiftChip: React.FC<ShiftChipProps> = ({ code, color, className, faded }) => (
  <span
    className={cn('inline-flex h-6 min-w-6 items-center justify-center px-1 text-[11px] font-bold leading-none', faded && 'opacity-50', className)}
    style={{ backgroundColor: color, color: textOn(color) }}
  >
    {code}
  </span>
);

export default ShiftChip;
