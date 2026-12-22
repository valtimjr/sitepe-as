import { supabase } from '@/integrations/supabase/client';
import { parseMembers, withGuestChange, type ScheduleTeam, type TeamMember } from '@/types/scheduleTeam';

const COLUMNS = 'id, name, members';

const toTeam = (row: { id: string; name: string; members: unknown }): ScheduleTeam => ({
  id: row.id,
  name: row.name,
  members: parseMembers(row.members),
});

export const listScheduleTeams = async (company: string): Promise<ScheduleTeam[]> => {
  const { data, error } = await supabase.from('schedule_teams').select(COLUMNS).eq('company', company).order('name');
  if (error) throw error;
  return (data ?? []).map(toTeam);
};

/** Cria (sem `id`) ou atualiza a equipe. */
export const saveScheduleTeam = async (company: string, team: { id?: string; name: string; members: TeamMember[] }): Promise<ScheduleTeam> => {
  const values = { name: team.name.trim(), members: team.members };
  const query = team.id
    ? supabase.from('schedule_teams').update(values).eq('id', team.id)
    : supabase.from('schedule_teams').insert({ ...values, company });
  const { data, error } = await query.select(COLUMNS);
  if (error) throw error;
  if (!data?.length) throw new Error('Esta equipe não existe mais. Outra pessoa pode ter excluído.');
  return toTeam(data[0]);
};

/**
 * Troca o grupo de pessoas sem conta a partir de `validFrom` (a mesma data substitui).
 * Relê a equipe do banco antes de gravar para não apagar mudanças de outra pessoa.
 */
export const setGuestSchedules = async (teamId: string, validFrom: string, picks: Readonly<Record<string, string>>): Promise<ScheduleTeam> => {
  const { data, error } = await supabase.from('schedule_teams').select(COLUMNS).eq('id', teamId);
  if (error) throw error;
  const row = data?.find(r => r.id === teamId);
  if (!row) throw new Error('Esta equipe não existe mais. Outra pessoa pode ter excluído.');
  const team = toTeam(row);
  const members = team.members.map(m => (m.type === 'guest' && picks[m.id] ? withGuestChange(m, validFrom, picks[m.id]) : m));
  const { data: saved, error: saveError } = await supabase.from('schedule_teams').update({ members }).eq('id', teamId).select(COLUMNS);
  if (saveError) throw saveError;
  if (!saved?.length) throw new Error('Esta equipe não existe mais. Outra pessoa pode ter excluído.');
  return toTeam(saved[0]);
};

export const deleteScheduleTeam = async (id: string): Promise<void> => {
  const { error } = await supabase.from('schedule_teams').delete().eq('id', id);
  if (error) throw error;
};
