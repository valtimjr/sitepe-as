import { useCallback, useEffect, useState } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { useCompany } from '@/context/CompanyContext';
import { fetchShifts, type AssignmentRow } from '@/hooks/useShiftAssignments';
import { deleteScheduleTeam, listScheduleTeams, saveScheduleTeam } from '@/services/scheduleTeamService';
import type { ShiftRow } from '@/services/shiftService';
import type { AdminUser, AttributeOption } from '@/components/admin/users/userTypes';
import type { ScheduleTeam, TeamMember } from '@/types/scheduleTeam';

interface TeamData {
  teams: ScheduleTeam[];
  users: AdminUser[];
  professions: AttributeOption[];
  shifts: ShiftRow[];
}

const sortTeams = (teams: ScheduleTeam[]) => [...teams].sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'));

/** Equipes salvas + usuários, profissões e turnos usados para montá-las (admin e moderador). */
export const useScheduleTeams = () => {
  const { company } = useCompany();
  const [data, setData] = useState<TeamData | null>(null);
  const [error, setError] = useState(false);
  const [tick, setTick] = useState(0);

  useEffect(() => {
    let cancelled = false;
    setError(false);
    const load = async () => {
      const [teams, users, professions, shifts] = await Promise.all([
        listScheduleTeams(company),
        supabase.rpc('admin_list_users'),
        supabase.from('professions').select('name, ref_code').eq('company', company).not('ref_code', 'is', null).order('name'),
        fetchShifts(company),
      ]);
      // Sem a lista de usuários, todos apareceriam como "removidos"
      if (users.error) throw users.error;
      if (!cancelled) setData({ teams, users: (users.data ?? []) as AdminUser[], professions: (professions.data ?? []) as AttributeOption[], shifts });
    };
    load().catch(err => {
      console.error('Erro ao carregar equipes:', err);
      if (!cancelled) setError(true);
    });
    return () => {
      cancelled = true;
    };
  }, [company, tick]);

  /** Coloca na lista a equipe já gravada no banco. */
  const put = useCallback((saved: ScheduleTeam) => {
    setData(d => d && { ...d, teams: sortTeams([...d.teams.filter(t => t.id !== saved.id), saved]) });
  }, []);

  const save = async (team: { id?: string; name: string; members: TeamMember[] }) => {
    const saved = await saveScheduleTeam(company, team);
    put(saved);
    return saved;
  };

  const remove = async (id: string) => {
    await deleteScheduleTeam(id);
    setData(d => d && { ...d, teams: d.teams.filter(t => t.id !== id) });
  };

  const reload = useCallback(() => setTick(t => t + 1), []);

  return { data, error, reload, save, put, remove };
};

/** Histórico de turnos de vários usuários numa consulta só. `rows` é `null` enquanto carrega. */
export const useTeamAssignments = (userIds: readonly string[]) => {
  const key = [...userIds].sort().join(',');
  const [state, setState] = useState<{ key: string; rows: AssignmentRow[] | null } | null>(null);
  const [tick, setTick] = useState(0);

  useEffect(() => {
    if (!key) return;
    let cancelled = false;
    supabase
      .from('shift_assignments')
      .select('id, user_id, shift_ref_code, valid_from, created_at, created_by')
      .in('user_id', key.split(','))
      .order('valid_from')
      .then(({ data, error }) => {
        if (cancelled) return;
        if (error) console.error('Erro ao carregar históricos da equipe:', error);
        setState({ key, rows: error ? null : ((data ?? []) as AssignmentRow[]) });
      });
    return () => {
      cancelled = true;
    };
  }, [key, tick]);

  const current = state?.key === key ? state : null;
  const reload = useCallback(() => {
    setState(null);
    setTick(t => t + 1);
  }, []);

  return { rows: key ? current?.rows ?? null : EMPTY, error: !!key && !!current && !current.rows, reload };
};

const EMPTY: AssignmentRow[] = [];
