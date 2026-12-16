import { test, expect } from '@playwright/test';
import {
  FOUR_BY_TWO_KEYS,
  addDays,
  assignmentsFromCurrentShift,
  computeDayTimes,
  fourByTwoDayCode,
  fourByTwoPreview,
  lunchExcess,
  lunchUsedMinutes,
  resolveDaySchedule,
  suggestLunchEnd,
  toOpDate,
  type Assignment,
} from '../src/domain/schedule';
import { getShiftSchedule } from '../src/domain/schedule/legacy/sixByOne';

// Testes de funções puras (sem navegador).
const START = toOpDate('2026-12-16');
const codes = (key: string, n = 24) => fourByTwoPreview(key, START, n).map(d => d.code).join('');

// Sequências de referência da planilha do site Escala-Usina a partir de 16/12/2026.
test.describe('Escala 4x2 · 12 dias (Pessoa 1–4)', () => {
  test('tabela dos primeiros 24 dias de cada grupo', () => {
    expect(codes('4x2-12d-g1')).toBe('DDDDFFDDDDFFNNNNFFNNNNFF');
    expect(codes('4x2-12d-g2')).toBe('FFDDDDFFDDDDFFNNNNFFNNNN');
    expect(codes('4x2-12d-g3')).toBe('NNNNFFNNNNFFDDDDFFDDDDFF');
    expect(codes('4x2-12d-g4')).toBe('FFNNNNFFNNNNFFDDDDFFDDDD');
  });

  test('o ciclo se repete a cada 24 dias', () => {
    expect(fourByTwoPreview('4x2-12d-g1', addDays(START, 24), 24).map(d => d.code).join('')).toBe(codes('4x2-12d-g1'));
  });
});

test.describe('Escala 4x2 · semanal (Pessoa 1–3)', () => {
  test('tabela dos primeiros 24 dias de cada grupo', () => {
    expect(codes('4x2-sem-g1')).toBe('DDDDFFNNNNFFDDDDFFNNNNFF');
    expect(codes('4x2-sem-g2')).toBe('FFNNNNFFDDDDFFNNNNFFDDDD');
    expect(codes('4x2-sem-g3')).toBe('NNFFDDDDFFNNNNFFDDDDFFNN');
  });

  test('cobertura: todo dia há 1 no dia, 1 na noite e 1 de folga', () => {
    const keys = FOUR_BY_TWO_KEYS.filter(k => k.startsWith('4x2-sem-g'));
    expect(keys).toHaveLength(3);
    for (let i = 0; i < 120; i++) {
      const c = keys.map(k => fourByTwoDayCode(k, addDays(START, i))).sort().join('');
      expect(c).toBe('DFN');
    }
  });
});

test('4 grupos na de 12 dias e 3 na semanal; grupos antigos deixam de existir', () => {
  expect(FOUR_BY_TWO_KEYS).toEqual(['4x2-12d-g1', '4x2-12d-g2', '4x2-12d-g3', '4x2-12d-g4', '4x2-sem-g1', '4x2-sem-g2', '4x2-sem-g3']);
  expect(fourByTwoDayCode('4x2-12d-g5', START)).toBeNull();
  expect(fourByTwoDayCode('4x2-sem-g4', START)).toBeNull();
});

test('4x2 não vale antes do corte', () => {
  expect(fourByTwoDayCode('4x2-12d-g1', toOpDate('2026-12-15'))).toBeNull();
});

test.describe('Retrocompatibilidade 6x1', () => {
  const sixByOne = (turn: 'Turno A' | 'Turno B' | 'Turno C'): Assignment[] => assignmentsFromCurrentShift({ type: 'sixByOne', turn });

  test('datas antes do corte retornam o mesmo da 6x1 original', () => {
    const dates = ['2024-01-01', '2024-01-07', '2024-06-15', '2025-03-09', '2025-11-28', '2026-07-04', '2026-12-15'];
    for (const turn of ['Turno A', 'Turno B', 'Turno C'] as const) {
      for (const d of dates) {
        const legacy = getShiftSchedule(new Date(`${d}T00:00:00`), turn);
        const s = resolveDaySchedule(toOpDate(d), sixByOne(turn));
        if (legacy.status === 'Folga') expect(s.kind).toBe('off');
        else {
          expect(s).toMatchObject({ kind: 'work', entry: legacy.entry, exit: legacy.exit, label: legacy.shiftName });
        }
      }
    }
  });

  test('valores conhecidos da 6x1', () => {
    expect(resolveDaySchedule(toOpDate('2024-01-01'), sixByOne('Turno B'))).toMatchObject({ entry: '07:00', exit: '15:00' });
    expect(resolveDaySchedule(toOpDate('2024-01-01'), sixByOne('Turno A'))).toMatchObject({ entry: '23:00', exit: '07:00' });
    expect(resolveDaySchedule(toOpDate('2024-01-01'), sixByOne('Turno C'))).toMatchObject({ entry: '15:00', exit: '23:00' });
    expect(resolveDaySchedule(toOpDate('2024-01-07'), sixByOne('Turno B')).kind).toBe('off');
  });

  test('6x1 fica sem escala a partir de 16/12/2026', () => {
    expect(resolveDaySchedule(START, sixByOne('Turno A')).kind).toBe('none');
  });
});

