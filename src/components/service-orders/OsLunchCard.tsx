import React, { useState } from 'react';
import { MoreHorizontal, Pencil, Trash2, UtensilsCrossed } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { formatLunch, spanMinutes } from '@/domain/schedule';
import type { ServiceOrderData } from '@/types/supabase';
import { cn } from '@/lib/utils';

interface OsLunchCardProps {
  os: ServiceOrderData;
  /** `mobile`: card do celular; `desktop`: card largo do computador. */
  variant: 'mobile' | 'desktop';
  isSelected?: boolean;
  onSelectChange?: (checked: boolean) => void;
  highlighted?: boolean;
  readOnly?: boolean;
  onEdit?: () => void;
  onDelete?: () => void;
}

/** Intervalo de almoço na lista do dia (âmbar, com o ícone de talheres). */
const OsLunchCard: React.FC<OsLunchCardProps> = ({ os, variant, isSelected, onSelectChange, highlighted, readOnly, onEdit, onDelete }) => {
  const [confirmDelete, setConfirmDelete] = useState(false);
  const minutes = spanMinutes(os.hora_inicio, os.hora_final);
  const desktop = variant === 'desktop';

  return (
    <div
      className={cn(
        'relative flex items-center overflow-hidden border bg-amber-50/40 dark:bg-amber-950/10 border-amber-200 dark:border-amber-900/40 scroll-mt-24',
        desktop ? 'flat-card card-interactive' : 'rounded-lg shadow-sm scroll-mt-48',
        highlighted && 'outline outline-2 outline-amber-500 -outline-offset-1',
      )}
      data-testid={desktop ? 'os-desktop-card' : 'os-card'}
      data-os-id={os.id}
      data-kind="almoco"
      data-highlighted={highlighted ? 'true' : undefined}
    >
      <div className={cn('absolute left-0 inset-y-0 bg-amber-500', desktop ? 'w-1' : 'w-1.5')} aria-hidden="true" />

      {onSelectChange ? (
        <label className={cn('shrink-0 flex items-center justify-center cursor-pointer', desktop ? 'h-14 w-11 ml-1' : 'h-11 w-11 ml-1.5')}>
          <Checkbox
            checked={!!isSelected}
            onCheckedChange={checked => onSelectChange(!!checked)}
            aria-label="Selecionar almoço"
            className="h-5 w-5 rounded-none border-amber-400 data-[state=checked]:bg-amber-500 data-[state=checked]:border-amber-500"
          />
        </label>
      ) : (
        <span className="w-4 shrink-0" />
      )}

      <button
        type="button"
        className="flex-1 min-w-0 flex items-center gap-3 py-2.5 pr-1 text-left disabled:cursor-default"
        onClick={onEdit}
        disabled={readOnly || !onEdit}
        aria-label={`Almoço ${os.hora_inicio}–${os.hora_final}`}
        data-testid="os-lunch-card"
      >
        <span className="icon-tile h-8 w-8 shrink-0 bg-amber-500/15 text-amber-600 dark:text-amber-400">
          <UtensilsCrossed className="h-4 w-4" />
        </span>
        <span className="flex-1 min-w-0">
          <span className="block font-bold text-amber-700 dark:text-amber-400">Almoço</span>
          <span className="block text-sm tabular-nums text-muted-foreground">
            {os.hora_inicio || '--:--'}–{os.hora_final || '--:--'}
          </span>
        </span>
        {minutes > 0 && (
          <span className="shrink-0 text-sm font-semibold tabular-nums text-amber-700 dark:text-amber-400">{formatLunch(minutes)}</span>
        )}
      </button>

      {!readOnly && (onEdit || onDelete) && (
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button
              variant="ghost"
              size="icon"
              className={cn('shrink-0 rounded-none text-muted-foreground', desktop ? 'h-10 w-10 mr-1' : 'h-11 w-11')}
              aria-label="Opções do almoço"
              data-testid="os-card-menu"
            >
              <MoreHorizontal className="h-5 w-5" />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-52 rounded-none" onCloseAutoFocus={e => e.preventDefault()}>
            {onEdit && (
              <DropdownMenuItem className={cn(!desktop && 'min-h-11')} onSelect={onEdit}>
                <Pencil className="h-4 w-4 mr-2" /> Editar almoço
              </DropdownMenuItem>
            )}
            {onDelete && (
              <>
                <DropdownMenuSeparator />
                <DropdownMenuItem className={cn('text-red-600 focus:text-red-700', !desktop && 'min-h-11')} onSelect={() => setConfirmDelete(true)}>
                  <Trash2 className="h-4 w-4 mr-2" /> Excluir
                </DropdownMenuItem>
              </>
            )}
          </DropdownMenuContent>
        </DropdownMenu>
      )}

      <AlertDialog open={confirmDelete} onOpenChange={setConfirmDelete}>
        <AlertDialogContent className="rounded-none">
          <AlertDialogHeader>
            <AlertDialogTitle>Excluir este almoço?</AlertDialogTitle>
            <AlertDialogDescription>O intervalo {os.hora_inicio}–{os.hora_final} será removido do dia.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction onClick={onDelete} className="bg-red-600 hover:bg-red-700">
              Excluir
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
};

export default OsLunchCard;
