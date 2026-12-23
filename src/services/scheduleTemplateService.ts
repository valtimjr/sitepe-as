/** Banco das escalas personalizadas: horários, escalas, grupos e versões publicadas. */
import { supabase } from '@/integrations/supabase/client';
import {
  asGroupId,
  asTemplateId,
  parseEditorDraft,
  parseShiftTypeRow,
  parseVersionBody,
  toOpDate,
  toSnapshot,
  type CustomRotation,
  type CustomVersion,
  type EditorDraft,
  type GroupId,
  type OpDate,
  type ShiftTypeId,
  type ShiftTypeRow,
  type TemplateId,
  type VersionBody,
} from '@/domain/schedule';

// ---------------------------------------------------------------------------
// Horários
// ---------------------------------------------------------------------------

const SHIFT_TYPE_COLUMNS = 'id, company, name, short_code, color, kind, entry_time, exit_time, lunch_minutes, archived_at';

export type ShiftType = ShiftTypeRow;

const parseShiftTypes = (rows: unknown[]): ShiftType[] => rows.map(parseShiftTypeRow).filter((r): r is ShiftType => !!r);

export const listShiftTypes = async (company: string): Promise<ShiftType[]> => {
  const { data, error } = await supabase.from('shift_types').select(SHIFT_TYPE_COLUMNS).eq('company', company).order('name');
  if (error) throw error;
  return parseShiftTypes(data ?? []);
};

export interface ShiftTypeInput {
  name: string;
  short_code: string;
  color: string;
  kind: 'work' | 'off' | 'other';
  entry_time: string | null;
  exit_time: string | null;
  lunch_minutes: number;
}

export const saveShiftType = async (company: string, input: ShiftTypeInput, id?: string): Promise<ShiftType> => {
  const values = { ...input, name: input.name.trim(), short_code: input.short_code.trim().toUpperCase(), updated_at: new Date().toISOString() };
  const query = id ? supabase.from('shift_types').update(values).eq('id', id) : supabase.from('shift_types').insert({ ...values, company });
  const { data, error } = await query.select(SHIFT_TYPE_COLUMNS);
  if (error) {
    if (error.code === '23505') throw new Error('Já existe um horário com esse nome.');
    throw error;
  }
  const [saved] = parseShiftTypes(data ?? []);
  if (!saved) throw new Error('Não foi possível salvar o horário.');
  return saved;
};

export const setShiftTypeArchived = async (id: string, archived: boolean) => {
  const { error } = await supabase
    .from('shift_types')
    .update({ archived_at: archived ? new Date().toISOString() : null })
    .eq('id', id);
  if (error) throw error;
};

export const deleteShiftType = async (id: string) => {
  const { error } = await supabase.from('shift_types').delete().eq('id', id);
  if (error) throw error;
};

// ---------------------------------------------------------------------------
// Escalas
// ---------------------------------------------------------------------------

export type TemplateStatus = 'draft' | 'published' | 'archived';

export interface TemplateGroupRow {
  id: GroupId;
  name: string;
  icon: string;
  color: string;
  sort: number;
}

export interface TemplateVersionRow {
  id: string;
  validFrom: OpDate;
  /** `null` = corpo inválido no banco. */
  body: VersionBody | null;
}

export interface ScheduleTemplate {
  id: TemplateId;
  name: string;
  description: string;
  icon: string;
  status: TemplateStatus;
  draft: EditorDraft | null;
  groups: TemplateGroupRow[];
  versions: TemplateVersionRow[];
  updatedAt: string;
}

const TEMPLATE_COLUMNS =
  'id, name, description, icon, status, draft, updated_at, schedule_template_groups(id, name, icon, color, sort), schedule_template_versions(id, valid_from, body)';

interface RawTemplate {
  id: string;
  name: string;
  description: string | null;
  icon: string | null;
  status: TemplateStatus;
  draft: unknown;
  updated_at: string;
  schedule_template_groups: Array<{ id: string; name: string; icon: string; color: string; sort: number }> | null;
  schedule_template_versions: Array<{ id: string; valid_from: string; body: unknown }> | null;
}

const toTemplate = (r: RawTemplate): ScheduleTemplate => {
  return {
    id: asTemplateId(r.id),
    name: r.name,
    description: r.description ?? '',
    icon: r.icon || 'CalendarDays',
    status: r.status,
    draft: parseEditorDraft(r.draft),
    groups: (r.schedule_template_groups ?? []).map(g => ({ ...g, id: asGroupId(g.id) })).sort((a, b) => a.sort - b.sort),
    versions: (r.schedule_template_versions ?? [])
      .map(v => ({ id: v.id, validFrom: toOpDate(v.valid_from), body: parseVersionBody(v.body) }))
      .sort((a, b) => a.validFrom.localeCompare(b.validFrom)),
    updatedAt: r.updated_at,
  };
};

export const listTemplates = async (company: string): Promise<ScheduleTemplate[]> => {
  const { data, error } = await supabase.from('schedule_templates').select(TEMPLATE_COLUMNS).eq('company', company).order('name');
  if (error) throw error;
  return ((data ?? []) as RawTemplate[]).map(toTemplate);
};

/** Escalas publicadas → rotações por grupo (para `fetchShifts`). */
export const rotationsByGroup = (templates: readonly ScheduleTemplate[]): Map<GroupId, CustomRotation> => {
  const out = new Map<GroupId, CustomRotation>();
  for (const t of templates) {
    const versions: CustomVersion[] = t.versions.flatMap(v => (v.body ? [{ validFrom: v.validFrom, body: v.body }] : []));
    if (!t.versions.length) continue;
    const rotation: CustomRotation = {
      templateId: t.id,
      name: t.name,
      icon: t.icon,
      archived: t.status === 'archived',
      invalid: versions.length !== t.versions.length,
      versions,
      groups: t.groups.map(g => ({ id: g.id, name: g.name, color: g.color, icon: g.icon })),
    };
    for (const g of t.groups) out.set(g.id, rotation);
  }
  return out;
};

