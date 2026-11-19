import React, { useState } from 'react';
import { ClipboardList } from 'lucide-react';
import { cn } from '@/lib/utils';

interface OsPageIconProps {
  /** Classes da imagem (tamanho). */
  className?: string;
  /** Classes do ícone de reserva, se a imagem falhar. */
  fallbackClassName?: string;
}

/** Imagem da tela de OS (a mesma do atalho no Início), com o ícone de reserva. */
const OsPageIcon: React.FC<OsPageIconProps> = ({ className, fallbackClassName }) => {
  const [failed, setFailed] = useState(false);
  if (failed) return <ClipboardList className={cn('h-5 w-5 text-primary', fallbackClassName)} aria-hidden="true" />;
  return (
    <img
      src="/icons/tela_inicial/12.png"
      alt=""
      className={cn('object-contain', className)}
      onError={() => setFailed(true)}
      data-testid="os-page-icon"
    />
  );
};

export default OsPageIcon;
