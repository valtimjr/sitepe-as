import React from 'react';
import { Archive, ArchiveRestore, Pencil, PlusCircle, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Skeleton } from '@/components/ui/skeleton';
import ActionMenu from '@/components/admin/ActionMenu';
import { useCompany } from '@/context/CompanyContext';
import { invalidateShifts } from '@/hooks/useShiftAssignments';
import type { TemplateId } from '@/domain/schedule';
import { deleteTemplate, setTemplateStatus, type ScheduleTemplate, type TemplateStatus } from '@/services/scheduleTemplateService';
import { showError, showSuccess } from '@/utils/toast';
import LucideByName from '../LucideByName';
import { cycleText } from './steps/BasicsStep';

const STATUS_LABELS: Record<TemplateStatus, string> = { draft: 'Rascunho', published: 'Publicada', archived: 'Arquivada' };

interface Props {
  templates: ScheduleTemplate[] | null;
  people: ReadonlyMap<TemplateId, number>;
  onNew: () => void;
  onEdit: (t: ScheduleTemplate) => void;
  onChanged: () => void;
}

/** Escalas personalizadas da empresa. */
const TemplateList: React.FC<Props> = ({ templates, people, onNew, onEdit, onChanged }) => {
  const { company } = useCompany();

  const run = async (fn: () => Promise<void>, ok: string) => {
    try {
      await fn();
      invalidateShifts(company);
      showSuccess(ok);
      onChanged();
    } catch (e) {
      showError(e instanceof Error ? e.message : 'Não foi possível concluir.');
    }
  };

  return (
    <div className="space-y-3">
      <div className="flex items-center gap-2">
        <p className="flex-1 text-sm text-muted-foreground">Monte a escala uma vez; o calendário de cada funcionário é calculado a partir dela.</p>
        <Button onClick={onNew} className="gap-2" data-testid="new-template">
          <PlusCircle className="h-4 w-4" /> Nova escala
        </Button>
      </div>

      {!templates ? (
        <Skeleton className="h-40 w-full rounded-none" />
      ) : templates.length === 0 ? (
        <p className="border border-dashed p-6 text-center text-sm text-muted-foreground">Nenhuma escala ainda. Crie os horários e depois a primeira escala.</p>
      ) : (
        <ul className="divide-y border" data-testid="template-list">
          {templates.map(t => {
            const count = people.get(t.id) ?? 0;
            const published = t.versions.length > 0;
            return (
              <li key={t.id} className="flex items-center gap-3 px-3 py-2" data-testid="template-row">
                <LucideByName name={t.icon} className="h-6 w-6 shrink-0 text-primary" />
                <button type="button" className="min-w-0 flex-1 text-left" onClick={() => onEdit(t)}>
                  <p className="flex items-center gap-2 truncate text-sm font-semibold">
                    <span className="truncate">{t.name}</span>
                    <Badge variant={t.status === 'published' ? 'default' : 'outline'} className="shrink-0 rounded-none text-[10px]">
                      {STATUS_LABELS[t.status]}
                    </Badge>
                  </p>
                  <p className="truncate text-xs text-muted-foreground">
                    {[t.draft && cycleText(t.draft.unit, t.draft.length), `${t.groups.length} ${t.groups.length === 1 ? 'grupo' : 'grupos'}`, published && `${count} ${count === 1 ? 'pessoa' : 'pessoas'}`]
                      .filter(Boolean)
                      .join(' · ')}
                  </p>
                  <span className="mt-1 flex flex-wrap gap-1">
                    {t.groups.map(g => (
                      <span key={g.id} className="flex items-center gap-1 border px-1.5 text-[10px]">
                        <span className="h-2 w-2" style={{ backgroundColor: g.color }} />
                        {g.name}
                      </span>
                    ))}
                  </span>
                </button>
                <ActionMenu
                  title={t.name}
                  actions={[
                    { label: 'Editar', icon: Pencil, onSelect: () => onEdit(t) },
                    t.status === 'archived'
                      ? { label: 'Restaurar', icon: ArchiveRestore, onSelect: () => void run(() => setTemplateStatus(t.id, published ? 'published' : 'draft'), 'Escala restaurada.') }
                      : published && {
                          label: 'Arquivar',
                          icon: Archive,
                          onSelect: () => void run(() => setTemplateStatus(t.id, 'archived'), 'Escala arquivada.'),
                        },
                    !published && {
                      label: 'Excluir',
                      icon: Trash2,
                      destructive: true,
                      onSelect: () => void run(() => deleteTemplate(t.id), 'Escala excluída.'),
                      confirm: { title: `Excluir ${t.name}?`, description: 'O rascunho e os grupos serão apagados.' },
                    },
                  ]}
                />
              </li>
            );
          })}
        </ul>
      )}
      <p className="text-xs text-muted-foreground">
        Escalas arquivadas continuam valendo para quem já usa, mas não aparecem mais para escolher. Para colocar alguém num grupo, edite o turno do usuário em "Usuários".
      </p>
    </div>
  );
};

export default TemplateList;
