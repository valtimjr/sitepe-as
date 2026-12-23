/** Tipos das escalas personalizadas. Sem React nem Supabase. */
import type { OpDate } from '../types';

type Brand<T, B extends string> = T & { readonly __brand: B };

export type ShiftTypeId = Brand<string, 'ShiftTypeId'>;
export type TemplateId = Brand<string, 'TemplateId'>;
export type GroupId = Brand<string, 'GroupId'>;
export type VersionId = Brand<string, 'VersionId'>;

export const asShiftTypeId = (s: string) => s as ShiftTypeId;
export const asTemplateId = (s: string) => s as TemplateId;
export const asGroupId = (s: string) => s as GroupId;

export type CycleUnit = 'day' | 'week' | 'month';
export type ShiftKind = 'work' | 'off' | 'other';

/** Uma célula do ciclo: um horário ou vazio. */
export type Slot = ShiftTypeId | null;

/** Horário congelado na versão (o passado não muda se o horário for editado). */
export type ShiftSnapshot =
  | { kind: 'work'; name: string; code: string; color: string; entry: string; exit: string; lunchMinutes: number }
  | { kind: 'off'; name: string; code: string; color: string }
  | { kind: 'other'; name: string; code: string; color: string; entry?: string | null; exit?: string | null };

/** Regra de um grupo: segue a base com defasagem ou tem sequência própria. */
export type GroupRule = { groupId: GroupId; offset: number } | { groupId: GroupId; pattern: Slot[] };

export interface VersionBody {
  unit: CycleUnit;
  length: number;
  anchor: OpDate;
  base: Slot[];
  groups: GroupRule[];
  coverage: ShiftTypeId[];
  shifts: Record<string, ShiftSnapshot>;
}

export interface CustomVersion {
  validFrom: OpDate;
  body: VersionBody;
}

/** Escala publicada (todas as versões) + dados para mostrar. */
export interface CustomRotation {
  templateId: TemplateId;
  name: string;
  icon: string;
  archived: boolean;
  /** Alguma versão do banco não passou na validação. */
  invalid: boolean;
  versions: CustomVersion[];
  groups: Array<{ id: GroupId; name: string; color: string; icon: string }>;
}

/** Estilo do dia vindo de um horário personalizado. */
export interface DayStyle {
  shiftTypeId: ShiftTypeId;
  code: string;
  color: string;
  kind: ShiftKind;
}

export const assertNever = (x: never): never => {
  throw new Error(`Caso não tratado: ${JSON.stringify(x)}`);
};
