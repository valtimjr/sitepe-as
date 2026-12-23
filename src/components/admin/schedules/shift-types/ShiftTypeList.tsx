import React, { useState } from 'react';
import { Archive, ArchiveRestore, Pencil, PlusCircle, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { Badge } from '@/components/ui/badge';
import ActionMenu from '@/components/admin/ActionMenu';
import { deleteShiftType, setShiftTypeArchived, templatesUsingShiftType, type ScheduleTemplate, type ShiftType } from '@/services/scheduleTemplateService';
import { showError, showSuccess } from '@/utils/toast';
import ShiftChip from '../ShiftChip';
import ShiftTypeSheet, { KIND_LABELS } from './ShiftTypeSheet';

interface ShiftTypeListProps {
  shiftTypes: ShiftType[] | null;
  templates: readonly ScheduleTemplate[];
  onChanged: () => void;
  onSaved: (t: ShiftType) => void;
}

export const shiftTypeHours = (t: Pick<ShiftType, 'kind' | 'entry_time' | 'exit_time'>) =>
  t.kind !== 'off' && t.entry_time && t.exit_time ? `${t.entry_time.slice(0, 5)}–${t.exit_time.slice(0, 5)}` : null;

/** Biblioteca de horários da empresa. */
const ShiftTypeList: React.FC<ShiftTypeListProps> = ({ shiftTypes, templates, onChanged, onSaved }) => {
  const [editing, setEditing] = useState<ShiftType | null>(null);
  const [open, setOpen] = useState(false);

  const openSheet = (t: ShiftType | null) => {
    setEditing(t);
    setOpen(true);
  };

  const archive = async (t: ShiftType, archived: boolean) => {
    try {
      await setShiftTypeArchived(t.id, archived);
      showSuccess(archived ? 'Horário arquivado.' : 'Horário restaurado.');
      onChanged();
    } catch (e) {
      showError('Não foi possível arquivar: ' + (e instanceof Error ? e.message : ''));
    }
  };

  const remove = async (t: ShiftType) => {
    try {
      await deleteShiftType(t.id);
      showSuccess('Horário excluído.');
      onChanged();
    } catch (e) {
      showError('Não foi possível excluir: ' + (e instanceof Error ? e.message : ''));
    }
  };

  return (
    <div className="space-y-3">
      <div className="flex items-center gap-2">
        <p className="flex-1 text-sm text-muted-foreground">Turnos, folgas e outros horários usados nas escalas.</p>
        <Button onClick={() => openSheet(null)} className="gap-2" data-testid="new-shift-type">
          <PlusCircle className="h-4 w-4" /> Novo horário
        </Button>
      </div>

      {!shiftTypes ? (
        <Skeleton className="h-40 w-full rounded-none" />
      ) : shiftTypes.length === 0 ? (
        <p className="border border-dashed p-6 text-center text-sm text-muted-foreground">Nenhum horário ainda. Crie o primeiro, como "Turno 1 · 07:00 às 15:00".</p>
      ) : (
        <ul className="divide-y border" data-testid="shift-type-list">
          {shiftTypes.map(t => {
            const inUse = templatesUsingShiftType(templates, t.id).length > 0;
            const hours = shiftTypeHours(t);
            return (
              <li key={t.id} className="flex items-center gap-3 px-3 py-2" data-testid="shift-type-row">
                <ShiftChip code={t.short_code} color={t.color} className="h-8 min-w-8 text-xs" faded={!!t.archived_at} />
                <button type="button" className="min-w-0 flex-1 text-left" onClick={() => openSheet(t)}>
                  <p className="truncate text-sm font-semibold">
                    {t.name}
                    {t.archived_at && (
                      <Badge variant="outline" className="ml-2 rounded-none text-[10px]">
                        Arquivado
                      </Badge>
                    )}
                  </p>
                  <p className="truncate text-xs text-muted-foreground">
                    {[hours, KIND_LABELS[t.kind], t.kind === 'work' && t.lunch_minutes ? `Almoço ${t.lunch_minutes} min` : null].filter(Boolean).join(' · ')}
                  </p>
                </button>
                <ActionMenu
                  title={t.name}
                  actions={[
                    { label: 'Editar', icon: Pencil, onSelect: () => openSheet(t) },
                    t.archived_at
                      ? { label: 'Restaurar', icon: ArchiveRestore, onSelect: () => void archive(t, false) }
                      : inUse && { label: 'Arquivar', icon: Archive, onSelect: () => void archive(t, true) },
                    !inUse && {
                      label: 'Excluir',
                      icon: Trash2,
                      destructive: true,
                      onSelect: () => void remove(t),
                      confirm: { title: `Excluir ${t.name}?`, description: 'Nenhuma escala usa este horário.' },
                    },
                  ]}
                />
              </li>
            );
          })}
        </ul>
      )}

      <ShiftTypeSheet open={open} onOpenChange={setOpen} shiftType={editing} templates={templates} onSaved={onSaved} />
    </div>
  );
};

export default ShiftTypeList;
