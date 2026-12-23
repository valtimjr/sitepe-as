import React from 'react';
import { CalendarDays } from 'lucide-react';
import { useIconRegistry } from '@/lib/listIconLoader';

/** Ícone do lucide pelo nome (o catálogo é carregado sob demanda). */
const LucideByName: React.FC<{ name: string; className?: string; style?: React.CSSProperties }> = ({ name, className, style }) => {
  const registry = useIconRegistry(true);
  const Icon = registry?.lucide[name] ?? CalendarDays;
  return <Icon className={className} style={style} aria-hidden="true" />;
};

export default LucideByName;
