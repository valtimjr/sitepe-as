/** Rascunho do editor de escalas e conversão para o corpo publicado. */
import { z } from 'zod';
import { toOpDate, type OpDate } from '../types';
import { CYCLE_LIMITS, normalizeAnchor, slotCount } from './cycle';
import { cycleUnitSchema, groupIdSchema, shiftTypeIdSchema } from './schemas';
import type { CycleUnit, GroupId, GroupRule, ShiftSnapshot, ShiftTypeId, Slot, VersionBody } from './types';

export interface DraftGroup {
  id: GroupId;
  name: string;
  icon: string;
  color: string;
  offset: number;
  /** Sequência própria (desliga a defasagem). */
  own: boolean;
  pattern: Slot[];
}

export interface EditorDraft {
  name: string;
  description: string;
  icon: string;
  unit: CycleUnit;
  length: number;
  anchor: OpDate;
  groups: DraftGroup[];
  base: Slot[];
  coverage: ShiftTypeId[];
}

const slot = shiftTypeIdSchema.nullable();

export const editorDraftSchema = z.object({
  name: z.string(),
  description: z.string().default(''),
  icon: z.string().default('CalendarDays'),
  unit: cycleUnitSchema,
  length: z.number().int().min(1),
  anchor: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .transform(s => toOpDate(s)),
  groups: z.array(
    z.object({
      id: groupIdSchema,
      name: z.string(),
      icon: z.string().default('Users'),
      color: z.string().default('#2563eb'),
      offset: z.number().int().min(0).default(0),
      own: z.boolean().default(false),
      pattern: z.array(slot).default([]),
    }),
  ),
  base: z.array(slot),
  coverage: z.array(shiftTypeIdSchema).default([]),
});

/** Rascunho salvo no banco → `EditorDraft` (`null` se inválido). */
export const parseEditorDraft = (raw: unknown): EditorDraft | null => {
  const r = editorDraftSchema.safeParse(raw);
  return r.success ? normalizeDraft(r.data as EditorDraft) : null;
};

/** Ajusta uma sequência ao tamanho novo (corta ou completa com vazio). */
export const resizeSlots = (slots: readonly Slot[], n: number): Slot[] => Array.from({ length: n }, (_, i) => slots[i] ?? null);

/** Rascunho coerente: tamanho dentro do limite, sequências do tamanho certo e início normalizado. */
export const normalizeDraft = (d: EditorDraft): EditorDraft => {
  const length = Math.min(Math.max(1, Math.round(d.length) || 1), CYCLE_LIMITS[d.unit]);
  const n = slotCount(d.unit, length);
  return {
    ...d,
    length,
    anchor: normalizeAnchor(d.unit, d.anchor),
    base: resizeSlots(d.base, n),
    groups: d.groups.map(g => ({ ...g, offset: Math.max(0, Math.round(g.offset) || 0), pattern: resizeSlots(g.pattern, n) })),
  };
};

/** Regras dos grupos como ficam publicadas. */
export const draftRules = (d: EditorDraft): GroupRule[] =>
    // O Grupo 1 é sempre a sequência base
  d.groups.map((g, i) => (i === 0 ? { groupId: g.id, offset: 0 } : g.own ? { groupId: g.id, pattern: g.pattern } : { groupId: g.id, offset: g.offset }));

export interface ShiftTypeLike {
  id: ShiftTypeId;
  name: string;
  short_code: string;
  color: string;
  kind: 'work' | 'off' | 'other';
  entry_time: string | null;
  exit_time: string | null;
  lunch_minutes: number;
}

const hhmm = (t: string | null) => (t ? t.slice(0, 5) : null);

/** Horário da biblioteca → snapshot congelado. `null` se for de trabalho sem horário. */
export const toSnapshot = (t: ShiftTypeLike): ShiftSnapshot | null => {
  const base = { name: t.name, code: t.short_code, color: t.color };
  if (t.kind === 'work') {
    const entry = hhmm(t.entry_time);
    const exit = hhmm(t.exit_time);
    return entry && exit ? { kind: 'work', ...base, entry, exit, lunchMinutes: t.lunch_minutes } : null;
  }
  if (t.kind === 'off') return { kind: 'off', ...base };
  return { kind: 'other', ...base, entry: hhmm(t.entry_time), exit: hhmm(t.exit_time) };
};

/** Rascunho → corpo da versão (com os horários congelados). */
export const draftToBody = (draft: EditorDraft, shiftTypes: readonly ShiftTypeLike[]): VersionBody => {
  const d = normalizeDraft(draft);
  const rules = draftRules(d);
  const byId = new Map(shiftTypes.map(t => [t.id, t]));
  const used = new Set<ShiftTypeId>([...d.base, ...rules.flatMap(r => ('pattern' in r ? r.pattern : []))].filter((s): s is ShiftTypeId => !!s));
  const shifts: Record<string, ShiftSnapshot> = {};
  for (const id of used) {
    const t = byId.get(id);
    const snap = t && toSnapshot(t);
    if (snap) shifts[id] = snap;
  }
  // Células com horário apagado da biblioteca ficam vazias
  const clean = (s: readonly Slot[]) => s.map(x => (x && shifts[x] ? x : null));
  return {
    unit: d.unit,
    length: d.length,
    anchor: d.anchor,
    base: clean(d.base),
    groups: rules.map(r => ('pattern' in r ? { ...r, pattern: clean(r.pattern) } : r)),
    coverage: d.coverage.filter(id => byId.get(id)?.kind === 'work'),
    shifts,
  };
};

/** Nome do próximo grupo novo ("Grupo N"). */
export const nextGroupName = (groups: readonly { name: string }[]) => {
  let n = groups.length + 1;
  const names = new Set(groups.map(g => g.name));
  while (names.has(`Grupo ${n}`)) n++;
  return `Grupo ${n}`;
};