/** Grava o rascunho e os grupos (cria a escala quando não há `id`). */
export const saveTemplateDraft = async (company: string, draft: EditorDraft, id?: TemplateId): Promise<TemplateId> => {
  const values = { name: draft.name.trim() || 'Nova escala', description: draft.description, icon: draft.icon, draft, updated_at: new Date().toISOString() };
  let templateId = id;
  if (templateId) {
    const { error } = await supabase.from('schedule_templates').update(values).eq('id', templateId);
    if (error) throw error;
  } else {
    const { data, error } = await supabase.from('schedule_templates').insert({ ...values, company, status: 'draft' }).select('id').single();
    if (error) throw error;
    templateId = asTemplateId(data.id);
  }

  const groups = draft.groups.map((g, i) => ({ id: g.id, template_id: templateId, name: g.name.trim() || `Grupo ${i + 1}`, icon: g.icon, color: g.color, sort: i }));
  if (groups.length) {
    const { error } = await supabase.from('schedule_template_groups').upsert(groups);
    if (error) throw error;
  }
  // Grupos removidos do rascunho: apaga só os que nunca foram publicados
  const { data: existing } = await supabase.from('schedule_template_groups').select('id').eq('template_id', templateId);
  const removed = (existing ?? []).map(r => r.id as string).filter(gid => !draft.groups.some(g => g.id === gid));
  if (removed.length) {
    const { data: used } = await supabase.from('shifts').select('schedule_key').in('schedule_key', removed.map(g => `custom:${g}`));
    const keep = new Set((used ?? []).map(u => String(u.schedule_key).slice(7)));
    const drop = removed.filter(g => !keep.has(g));
    if (drop.length) await supabase.from('schedule_template_groups').delete().in('id', drop);
  }
  return templateId;
};

export const setTemplateStatus = async (id: TemplateId, status: TemplateStatus) => {
  const { error } = await supabase.from('schedule_templates').update({ status, updated_at: new Date().toISOString() }).eq('id', id);
  if (error) throw error;
};

/** Exclui uma escala que nunca foi publicada (grupos saem em cascata). */
export const deleteTemplate = async (id: TemplateId) => {
  const { error } = await supabase.from('schedule_templates').delete().eq('id', id);
  if (error) throw error;
};

const PUBLISH_ERRORS: Record<string, string> = {
  valid_from_before_last_version: 'A data precisa ser igual ou depois da última versão publicada.',
  not_allowed: 'Só administradores e moderadores podem publicar escalas.',
  no_groups: 'A escala precisa de pelo menos um grupo.',
  unknown_group: 'Algum grupo não foi salvo. Tente de novo.',
};

export const publishTemplate = async (id: TemplateId, validFrom: OpDate, body: VersionBody) => {
  const { error } = await supabase.rpc('publish_schedule_template', { p_template_id: id, p_valid_from: validFrom, p_body: body });
  if (error) {
    const known = Object.keys(PUBLISH_ERRORS).find(k => error.message.includes(k));
    throw new Error(known ? PUBLISH_ERRORS[known] : error.message);
  }
};

/** Pessoas por escala: quantos usuários têm hoje algum grupo da escala. */
export const countPeopleByTemplate = async (company: string, templates: readonly ScheduleTemplate[]): Promise<Map<TemplateId, number>> => {
  const keys = templates.flatMap(t => t.groups.map(g => `custom:${g.id}`));
  const out = new Map<TemplateId, number>();
  if (!keys.length) return out;
  const { data: shifts } = await supabase.from('shifts').select('ref_code, schedule_key').eq('company', company).in('schedule_key', keys);
  const codes = (shifts ?? []).map(s => s.ref_code as number);
  if (!codes.length) return out;
  const { data: users } = await supabase.rpc('admin_list_users');
  const profiles = (users ?? []) as Array<{ shift_code: number | null }>;
  for (const t of templates) {
    const mine = new Set((shifts ?? []).filter(s => t.groups.some(g => `custom:${g.id}` === s.schedule_key)).map(s => s.ref_code));
    out.set(t.id, profiles.filter(p => mine.has(p.shift_code)).length);
  }
  return out;
};

/** O horário aparece em algum rascunho ou versão. */
export const templatesUsingShiftType = (templates: readonly ScheduleTemplate[], id: ShiftTypeId) =>
  templates.filter(
    t =>
      t.status !== 'archived' &&
      (t.draft?.base.includes(id) ||
        t.draft?.groups.some(g => g.pattern.includes(id)) ||
        t.versions.some(v => v.body && Object.prototype.hasOwnProperty.call(v.body.shifts, id))),
  );

/**
 * Horário editado com escalas publicadas: cria uma versão nova em cada uma a partir de `validFrom`,
 * com o snapshot atualizado. Os dias anteriores continuam com o horário antigo.
 */
export const propagateShiftTypeChange = async (templates: readonly ScheduleTemplate[], shiftType: ShiftType, validFrom: OpDate) => {
  const snap = toSnapshot(shiftType);
  for (const t of templates) {
    const last = [...t.versions].reverse().find(v => v.body);
    if (!last?.body || !Object.prototype.hasOwnProperty.call(last.body.shifts, shiftType.id)) continue;
    const shifts = { ...last.body.shifts };
    if (snap) shifts[shiftType.id] = snap;
    await publishTemplate(t.id, validFrom < last.validFrom ? last.validFrom : validFrom, { ...last.body, shifts });
  }
};
