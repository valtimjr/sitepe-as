import React, { useMemo, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { AlertTriangle, CalendarDays, Info, Plus, Users } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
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
import { toOpDate, type OpDate } from '@/domain/schedule';
import { buildScheduleRef } from '@/hooks/useShiftAssignments';
import { useScheduleTeams, useTeamAssignments } from '@/hooks/useScheduleTeams';
import { useVacations } from '@/hooks/useVacations';
import type { TeamMember } from '@/types/scheduleTeam';
import { showError, showSuccess } from '@/utils/toast';
import AnnualLegend from '../AnnualLegend';
import { exportPages, type ExportKind } from '../exportSchedule';
import TeamCalendar from './TeamCalendar';
import TeamDayDetail from './TeamDayDetail';
import TeamEditorSheet from './TeamEditorSheet';
import TeamExportDialog, { type ExportPeriod } from './TeamExportDialog';
import TeamTable from './TeamTable';
import TeamToolbar, { monthLabel, type TeamView } from './TeamToolbar';
import VacationDialog from './VacationDialog';
import { buildTeamMonth, resolveMembers, uncoveredList, uncoveredText, type TeamMonth } from './teamGrid';

const STORAGE_KEY = 'autoboard_escala_equipe';

interface Prefs {
  teamId: string | null;
  view: TeamView;
  highlight: boolean;
}

const readPrefs = (): Prefs => {
  try {
    const p = JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}');
    return { teamId: typeof p.teamId === 'string' ? p.teamId : null, view: p.view === 'table' ? 'table' : 'calendar', highlight: p.highlight !== false };
  } catch {
    return { teamId: null, view: 'calendar', highlight: true };
  }
};

const thisMonth = () => {
  const d = new Date();
  return { year: d.getFullYear(), month: d.getMonth() };
};

const LoadError: React.FC<{ onRetry: () => void }> = ({ onRetry }) => (
  <div className="flat-card flex flex-col items-center gap-3 p-8 text-center text-sm text-muted-foreground" role="alert">
    <p>Não foi possível carregar a escala da equipe.</p>
    <Button variant="outline" onClick={onRetry}>
      Tentar de novo
    </Button>
  </div>
);

