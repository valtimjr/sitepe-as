import React from 'react';
import { cn } from '@/lib/utils';
import type { RowChange } from './teamGrid';

export const CHANGE_SYMBOL = '↻';

export const changeTitle = (c: Pick<RowChange, 'from' | 'to'>) => `Troca de escala: ${c.from} → ${c.to}`;

/**
 * "↻" do dia da troca de escala. Na tela vem por CSS, para não entrar no texto da célula;
 * na exportação vem como texto, que a captura sempre desenha.
 */
const ChangeMark: React.FC<{ exportMode?: boolean; className?: string }> = ({ exportMode, className }) =>
  exportMode ? (
    <span className={cn('font-bold', className)}>{CHANGE_SYMBOL}</span>
  ) : (
    <span aria-hidden="true" data-mark={CHANGE_SYMBOL} className={cn('font-bold before:content-[attr(data-mark)]', className)} />
  );

export default ChangeMark;
