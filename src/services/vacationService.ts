import { supabase } from '@/integrations/supabase/client';
import { toOpDate, type OpDate } from '@/domain/schedule';
import type { Vacation } from '@/types/vacation';

const COLUMNS = 'id, person_id, user_id, starts_on, ends_on';

interface VacationRow {
  id: string;
  person_id: string;
  user_id: string | null;
  starts_on: string;
  ends_on: string;
}

const toVacation = (r: VacationRow): Vacation => ({
  id: r.id,
  personId: r.person_id,
  userId: r.user_id,
  startsOn: toOpDate(r.starts_on),
  endsOn: toOpDate(r.ends_on),
});

/** Erro do banco quando o período se sobrepõe a outro da mesma pessoa. */
export class VacationOverlapError extends Error {}

/** Férias das pessoas (são da pessoa, não da equipe). */
export const listVacations = async (personIds: readonly string[]): Promise<Vacation[]> => {
  if (!personIds.length) return [];
  const { data, error } = await supabase.from('vacations').select(COLUMNS).in('person_id', [...personIds]).order('starts_on');
  if (error) throw error;
  return ((data ?? []) as VacationRow[]).map(toVacation);
};

/** Férias do próprio usuário (a RLS só devolve as dele). */
export const listMyVacations = async (userId: string): Promise<Vacation[]> => {
  const { data, error } = await supabase.from('vacations').select(COLUMNS).eq('user_id', userId).order('starts_on');
  if (error) throw error;
  return ((data ?? []) as VacationRow[]).map(toVacation);
};

/** Cria (sem `id`) ou atualiza um período. */
export const saveVacation = async (
  company: string,
  v: { id?: string; personId: string; userId: string | null; startsOn: OpDate; endsOn: OpDate },
): Promise<Vacation> => {
  const values = { person_id: v.personId, user_id: v.userId, starts_on: v.startsOn, ends_on: v.endsOn };
  const query = v.id ? supabase.from('vacations').update(values).eq('id', v.id) : supabase.from('vacations').insert({ ...values, company });
  const { data, error } = await query.select(COLUMNS);
  if (error) {
    if (error.code === '23P01') throw new VacationOverlapError(error.message);
    throw error;
  }
  if (!data?.length) throw new Error('Este período de férias não existe mais.');
  return toVacation(data[0] as VacationRow);
};

export const deleteVacation = async (id: string): Promise<void> => {
  const { error } = await supabase.from('vacations').delete().eq('id', id);
  if (error) throw error;
};
