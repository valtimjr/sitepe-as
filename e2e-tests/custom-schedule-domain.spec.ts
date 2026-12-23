import { test, expect } from '@playwright/test';
import {
  addDays,
  asGroupId,
  asShiftTypeId,
  draftToBody,
  gapsInRange,
  resolveCustomDay,
  resolveShiftDay,
  shiftRowToDefinition,
  toOpDate,
  type CustomRotation,
  type EditorDraft,
  type ShiftTypeLike,
} from '../src/domain/schedule';

// Testes de funções puras das escalas personalizadas (sem navegador).
const T1 = asShiftTypeId('t1');
const T2 = asShiftTypeId('t2');
const F = asShiftTypeId('f');
const TYPES: ShiftTypeLike[] = [
  { id: T1, name: 'Turno 1', short_code: 'T1', color: '#2563eb', kind: 'work', entry_time: '07:00:00', exit_time: '15:00:00', lunch_minutes: 60 },
  { id: T2, name: 'Turno 2', short_code: 'T2', color: '#dc2626', kind: 'work', entry_time: '15:00:00', exit_time: '23:00:00', lunch_minutes: 60 },
  { id: F, name: 'Folga', short_code: 'F', color: '#9ca3af', kind: 'off', entry_time: null, exit_time: null, lunch_minutes: 0 },
];
const G1 = asGroupId('g1');
const G2 = asGroupId('g2');
const START = toOpDate('2027-01-04'); // segunda

const group = (id: typeof G1, name: string, offset: number) => ({ id, name, icon: 'Users', color: '#000000', offset, own: false, pattern: [] });

// 2x Turno 1, 2x Turno 2, 2x Folga; Grupo 2 defasado 3 dias
const DRAFT: EditorDraft = {
  name: 'Teste',
  description: '',
  icon: 'CalendarDays',
  unit: 'day',
  length: 6,
  anchor: START,
  groups: [group(G1, 'Grupo 1', 0), group(G2, 'Grupo 2', 3)],
  base: [T1, T1, T2, T2, F, F],
  coverage: [T1, T2],
};

const rotation = (body = draftToBody(DRAFT, TYPES)): CustomRotation => ({
  templateId: 'tpl' as CustomRotation['templateId'],
  name: 'Teste',
  icon: 'CalendarDays',
  archived: false,
  invalid: false,
  versions: [{ validFrom: START, body }],
  groups: [],
});

const codes = (g: typeof G1, n = 12, rot = rotation()) =>
  Array.from({ length: n }, (_, i) => {
    const d = resolveCustomDay(rot, g, addDays(START, i));
    return d.kind === 'none' ? '-' : (d.style?.code ?? '?');
  }).join(' ');

test('o grupo base segue a sequência e o ciclo se repete', () => {
  expect(codes(G1)).toBe('T1 T1 T2 T2 F F T1 T1 T2 T2 F F');
});

test('defasagem empurra a sequência do grupo', () => {
  expect(codes(G2)).toBe('T2 F F T1 T1 T2 T2 F F T1 T1 T2');
});

test('dia de trabalho traz horário e almoço do snapshot', () => {
  expect(resolveCustomDay(rotation(), G1, START)).toMatchObject({ kind: 'work', entry: '07:00', exit: '15:00', lunchMinutes: 60, turn: 'dia', label: 'Turno 1' });
  expect(resolveCustomDay(rotation(), G1, addDays(START, 4))).toMatchObject({ kind: 'off', label: 'Folga' });
});

test('antes da primeira versão não há escala', () => {
  expect(resolveCustomDay(rotation(), G1, addDays(START, -1)).kind).toBe('none');
});

test('nova versão vale só a partir da data dela', () => {
  const later = addDays(START, 6);
  const body2 = draftToBody({ ...DRAFT, anchor: later, base: [F, F, F, F, F, F] }, TYPES);
  const rot: CustomRotation = { ...rotation(), versions: [...rotation().versions, { validFrom: later, body: body2 }] };
  expect(codes(G1, 12, rot)).toBe('T1 T1 T2 T2 F F F F F F F F');
});

test('sequência própria substitui a defasagem', () => {
  const own = { ...group(G2, 'Grupo 2', 0), own: true, pattern: [F, F, F, F, F, T1] };
  const rot = rotation(draftToBody({ ...DRAFT, groups: [DRAFT.groups[0], own] }, TYPES));
  expect(codes(G2, 6, rot)).toBe('F F F F F T1');
});

test('cobertura aponta os dias sem Turno 1 ou Turno 2', () => {
  // Com 2 grupos falta T1 no 3º dia; com 4 grupos bem defasados todo dia tem os dois
  const gaps = gapsInRange(draftToBody(DRAFT, TYPES), START, 6);
  expect(gaps.length).toBeGreaterThan(0);
  const full = draftToBody({ ...DRAFT, groups: [...DRAFT.groups, group(asGroupId('g3'), 'Grupo 3', 1), group(asGroupId('g4'), 'Grupo 4', 4)] }, TYPES);
  expect(gapsInRange(full, START, 30)).toHaveLength(0);
});

test('linha custom:<grupo> de shifts vira escala personalizada', () => {
  const def = shiftRowToDefinition({ name: 'Teste · Grupo 1', ref_code: 900, schedule_key: `custom:${G1}`, rotation: rotation() });
  expect(def).toMatchObject({ type: 'custom', groupId: G1 });
  expect(resolveShiftDay(START, def)).toMatchObject({ kind: 'work', entry: '07:00' });
  // Sem rotação carregada: sem escala (não quebra)
  expect(resolveShiftDay(START, shiftRowToDefinition({ name: 'x', ref_code: 901, schedule_key: `custom:${G1}` })).kind).toBe('none');
});