/** Escala da equipe: só para admin e moderador. */
const TeamSchedule: React.FC = () => {
  const { data, error, reload, save, remove } = useScheduleTeams();
  const [prefs, setPrefs] = useState(readPrefs);
  const [{ year, month }, setMonth] = useState(thisMonth);
  const [selected, setSelected] = useState<OpDate | null>(null);
  const [editor, setEditor] = useState<'new' | 'edit' | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [exportOpen, setExportOpen] = useState(false);
  const [vacationsOpen, setVacationsOpen] = useState(false);
  const [progress, setProgress] = useState<{ current: number; total: number } | null>(null);
  const [exportPage, setExportPage] = useState<{ data: TeamMonth; view: TeamView } | null>(null);
  const exportRef = useRef<HTMLDivElement>(null);
  const today = toOpDate(new Date());

  const team = data ? data.teams.find(t => t.id === prefs.teamId) ?? data.teams[0] ?? null : null;
  const userIds = useMemo(() => {
    const known = new Set(data?.users.map(u => u.id));
    return (team?.members ?? []).flatMap(m => (m.type === 'user' && known.has(m.userId) ? [m.userId] : []));
  }, [team, data?.users]);
  const assignments = useTeamAssignments(userIds);
  const personIds = useMemo(() => (team?.members ?? []).map(m => (m.type === 'user' ? m.userId : m.id)), [team]);
  const vacations = useVacations(personIds);

  const people = useMemo(() => {
    if (!data || !team || !assignments.rows || !vacations.list) return null;
    const rows = assignments.rows;
    return resolveMembers(team.members, data.users, u => buildScheduleRef(rows.filter(r => r.user_id === u.id), data.shifts, u.shift_code), vacations.list);
  }, [data, team, assignments.rows, vacations.list]);
  const grid = useMemo(() => people && buildTeamMonth(people, year, month), [people, year, month]);

  const changePrefs = (patch: Partial<Prefs>) => {
    const next = { ...prefs, ...patch };
    setPrefs(next);
    localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  };

  const stepMonth = (delta: number) => {
    const d = new Date(year, month + delta, 1);
    setMonth({ year: d.getFullYear(), month: d.getMonth() });
  };

  const onSave = async (values: { id?: string; name: string; members: TeamMember[] }) => {
    const saved = await save(values);
    changePrefs({ teamId: saved.id });
  };

  const onDelete = async () => {
    if (!team) return;
    try {
      await remove(team.id);
      showSuccess(`Equipe ${team.name} excluída.`);
    } catch (err) {
      console.error('Erro ao excluir equipe:', err);
      showError('Não foi possível excluir a equipe.');
    }
  };

  const onExport = async (period: ExportPeriod, kind: ExportKind) => {
    if (!people || !team) return;
    const months = period === 'year' ? Array.from({ length: 12 }, (_, i) => i) : [month];
    const view: TeamView = period === 'year' && kind === 'jpg' ? 'table' : prefs.view;
    const title = `Escala da equipe ${team.name} · ${period === 'year' ? year : monthLabel(year, month)}`;
    setProgress({ current: 1, total: months.length });
    try {
      await exportPages(kind, title, months.length, async i => {
        // Monta a página fora da tela e já atualiza o progresso
        flushSync(() => {
          setProgress({ current: i + 1, total: months.length });
          setExportPage({ data: buildTeamMonth(people, year, months[i]), view });
        });
        // Deixa o navegador pintar o progresso antes da captura
        await new Promise(r => setTimeout(r));
        return exportRef.current!;
      });
      setExportOpen(false);
    } catch (err) {
      console.error('Erro ao exportar escala da equipe:', err);
      showError('Não foi possível exportar a escala.');
    } finally {
      setExportPage(null);
      setProgress(null);
    }
  };

  const View = prefs.view === 'table' ? TeamTable : TeamCalendar;
  const ExportView = exportPage?.view === 'table' ? TeamTable : TeamCalendar;

  return (
    <div className="space-y-4" data-testid="team-schedule">
      <header className="flex items-center gap-3">
        <span className="icon-tile h-12 w-12">
          <CalendarDays className="h-6 w-6" />
        </span>
        <div>
          <h1 className="page-title">Escala Anual</h1>
          <p className="page-summary">Escala da equipe</p>
        </div>
      </header>

      {error ? (
        <LoadError onRetry={reload} />
      ) : !data ? (
        <Skeleton className="h-96 w-full rounded-none" data-testid="team-loading" />
      ) : !team ? (
        <div className="flat-card flex flex-col items-center gap-3 p-10 text-center" data-testid="team-empty">
          <Users className="h-8 w-8 text-muted-foreground" />
          <p className="font-semibold">Nenhuma equipe ainda</p>
          <p className="text-sm text-muted-foreground">Monte uma equipe para ver quem está de Dia, de Noite e de Folga.</p>
          <Button onClick={() => setEditor('new')}>
            <Plus className="mr-2 h-4 w-4" /> Criar equipe
          </Button>
        </div>
      ) : (
        <>
          <TeamToolbar
            teams={data.teams}
            team={team}
            onTeamChange={teamId => changePrefs({ teamId })}
            onNew={() => setEditor('new')}
            onEdit={() => setEditor('edit')}
            onDelete={() => setConfirmDelete(true)}
            year={year}
            month={month}
            onMonthStep={stepMonth}
            onToday={() => setMonth(thisMonth())}
            view={prefs.view}
            onViewChange={view => changePrefs({ view })}
            highlight={prefs.highlight}
            onHighlightChange={highlight => changePrefs({ highlight })}
            onExport={() => setExportOpen(true)}
            onVacations={() => setVacationsOpen(true)}
            exportDisabled={!grid}
          />

          {assignments.error || vacations.error ? (
            <LoadError
              onRetry={() => {
                if (assignments.error) assignments.reload();
                if (vacations.error) vacations.reload();
              }}
            />
          ) : !grid ? (
            <Skeleton className="h-96 w-full rounded-none" data-testid="team-loading" />
          ) : (
            <>
              {grid.withoutSchedule.length > 0 && (
                <p className="flex items-center gap-2 border bg-muted/40 px-3 py-2 text-xs text-muted-foreground" data-testid="team-without-schedule">
                  <Info className="h-4 w-4 shrink-0" /> Sem escala neste mês: {grid.withoutSchedule.map(p => p.shortName).join(', ')}
                </p>
              )}
              {prefs.highlight && grid.uncovered > 0 && (
                <p className="flex items-center gap-2 border border-amber-500 bg-amber-100 px-3 py-2 text-xs font-semibold text-amber-950" data-testid="team-uncovered">
                  <AlertTriangle className="h-4 w-4 shrink-0" /> {uncoveredText(grid.uncovered)}
                </p>
              )}
              <AnnualLegend legacy={grid.legacy} />
              <View data={grid} highlight={prefs.highlight} today={today} onSelectDay={setSelected} />
              <TeamDayDetail data={grid} date={selected} onClose={() => setSelected(null)} />
            </>
          )}

          {people && vacations.list && (
            <VacationDialog
              open={vacationsOpen}
              onOpenChange={setVacationsOpen}
              people={people}
              vacations={vacations.list}
              today={today}
              onChanged={vacations.reload}
            />
          )}

          <TeamExportDialog open={exportOpen} onOpenChange={setExportOpen} monthLabel={monthLabel(year, month)} year={year} progress={progress} onExport={onExport} />

          <AlertDialog open={confirmDelete} onOpenChange={setConfirmDelete}>
            <AlertDialogContent>
              <AlertDialogHeader>
                <AlertDialogTitle>Excluir a equipe {team.name}?</AlertDialogTitle>
                <AlertDialogDescription>Ela some para todos os admins e moderadores. A escala das pessoas não muda.</AlertDialogDescription>
              </AlertDialogHeader>
              <AlertDialogFooter>
                <AlertDialogCancel>Cancelar</AlertDialogCancel>
                <AlertDialogAction onClick={onDelete}>Excluir</AlertDialogAction>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>

          {exportPage && (
            <div className="pointer-events-none fixed left-[-10000px] top-0" aria-hidden="true">
              <div ref={exportRef} className="w-[1600px] space-y-3 bg-white p-6 text-black">
                <h2 className="font-heading text-xl font-extrabold">
                  Escala da equipe {team.name} · {monthLabel(exportPage.data.year, exportPage.data.month)}
                </h2>
                <AnnualLegend legacy={exportPage.data.legacy} />
                {prefs.highlight && exportPage.data.uncovered > 0 && (
                  <p className="text-sm font-semibold">Sem cobertura: {uncoveredList(exportPage.data)}</p>
                )}
                <ExportView data={exportPage.data} highlight={prefs.highlight} exportMode />
              </div>
            </div>
          )}
        </>
      )}

      {data && (
        <TeamEditorSheet
          open={!!editor}
          team={editor === 'edit' ? team : null}
          users={data.users}
          professions={data.professions}
          shifts={data.shifts}
          onSave={onSave}
          onClose={() => setEditor(null)}
        />
      )}
    </div>
  );
};

export default TeamSchedule;
