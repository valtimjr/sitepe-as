import { supabase } from '@/integrations/supabase/client';
import { parseMembers, type ScheduleTeam, type TeamMember } from '@/types/scheduleTeam';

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

export const deleteScheduleTeam = async (id: string): Promise<void> => {
  const { error } = await supabase.from('schedule_teams').delete().eq('id', id);
  if (error) throw error;
};
