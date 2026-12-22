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
import { buildScheduleRef, invalidateShiftAssignments } from '@/hooks/useShiftAssignments';
import { useScheduleTeams, useTeamAssignments } from '@/hooks/useScheduleTeams';
import { useVacations } from '@/hooks/useVacations';
import { supabase } from '@/integrations/supabase/client';
import { setGuestSchedules } from '@/services/scheduleTeamService';
import type { ShiftRow } from '@/services/shiftService';
import type { TeamMember } from '@/types/scheduleTeam';
import { showError, showSuccess } from '@/utils/toast';
import AnnualLegend from '../AnnualLegend';
import { exportPackedPdf, exportPages } from '../exportSchedule';
import TeamCalendar from './TeamCalendar';
import TeamDayDetail from './TeamDayDetail';
import TeamEditorSheet, { type GuestChangeSync } from './TeamEditorSheet';
import TeamExportDialog, { type ExportRequest } from './TeamExportDialog';
import TeamScheduleChangeDialog from './TeamScheduleChangeDialog';
import TeamTable from './TeamTable';
import TeamToolbar, { monthLabel, type TeamView } from './TeamToolbar';
import VacationDialog from './VacationDialog';
import { buildTeamMonth, dmy, joinNames, resolveMembers, uncoveredList, uncoveredText, type SchedulePick, type TeamMonth } from './teamGrid';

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

/** O que fica montado fora da tela para a captura. */
type ExportBlock =
  /** Página inteira: título, legenda e o mês. */
  | { type: 'page'; data: TeamMonth; view: TeamView }
  /** Topo de uma página do PDF em tabela. */
  | { type: 'header'; title: string; legacy: boolean }
  /** Um mês do PDF em tabela, sem o título da página. */
  | { type: 'month'; data: TeamMonth };

