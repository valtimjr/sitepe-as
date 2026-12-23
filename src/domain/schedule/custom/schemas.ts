/**
 * Validação de tudo que vem do banco (jsonb) para as escalas personalizadas.
 * O projeto usa `strict: false`, então o `z.infer` marca todos os campos como opcionais.
 * Por isso as funções `parse*` devolvem o tipo do domínio depois da validação.
 */
import { z } from 'zod';
import { toOpDate } from '../types';
import { asGroupId, asShiftTypeId, type ShiftTypeId, type Slot, type VersionBody } from './types';
import { CYCLE_LIMITS, slotCount } from './cycle';

const TIME = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/);
const HEX = z.string().regex(/^#[0-9a-fA-F]{6}$/);
export const opDateSchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/)
  .transform(s => toOpDate(s));

export const shiftTypeIdSchema = z.string().min(1).transform(asShiftTypeId);
export const groupIdSchema = z.string().min(1).transform(asGroupId);
export const slotSchema = shiftTypeIdSchema.nullable();

export const cycleUnitSchema = z.enum(['day', 'week', 'month']);

export const shiftSnapshotSchema = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('work'), name: z.string(), code: z.string().max(3), color: HEX, entry: TIME, exit: TIME, lunchMinutes: z.number().int().min(0).max(720) }),
  z.object({ kind: z.literal('off'), name: z.string(), code: z.string().max(3), color: HEX }),
  z.object({ kind: z.literal('other'), name: z.string(), code: z.string().max(3), color: HEX, entry: TIME.nullish(), exit: TIME.nullish() }),
]);

const groupRuleSchema = z.union([
  z.object({ groupId: groupIdSchema, pattern: z.array(slotSchema) }),
  z.object({ groupId: groupIdSchema, offset: z.number().int().min(0) }),
]);

export const versionBodySchema = z
  .object({
    unit: cycleUnitSchema,
    length: z.number().int().min(1),
    anchor: opDateSchema,
    base: z.array(slotSchema),
    groups: z.array(groupRuleSchema).min(1),
    coverage: z.array(shiftTypeIdSchema),
    shifts: z.record(shiftSnapshotSchema),
  })
  .superRefine((b, ctx) => {
    if (b.length > CYCLE_LIMITS[b.unit]) ctx.addIssue({ code: z.ZodIssueCode.custom, message: 'Ciclo grande demais' });
    const n = slotCount(b.unit, b.length);
    const okLen = (s: readonly Slot[]) => s.length === n;
    if (!okLen(b.base)) ctx.addIssue({ code: z.ZodIssueCode.custom, message: 'Sequência base com tamanho errado' });
    for (const g of b.groups) if ('pattern' in g && !okLen(g.pattern)) ctx.addIssue({ code: z.ZodIssueCode.custom, message: 'Sequência do grupo com tamanho errado' });
    const used = [...b.base, ...b.groups.flatMap(g => ('pattern' in g ? g.pattern : []))].filter((s): s is ShiftTypeId => !!s);
    if (used.some(id => !b.shifts[id])) ctx.addIssue({ code: z.ZodIssueCode.custom, message: 'Horário sem snapshot' });
  });

/** Linha de `shift_types`. */
export interface ShiftTypeRow {
  id: ShiftTypeId;
  company: string;
  name: string;
  short_code: string;
  color: string;
  kind: 'work' | 'off' | 'other';
  entry_time: string | null;
  exit_time: string | null;
  lunch_minutes: number;
  archived_at: string | null;
}

export const shiftTypeRowSchema = z.object({
  id: shiftTypeIdSchema,
  company: z.string(),
  name: z.string(),
  short_code: z.string(),
  color: HEX,
  kind: z.enum(['work', 'off', 'other']),
  entry_time: z.string().nullable(),
  exit_time: z.string().nullable(),
  lunch_minutes: z.number(),
  archived_at: z.string().nullable(),
});

/** Valida o corpo de uma versão sem lançar erro. `null` = corpo inválido. */
export const parseVersionBody = (raw: unknown): VersionBody | null => {
  const r = versionBodySchema.safeParse(raw);
  return r.success ? (r.data as VersionBody) : null;
};

export const parseShiftTypeRow = (raw: unknown): ShiftTypeRow | null => {
  const r = shiftTypeRowSchema.safeParse(raw);
  if (!r.success) console.error('Horário inválido no banco:', r.error);
  return r.success ? (r.data as ShiftTypeRow) : null;
};
