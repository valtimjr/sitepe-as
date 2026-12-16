import React, { useEffect, useRef, useState } from 'react';
import { ChevronDown, CopyPlus, MoreHorizontal, Pencil, PlusCircle, Trash2, Wrench, X } from 'lucide-react';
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
import { RelatedItemsPopover, useRelatedItems } from '@/components/ServiceOrderListDisplay';
import ServiceOrderPartPicker from '@/components/service-orders/ServiceOrderPartPicker';
import QuantityStepper from '@/components/service-orders/QuantityStepper';
import { mergeParts, type PickedPart } from '@/components/service-orders/mergeParts';
import { useCompany } from '@/context/CompanyContext';
import type { ServiceOrderData } from '@/types/supabase';
import { cn } from '@/lib/utils';
import OsLunchCard from '@/components/service-orders/OsLunchCard';

interface OsDesktopCardProps {
  os: ServiceOrderData;
  isSelected: boolean;
  onSelectChange: () => void;
  expanded: boolean;
  onExpandedChange: (expanded: boolean) => void;
  /** Contorno azul: em edição no painel ou destacado pela linha do tempo. */
  highlighted: boolean;
  /** A OS está aberta no painel: peças só para leitura. */
  editingInPanel: boolean;
  onEdit: () => void;
  onDuplicate: () => void;
  onDelete: () => void;
  onSave: (os: ServiceOrderData) => void;
}

const PartRow: React.FC<{
  part: PickedPart;
  company: string;
  readOnly: boolean;
  onQuantity: (qty: number) => void;
  onRemove: () => void;
}> = ({ part, company, readOnly, onQuantity, onRemove }) => {
  const related = useRelatedItems(part.codigo_peca, company);
  const [qty, setQty] = useState<number | ''>(part.quantidade);
  const timer = useRef<ReturnType<typeof setTimeout>>();
  const label = part.codigo_peca || part.descricao;

  useEffect(() => setQty(part.quantidade), [part.quantidade]);
  useEffect(() => () => clearTimeout(timer.current), []);

  const change = (v: number | '') => {
    setQty(v);
    clearTimeout(timer.current);
    if (v === '' || v <= 0) return;
    // Espera os cliques seguidos antes de gravar
    timer.current = setTimeout(() => onQuantity(v), 400);
  };

  return (
    <div className="flex items-center gap-3 py-2 pl-4 pr-2" data-testid="os-part-row">
      <div className="flex-1 min-w-0">
        <div className="flex items-baseline gap-2">
          <span className="text-sm font-semibold text-primary">{part.codigo_peca || 'S/ Cód'}</span>
          <RelatedItemsPopover items={related} />
        </div>
        <div className="text-xs uppercase text-muted-foreground truncate">{part.descricao || 'S/ Desc'}</div>
      </div>
      {readOnly ? (
        <span className="text-sm font-medium text-muted-foreground shrink-0">Qtd {part.quantidade}</span>
      ) : (
        <>
          <QuantityStepper
            size="sm"
            value={qty}
            onChange={change}
            error={qty === '' || qty <= 0}
            label={label}
            className="[&_button]:rounded-none [&_input]:rounded-none"
          />
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="h-9 w-9 shrink-0 rounded-none text-destructive hover:text-destructive"
            aria-label={`Remover ${label}`}
            onClick={onRemove}
          >
            <Trash2 className="h-4 w-4" />
          </Button>
        </>
      )}
    </div>
  );
};