const capitalize = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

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
  const { data, error, reload, save, put, remove } = useScheduleTeams();
  const [prefs, setPrefs] = useState(readPrefs);
  const [{ year, month }, setMonth] = useState(thisMonth);
  const [selected, setSelected] = useState<OpDate | null>(null);
  const [editor, setEditor] = useState<'new' | 'edit' | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [exportOpen, setExportOpen] = useState(false);
  const [vacationsOpen, setVacationsOpen] = useState(false);
  const [changeOpen, setChangeOpen] = useState(false);
  const [changeFocus, setChangeFocus] = useState<string | null>(null);
  const [guestChange, setGuestChange] = useState<GuestChangeSync | null>(null);
  const [progress, setProgress] = useState<{ current: number; total: number } | null>(null);
  const [exportPage, setExportPage] = useState<ExportBlock | null>(null);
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

  const openChange = (focusId: string | null) => {
    setChangeFocus(focusId);
    setChangeOpen(true);
  };

  const onScheduleChange = async (date: OpDate, picks: Record<string, SchedulePick>) => {
    if (!team || !people) return;
    const guestPicks: Record<string, string> = {};
    const userPicks: Array<{ id: string; row: ShiftRow | null }> = [];
    for (const [id, pick] of Object.entries(picks)) {
      if ('scheduleKey' in pick) guestPicks[id] = pick.scheduleKey;
      else userPicks.push({ id, row: pick.row });
    }
    const names = people.filter(p => picks[p.id]).map(p => p.shortName);
    try {
      for (const { id, row } of userPicks) {
        const { error } = await supabase.rpc('admin_set_user_schedule', {
          p_user_id: id,
          p_ref_code: row?.ref_code == null ? null : Number(row.ref_code),
          p_valid_from: date,
        });
        if (error) throw error;
        invalidateShiftAssignments(id);
      }
      if (userPicks.length) assignments.reload();
      if (Object.keys(guestPicks).length) {
        put(await setGuestSchedules(team.id, date, guestPicks));
        setGuestChange({ validFrom: date, picks: guestPicks });
      }
      showSuccess(`Escala de ${joinNames(names)} trocada a partir de ${dmy(date)}`);
    } catch (err: any) {
      console.error('Erro ao trocar escala:', err);
      // O que já foi gravado aparece na tela
      if (userPicks.length) assignments.reload();
      showError('Não foi possível trocar a escala. ' + (err?.message ?? ''));
      throw err;
    }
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

  const onExport = async ({ months, label, fileLabel, kind }: ExportRequest) => {
    if (!people || !team) return;
    const grids = months.map(m => buildTeamMonth(people, m.year, m.month));
    const total = grids.length;
    const multi = total > 1;
    const title = `Escala da equipe ${team.name} · ${label}`;
    const fileTitle = `Escala da equipe ${team.name} · ${fileLabel}`;
    // Monta o bloco fora da tela e espera o navegador pintar o progresso antes da captura
    const mount = async (block: ExportBlock, current?: number) => {
      flushSync(() => {
        if (current) setProgress({ current, total });
        setExportPage(block);
      });
      await new Promise(r => setTimeout(r));
      return exportRef.current!;
    };
    setProgress({ current: 1, total });
    try {
      if (kind === 'pdf' && multi && prefs.view === 'table') {
        await exportPackedPdf(fileTitle, {
          count: total,
          renderBlock: i => mount({ type: 'month', data: grids[i] }, i + 1),
          headerKey: indices => (indices.some(i => grids[i].legacy) ? 'legacy' : 'plain'),
          renderHeader: key => mount({ type: 'header', title, legacy: key === 'legacy' }),
        });
      } else {
        // JPG com vários meses sai em tabela; o PDF no calendário fica com um mês por página
        const view: TeamView = multi && kind === 'jpg' ? 'table' : prefs.view;
        await exportPages(kind, fileTitle, total, i => mount({ type: 'page', data: grids[i], view }, i + 1));
      }
      setExportOpen(false);
    } catch (err) {
      console.error('Erro ao exportar escala da equipe:', err);
      showError('Não foi possível exportar a escala.');
    } finally {
      setExportPage(null);
      setProgress(null);
    }
  };

  const ExportView = exportPage?.type === 'page' && exportPage.view === 'table' ? TeamTable : TeamCalendar;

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
            onChangeSchedule={() => openChange(null)}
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
              <AnnualLegend legacy={grid.legacy} changes />
              {prefs.view === 'table' ? (
                <TeamTable data={grid} highlight={prefs.highlight} today={today} onSelectDay={setSelected} onSelectPerson={openChange} />
              ) : (
                <TeamCalendar data={grid} highlight={prefs.highlight} today={today} onSelectDay={setSelected} />
              )}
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

          {people && (
            <TeamScheduleChangeDialog
              open={changeOpen}
              onOpenChange={setChangeOpen}
              people={people}
              shifts={data.shifts}
              focusId={changeFocus}
              today={today}
              onSave={onScheduleChange}
            />
          )}

          <TeamExportDialog
            key={`${year}-${month}`}
            open={exportOpen}
            onOpenChange={setExportOpen}
            monthLabel={monthLabel(year, month)}
            year={year}
            month={month}
            view={prefs.view}
            progress={progress}
            onExport={onExport}
          />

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
              {exportPage.type === 'page' ? (
                <div ref={exportRef} className="w-[1600px] space-y-3 bg-white p-6 text-black">
                  <h2 className="font-heading text-xl font-extrabold">
                    Escala da equipe {team.name} · {monthLabel(exportPage.data.year, exportPage.data.month)}
                  </h2>
                  <AnnualLegend legacy={exportPage.data.legacy} changes />
                  {prefs.highlight && exportPage.data.uncovered > 0 && (
                    <p className="text-sm font-semibold">Sem cobertura: {uncoveredList(exportPage.data)}</p>
                  )}
                  <ExportView data={exportPage.data} highlight={prefs.highlight} exportMode />
                </div>
              ) : exportPage.type === 'header' ? (
                <div ref={exportRef} className="w-[1600px] space-y-3 bg-white px-6 pt-2 text-black">
                  <h2 className="font-heading text-xl font-extrabold">{exportPage.title}</h2>
                  <AnnualLegend legacy={exportPage.legacy} changes />
                </div>
              ) : (
                <div ref={exportRef} className="w-[1600px] space-y-2 bg-white px-6 text-black">
                  <h3 className="font-heading text-lg font-bold">{capitalize(monthLabel(exportPage.data.year, exportPage.data.month))}</h3>
                  {prefs.highlight && exportPage.data.uncovered > 0 && (
                    <p className="text-sm font-semibold">Sem cobertura: {uncoveredList(exportPage.data)}</p>
                  )}
                  <TeamTable data={exportPage.data} highlight={prefs.highlight} exportMode />
                </div>
              )}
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
          onChangeSchedule={people ? openChange : undefined}
          guestChange={guestChange}
        />
      )}
    </div>
  );
};

export default TeamSchedule;