test.describe('Histórico de turnos', () => {
  const history: Assignment[] = [
    { validFrom: toOpDate('2000-01-01'), shift: { type: 'sixByOne', turn: 'Turno B' } },
    { validFrom: START, shift: null },
    { validFrom: toOpDate('2026-12-18'), shift: { type: 'fourByTwo', key: '4x2-12d-g1' } },
    { validFrom: toOpDate('2027-01-05'), shift: { type: 'fixed', name: 'Dia(07:30)', entry: '07:30', exit: '17:00' } },
  ];

  test('cada troca vale a partir do dia da troca', () => {
    expect(resolveDaySchedule(toOpDate('2026-12-15'), history).kind).not.toBe('none');
    expect(resolveDaySchedule(START, history).kind).toBe('none');
    expect(resolveDaySchedule(toOpDate('2026-12-17'), history).kind).toBe('none');
    // Grupo 1 no dia 2 do ciclo = dia
    expect(resolveDaySchedule(toOpDate('2026-12-18'), history)).toMatchObject({ kind: 'work', turn: 'dia', entry: '07:00', exit: '19:00', lunchMinutes: 120 });
    // Grupo 1 no dia 12 do ciclo = noite
    expect(resolveDaySchedule(toOpDate('2026-12-28'), history)).toMatchObject({ kind: 'work', turn: 'noite', entry: '19:00', exit: '07:00' });
    expect(resolveDaySchedule(toOpDate('2027-01-05'), history)).toMatchObject({ kind: 'work', entry: '07:30', exit: '17:00', lunchMinutes: 84 });
  });
});

test.describe('Almoço', () => {
  test('sugere o Fim com o que falta (inteiro e fracionado)', () => {
    expect(suggestLunchEnd('11:00', 120, 0)).toBe('13:00');
    expect(suggestLunchEnd('15:00', 120, 60)).toBe('16:00');
    expect(suggestLunchEnd('11:30', 84, 0)).toBe('12:54');
    expect(suggestLunchEnd('23:30', 120, 0)).toBe('01:30');
    expect(suggestLunchEnd('12:00', 120, 120)).toBeNull();
  });

  test('soma o almoço do dia ignorando o item em edição e detecta excesso', () => {
    const items = [
      { id: 'a', hora_inicio: '11:00', hora_final: '12:00', is_almoco: true },
      { id: 'b', hora_inicio: '12:00', hora_final: '13:00' },
      { id: 'c', hora_inicio: '15:00', hora_final: '15:30', is_almoco: true },
    ];
    expect(lunchUsedMinutes(items)).toBe(90);
    expect(lunchUsedMinutes(items, 'c')).toBe(60);
    expect(lunchExcess(120, 90, 60)).toEqual({ total: 150, exceeds: true });
    expect(lunchExcess(120, 60, 60)).toEqual({ total: 120, exceeds: false });
  });

  test('Hora parada = Aguardando + Almoço, sem contar o almoço duas vezes', () => {
    const t = computeDayTimes(
      [
        { hora_inicio: '07:00', hora_final: '11:00' },
        { hora_inicio: '11:00', hora_final: '13:00', is_almoco: true },
        { hora_inicio: '14:00', hora_final: '19:00' },
      ],
      { entry: '07:00', exit: '19:00' },
    );
    expect(t.osMinutes).toBe(540);
    expect(t.lunchMinutes).toBe(120);
    expect(t.waitingMinutes).toBe(60);
    expect(t.idleMinutes).toBe(180);
    expect(t.totalMinutes).toBe(720);
    expect(t.waitingIntervals).toEqual([{ start: '13:00', end: '14:00', durationMinutes: 60 }]);
  });
});