/** Card largo de OS/percurso no computador. Clique abre as peças; editar fica no menu ⋯. */
const OsDesktopCard: React.FC<OsDesktopCardProps> = ({
  os,
  isSelected,
  onSelectChange,
  expanded,
  onExpandedChange,
  highlighted,
  editingInPanel,
  onEdit,
  onDuplicate,
  onDelete,
  onSave,
}) => {
  const { company } = useCompany();
  const [adding, setAdding] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [removeIndex, setRemoveIndex] = useState<number | null>(null);
  const isPercurso = !!os.is_percurso;
  const parts = os.parts || [];
  const partsCount = parts.length;
  const afLabel = os.af ? `AF: ${os.af}` : isPercurso ? 'Percurso sem AF' : 'AF: —';
  const removing = removeIndex !== null ? parts[removeIndex] : null;

  const updateParts = (next: PickedPart[]) => onSave({ ...os, parts: next });

  if (os.is_almoco) {
    return (
      <OsLunchCard
        os={os}
        variant="desktop"
        isSelected={isSelected}
        onSelectChange={onSelectChange}
        highlighted={highlighted}
        onEdit={onEdit}
        onDelete={onDelete}
      />
    );
  }

  return (
    <div
      className={cn(
        'flat-card relative flex scroll-mt-24',
        expanded ? 'transition-colors' : 'card-interactive',
        isSelected && 'bg-primary/5',
        highlighted && 'outline outline-2 outline-primary -outline-offset-1',
      )}
      data-testid="os-desktop-card"
      data-os-id={os.id}
      data-highlighted={highlighted ? 'true' : undefined}
    >
      <div className={cn('w-1 shrink-0', isPercurso ? 'bg-red-500' : 'bg-primary')} aria-hidden="true" />

      <div className="flex-1 min-w-0">
        <div className="flex items-center">
          <label className="h-14 w-11 shrink-0 flex items-center justify-center cursor-pointer">
            <Checkbox
              checked={isSelected}
              onCheckedChange={onSelectChange}
              aria-label={`Selecionar AF ${os.af}`}
              className={cn(
                'h-5 w-5 rounded-none',
                isPercurso
                  ? 'border-red-300 data-[state=checked]:bg-red-500 data-[state=checked]:border-red-500'
                  : 'border-primary/40',
              )}
            />
          </label>

          <button
            type="button"
            className="flex-1 min-w-0 flex items-center gap-4 py-2.5 pr-2 text-left disabled:cursor-default"
            onClick={() => onExpandedChange(!expanded)}
            disabled={isPercurso}
            aria-expanded={isPercurso ? undefined : expanded}
            data-testid="os-card-toggle"
          >
            <span className="w-[6.5rem] shrink-0 text-sm font-semibold tabular-nums text-muted-foreground">
              {os.hora_inicio || '--:--'}–{os.hora_final || '--:--'}
            </span>
            <span className="flex-1 min-w-0">
              {isPercurso ? (
                <span className="flex items-center gap-2 truncate">
                  <span className="font-bold text-red-600">{afLabel}</span>
                  <span className="text-[10px] bg-red-100 dark:bg-red-950/40 text-red-700 dark:text-red-400 font-extrabold px-1.5 py-0.5 border border-red-200 uppercase tracking-wide">
                    Percurso
                  </span>
                  <span className="text-sm text-red-600/80 font-medium truncate">Tempo de Deslocamento</span>
                </span>
              ) : (
                <>
                  <span className="block truncate font-bold text-primary">
                    {afLabel}
                    {os.os && <span className="font-semibold opacity-80"> · OS {os.os}</span>}
                  </span>
                  <span className="block truncate text-sm text-foreground/90">
                    {os.servico_executado || <span className="italic text-muted-foreground">Sem descrição</span>}
                    {os.agregado && os.numero_agregado && (
                      <span className="text-muted-foreground"> · Agregado {os.numero_agregado}</span>
                    )}
                  </span>
                </>
              )}
            </span>
            {!isPercurso && (
              <span className="shrink-0 inline-flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
                <Wrench className="h-3.5 w-3.5" />
                {partsCount === 0 ? 'Sem peças' : `${partsCount} ${partsCount === 1 ? 'peça' : 'peças'}`}
                <ChevronDown className={cn('h-4 w-4 transition-transform', expanded && 'rotate-180')} />
              </span>
            )}
          </button>

          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button
                variant="ghost"
                size="icon"
                className="h-10 w-10 mr-1 shrink-0 rounded-none text-muted-foreground"
                aria-label={`Opções da AF ${os.af || 'Percurso'}`}
                data-testid="os-card-menu"
              >
                <MoreHorizontal className="h-5 w-5" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-60 rounded-none" onCloseAutoFocus={(e) => e.preventDefault()}>
              <DropdownMenuItem onSelect={onEdit}>
                <Pencil className="h-4 w-4 mr-2" /> Editar OS
              </DropdownMenuItem>
              <DropdownMenuItem onSelect={onDuplicate} disabled={!os.hora_final}>
                <CopyPlus className="h-4 w-4 mr-2" /> Nova OS a partir de {os.hora_final || '--:--'}
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem className="text-red-600 focus:text-red-700" onSelect={() => setConfirmDelete(true)}>
                <Trash2 className="h-4 w-4 mr-2" /> Excluir
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>

        {expanded && !isPercurso && (
          <div className="border-t animate-in fade-in slide-in-from-top-1 duration-150" data-testid="os-card-details">
            {editingInPanel && (
              <p className="px-4 pt-2 text-xs font-semibold text-primary" data-testid="os-card-editing-note">
                Editando no painel
              </p>
            )}
            {partsCount > 0 && (
              <div className="divide-y divide-border/60">
                {parts.map((part, index) => (
                  <PartRow
                    key={`${part.codigo_peca}-${index}`}
                    part={part}
                    company={company}
                    readOnly={editingInPanel}
                    onQuantity={(qty) =>
                      updateParts(parts.map((p, i) => (i === index ? { ...p, quantidade: qty } : p)))
                    }
                    onRemove={() => setRemoveIndex(index)}
                  />
                ))}
              </div>
            )}
            {!editingInPanel && (
              <div className="border-t border-border/60 p-2">
                {adding ? (
                  <div className="border bg-muted/30 p-3 animate-in fade-in duration-150">
                    <div className="mb-3 flex items-center justify-between">
                      <span className="section-label">Nova peça</span>
                      <Button
                        variant="ghost"
                        size="icon"
                        className="h-7 w-7 rounded-none"
                        onClick={() => setAdding(false)}
                        aria-label="Fechar"
                      >
                        <X className="h-4 w-4" />
                      </Button>
                    </div>
                    <ServiceOrderPartPicker
                      onConfirm={(p) => {
                        updateParts(mergeParts(parts, [p]));
                        setAdding(false);
                      }}
                      onCancel={() => setAdding(false)}
                    />
                  </div>
                ) : (
                  <Button
                    variant="ghost"
                    className="h-9 w-full rounded-none text-primary"
                    onClick={() => setAdding(true)}
                  >
                    <PlusCircle className="h-4 w-4 mr-2" /> Adicionar peça
                  </Button>
                )}
              </div>
            )}
          </div>
        )}
      </div>

      <AlertDialog open={confirmDelete} onOpenChange={setConfirmDelete}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Excluir esta OS?</AlertDialogTitle>
            <AlertDialogDescription>
              Esta ação não pode ser desfeita. A Ordem de Serviço e todas as suas peças serão excluídas.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction onClick={onDelete} className="bg-red-600 hover:bg-red-700">
              Excluir
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog open={!!removing} onOpenChange={(open) => !open && setRemoveIndex(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Remover esta peça?</AlertDialogTitle>
            <AlertDialogDescription>
              "{removing?.codigo_peca || removing?.descricao}" será removida desta OS.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction
              className="bg-red-600 hover:bg-red-700"
              onClick={() => {
                if (removeIndex !== null) updateParts(parts.filter((_, i) => i !== removeIndex));
                setRemoveIndex(null);
              }}
            >
              Remover
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
};

export default OsDesktopCard;
