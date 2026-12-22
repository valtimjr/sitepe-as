import React, { useState } from 'react';
import { format } from 'date-fns';
import { ptBR } from 'date-fns/locale';
import { Check, ChevronDown, ChevronLeft, ChevronRight, FileDown, Palmtree, Pencil, Plus, Repeat, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';
import { ResponsivePopover, ResponsivePopoverContent, ResponsivePopoverTrigger } from '@/components/responsive/ResponsivePopover';
import { cn } from '@/lib/utils';
import type { ScheduleTeam } from '@/types/scheduleTeam';

export type TeamView = 'calendar' | 'table';

export const monthLabel = (year: number, month: number) => format(new Date(year, month, 1), 'MMMM yyyy', { locale: ptBR });

interface TeamToolbarProps {
  teams: ScheduleTeam[];
  team: ScheduleTeam;
  onTeamChange: (id: string) => void;
  onNew: () => void;
  onEdit: () => void;
  onDelete: () => void;
  year: number;
  month: number;
  /** Avança ou volta meses. */
  onMonthStep: (delta: number) => void;
  onToday: () => void;
  view: TeamView;
  onViewChange: (v: TeamView) => void;
  highlight: boolean;
  onHighlightChange: (on: boolean) => void;
  onExport: () => void;
  onVacations: () => void;
  onChangeSchedule: () => void;
  /** Escala ainda carregando: desativa Trocar escala, Exportar e Férias. */
  exportDisabled: boolean;
}

const TeamToolbar: React.FC<TeamToolbarProps> = props => {
  const { teams, team, year, month, view, highlight } = props;
  const [open, setOpen] = useState(false);

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <ResponsivePopover open={open} onOpenChange={setOpen}>
          <ResponsivePopoverTrigger>
            <Button variant="outline" className="min-w-0 flex-1 justify-between rounded-none sm:w-72 sm:flex-none" data-testid="team-select" aria-label={`Equipe: ${team.name}`}>
              <span className="truncate">{team.name}</span>
              <ChevronDown className="ml-2 h-4 w-4 shrink-0 opacity-60" />
            </Button>
          </ResponsivePopoverTrigger>
          <ResponsivePopoverContent title="Equipe" align="start" className="p-0" popoverClassName="w-72 rounded-none p-0">
            <div className="max-h-80 overflow-y-auto py-1" role="listbox" aria-label="Equipes">
              {teams.map(t => (
                <button
                  key={t.id}
                  type="button"
                  role="option"
                  aria-selected={t.id === team.id}
                  onClick={() => {
                    props.onTeamChange(t.id);
                    setOpen(false);
                  }}
                  className={cn('flex w-full items-center justify-between gap-2 px-3 py-2.5 text-left text-sm can-hover:hover:bg-muted', t.id === team.id && 'font-semibold text-primary')}
                >
                  <span className="truncate">{t.name}</span>
                  {t.id === team.id && <Check className="h-4 w-4 shrink-0" />}
                </button>
              ))}
            </div>
            <button
              type="button"
              onClick={() => {
                setOpen(false);
                props.onNew();
              }}
              className="flex w-full items-center gap-2 border-t px-3 py-3 text-left text-sm font-medium can-hover:hover:bg-muted"
            >
              <Plus className="h-4 w-4" /> Nova equipe
            </button>
          </ResponsivePopoverContent>
        </ResponsivePopover>
        <Button variant="outline" size="icon" className="rounded-none" onClick={props.onEdit} aria-label="Editar equipe">
          <Pencil className="h-4 w-4" />
        </Button>
        <Button variant="outline" size="icon" className="rounded-none text-destructive" onClick={props.onDelete} aria-label="Excluir equipe">
          <Trash2 className="h-4 w-4" />
        </Button>
        <div className="flex w-full gap-2 sm:ml-auto sm:w-auto">
          <Button
            variant="outline"
            className="flex-1 rounded-none sm:flex-none"
            onClick={props.onChangeSchedule}
            disabled={props.exportDisabled}
            aria-label="Trocar escala"
            data-testid="team-change-schedule"
          >
            {/* No celular o rótulo curto cabe ao lado de Férias e Exportar */}
            <Repeat className="mr-2 h-4 w-4" /> <span className="sm:hidden">Escala</span>
            <span className="hidden sm:inline">Trocar escala</span>
          </Button>
          <Button variant="outline" className="flex-1 rounded-none sm:flex-none" onClick={props.onVacations} disabled={props.exportDisabled} data-testid="team-vacations">
            <Palmtree className="mr-2 h-4 w-4" /> Férias
          </Button>
          <Button variant="outline" className="flex-1 rounded-none sm:flex-none" onClick={props.onExport} disabled={props.exportDisabled} data-testid="team-export">
            <FileDown className="mr-2 h-4 w-4" /> Exportar
          </Button>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-x-4 gap-y-3">
        <div className="flex items-center" role="group" aria-label="Mês">
          <Button variant="outline" size="icon" className="rounded-none" onClick={() => props.onMonthStep(-1)} aria-label="Mês anterior">
            <ChevronLeft className="h-4 w-4" />
          </Button>
          <span className="flex h-10 min-w-40 items-center justify-center border-y px-3 text-sm font-bold" data-testid="team-month" aria-live="polite">
            {monthLabel(year, month)}
          </span>
          <Button variant="outline" size="icon" className="rounded-none" onClick={() => props.onMonthStep(1)} aria-label="Próximo mês">
            <ChevronRight className="h-4 w-4" />
          </Button>
          <Button variant="ghost" className="ml-1 rounded-none px-3" onClick={props.onToday}>
            Hoje
          </Button>
        </div>
        <ToggleGroup type="single" variant="outline" value={view} onValueChange={v => v && props.onViewChange(v as TeamView)} aria-label="Visão">
          <ToggleGroupItem value="calendar" className="rounded-none">Calendário</ToggleGroupItem>
          <ToggleGroupItem value="table" className="rounded-none">Tabela</ToggleGroupItem>
        </ToggleGroup>
        <div className="flex items-center gap-2 sm:ml-auto">
          <Switch id="team-highlight" checked={highlight} onCheckedChange={props.onHighlightChange} />
          <Label htmlFor="team-highlight">Destacar dias sem cobertura</Label>
        </div>
      </div>
    </div>
  );
};

export default TeamToolbar;
