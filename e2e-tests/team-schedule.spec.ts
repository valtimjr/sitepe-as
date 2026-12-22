import { readFile } from 'node:fs/promises';
import { test, expect, type Page } from '@playwright/test';
import {
  applyChanges,
  bandRowsByDay,
  buildTeamMonth,
  changeSummary,
  coverageDiff,
  gapListText,
  guestKeyOn,
  resolveMembers,
  shortNames,
  uncoveredList,
} from '../src/components/annual-schedule/team/teamGrid';
import { monthsInRange, periodError, periodFileLabel, periodLabel, pickedMonths } from '../src/components/annual-schedule/team/teamExportPeriod';
import { toOpDate } from '../src/domain/schedule';
import { historyFromCurrentRow, type ScheduleRef } from '../src/services/shiftService';
import { parseMembers, type TeamMember } from '../src/types/scheduleTeam';
import type { Vacation } from '../src/types/vacation';

const guest = (name: string, scheduleKey: string): TeamMember => ({ type: 'guest', id: `g-${name}`, name, scheduleKey });
const DEC = [2026, 11] as const;
const JAN = [2027, 0] as const;
const noRef = () => historyFromCurrentRow(null);

// ---------- Funções puras (sem navegador) ----------

test.describe('Escala da equipe · lógica', () => {
  const full = {
    doze: [1, 2, 3, 4].map(g => guest(`P${g}`, `4x2-12d-g${g}`)),
    semanal: [1, 2, 3].map(g => guest(`S${g}`, `4x2-sem-g${g}`)),
  };

  test('todos os grupos juntos cobrem Dia e Noite, e cada pessoa fica em uma faixa por dia', () => {
    for (const members of Object.values(full)) {
      const people = resolveMembers(members, [], noRef);
      for (let m = 0; m < 12; m++) {
        const grid = buildTeamMonth(people, 2027, m);
        expect(grid.uncovered).toBe(0);
        for (const d of grid.days) expect(Object.values(d.bands).flat()).toHaveLength(members.length);
      }
    }
  });

  test('tirar um grupo gera os alertas nos dias certos, só a partir de 16/12/2026', () => {
    // Semanal sem o Grupo 3 (NNFFDDDDFFNN a partir de 16/12)
    const grid = buildTeamMonth(resolveMembers(full.semanal.slice(0, 2), [], noRef), ...DEC);
    expect(uncoveredList(grid)).toBe('16 (Noite), 17 (Noite), 20 (Dia), 21 (Dia), 22 (Dia), 23 (Dia), 26 (Noite), 27 (Noite), 28 (Noite), 29 (Noite)');
    expect(grid.uncovered).toBe(10);
  });

  test('troca de grupo no meio do mês muda a faixa na data; sem escala fica fora', () => {
    const row = (key: string) => ({ name: key, ref_code: 1, schedule_key: key });
    const refs: Record<string, ScheduleRef> = {
      troca: {
        kind: 'history',
        history: [
          { validFrom: toOpDate('2026-12-16'), row: row('4x2-12d-g1') },
          { validFrom: toOpDate('2026-12-18'), row: row('4x2-12d-g3') },
        ],
      },
      sem: noRef(),
    };
    const users = [
      { id: 'troca', first_name: 'Maria', last_name: 'Souza' },
      { id: 'sem', first_name: 'Ana', last_name: null },
    ];
    const members: TeamMember[] = [...users.map(u => ({ type: 'user' as const, userId: u.id })), { type: 'user', userId: 'sumiu' }];
    const grid = buildTeamMonth(resolveMembers(members, users, u => refs[u.id]), ...DEC);

    expect(grid.days[16].bands.D.map(p => p.shortName)).toEqual(['Maria']);
    expect(grid.days[17].bands.N.map(p => p.shortName)).toEqual(['Maria']);
    // Sem escala nunca entra em faixa, nem no padrão 07:00–17:00 de antes do corte
    for (const d of grid.days) expect(d.bands.none.map(p => p.name)).toEqual(expect.arrayContaining(['Ana', 'Usuário removido']));
    expect(grid.withoutSchedule.map(p => p.name)).toEqual(['Ana', 'Usuário removido']);
    expect(grid.days[16].gaps).toEqual(['N']);
  });

  test('nomes repetidos ganham sobrenome', () => {
    expect(shortNames(['Maria Souza', 'Maria Lima', 'Pedro Dias'])).toEqual(['Maria S.', 'Maria L.', 'Pedro']);
    expect(shortNames(['Maria Souza', 'maria Silva'])).toEqual(['Maria Souza', 'maria Silva']);
  });

  test('faixas alinhadas: os dias da mesma semana reservam as mesmas linhas', () => {
    const grid = buildTeamMonth(resolveMembers([...full.doze, ...full.semanal], [], noRef), ...JAN);
    const rows = bandRowsByDay(grid);
    // 03/01/2027 é domingo
    for (let i = 3; i < 9; i++) expect(rows[i]).toEqual(rows[2]);
    grid.days.forEach((d, i) => expect(rows[i].D).toBeGreaterThanOrEqual(d.bands.D.length));
  });

  test('férias tiram a pessoa da faixa, mas a cobertura segue a escala normal', () => {
    const members = full.semanal;
    const vacation: Vacation = { id: 'v1', personId: 'g-S1', userId: null, startsOn: toOpDate('2026-12-20'), endsOn: toOpDate('2026-12-22') };
    const without = buildTeamMonth(resolveMembers(members, [], noRef), ...DEC);
    const grid = buildTeamMonth(resolveMembers(members, [], noRef, [vacation]), ...DEC);
    for (const i of [19, 20, 21]) {
      expect(grid.days[i].bands.V.map(p => p.shortName)).toEqual(['S1']);
      for (const code of ['D', 'N', 'F'] as const) expect(grid.days[i].bands[code].map(p => p.shortName)).not.toContain('S1');
    }
    expect(grid.days[18].bands.V).toHaveLength(0);
    expect(grid.days[22].bands.V).toHaveLength(0);
    expect(grid.rows[0].cells[19]).toMatchObject({ code: 'V', label: 'Férias', hours: '20/12 a 22/12' });
    expect(grid.uncovered).toBe(without.uncovered);
    expect(grid.days.map(d => d.gaps)).toEqual(without.days.map(d => d.gaps));
  });

  test('períodos personalizados: intervalo, meses avulsos, rótulo e limite', () => {
    const range = monthsInRange({ year: 2026, month: 10 }, { year: 2027, month: 2 });
    expect(range).toEqual([
      { year: 2026, month: 10 },
      { year: 2026, month: 11 },
      { year: 2027, month: 0 },
      { year: 2027, month: 1 },
      { year: 2027, month: 2 },
    ]);
    expect(() => monthsInRange({ year: 2027, month: 2 }, { year: 2026, month: 10 })).toThrow('O fim não pode ser antes do início.');
    expect(periodLabel(range)).toBe('nov/2026 a mar/2027');

    const picked = pickedMonths(2026, [6, 0, 2]);
    expect(periodLabel(picked)).toBe('jan, mar, jul 2026');
    expect(periodFileLabel(picked)).toBe('jan, mar, jul 2026');
    expect(periodFileLabel([{ year: 2026, month: 0 }, { year: 2027, month: 5 }])).toBe('meses personalizados');

    expect(periodError(monthsInRange({ year: 2026, month: 0 }, { year: 2027, month: 11 }))).toBeNull();
    expect(periodError(monthsInRange({ year: 2026, month: 0 }, { year: 2028, month: 0 }))).toMatch(/no máximo 24 meses/);
    expect(periodError([])).not.toBeNull();
  });

  test('members inválidos do banco são ignorados', () => {
    const ok = guest('João', '4x2-sem-g2');
    expect(parseMembers([ok, { type: 'guest', id: 'x', name: 'X', scheduleKey: '4x2-12d-g9' }, null, { type: 'user' }])).toEqual([ok]);
    expect(parseMembers('x')).toEqual([]);
    // Trocas inválidas saem; as válidas ficam em ordem de data
    const changes = [
      { validFrom: '2027-03-01', scheduleKey: '4x2-12d-g2' },
      { validFrom: '01/02/2027', scheduleKey: '4x2-12d-g3' },
      { validFrom: '2027-02-01', scheduleKey: '4x2-12d-g9' },
      { validFrom: '2027-01-05', scheduleKey: '4x2-12d-g3' },
      null,
    ];
    expect(parseMembers([{ ...ok, changes }])).toEqual([
      {
        ...ok,
        changes: [
          { validFrom: '2027-01-05', scheduleKey: '4x2-12d-g3' },
          { validFrom: '2027-03-01', scheduleKey: '4x2-12d-g2' },
        ],
      },
    ]);
    expect(parseMembers([{ ...ok, changes: [{ validFrom: 'x', scheduleKey: 'y' }] }])).toEqual([ok]);
  });

  test('pessoa sem conta troca de grupo na data e o dia da troca fica marcado', () => {
    const member = { ...guest('Ana', '4x2-12d-g1'), changes: [{ validFrom: '2027-01-05', scheduleKey: '4x2-12d-g3' }] } as TeamMember;
    const [person] = resolveMembers([member], [], noRef);
    const g1 = resolveMembers([guest('Ana', '4x2-12d-g1')], [], noRef)[0];
    const g3 = resolveMembers([guest('Ana', '4x2-12d-g3')], [], noRef)[0];
    expect(guestKeyOn(person, toOpDate('2027-01-04'))).toBe('4x2-12d-g1');
    expect(guestKeyOn(person, toOpDate('2027-01-05'))).toBe('4x2-12d-g3');

    const grid = buildTeamMonth([person], ...JAN);
    const cells = (p: typeof person) => buildTeamMonth([p], ...JAN).rows[0].cells.map(c => c.code);
    expect(grid.rows[0].cells.map(c => c.code)).toEqual([...cells(g1).slice(0, 4), ...cells(g3).slice(4)]);
    expect(grid.rows[0].changes).toEqual([{ index: 4, from: '12 dias G1', to: '12 dias G3' }]);
    expect(grid.rows[0].scheduleLabel).toBe('12 dias G1 → 12 dias G3');
    expect(grid.days[4].changed.has(person.id)).toBe(true);
    expect(grid.days.filter(d => d.changed.size)).toHaveLength(1);

    // Troca no dia 1 também aparece; mês sem troca fica sem marca
    const feb = resolveMembers([{ ...guest('Ana', '4x2-12d-g1'), changes: [{ validFrom: '2027-02-01', scheduleKey: '4x2-12d-g2' }] } as TeamMember], [], noRef);
    expect(buildTeamMonth(feb, 2027, 1).rows[0].changes).toEqual([{ index: 0, from: '12 dias G1', to: '12 dias G2' }]);
    expect(buildTeamMonth(feb, 2027, 2).rows[0].changes).toEqual([]);
    // O início da 4x2 não conta como troca
    expect(buildTeamMonth(resolveMembers([guest('Ana', '4x2-12d-g1')], [], noRef), ...DEC).rows[0].changes).toEqual([]);
  });

  test('coverageDiff mostra os buracos que a troca cria e os que resolve', () => {
    const before = resolveMembers(full.doze, [], noRef);
    const from = toOpDate('2027-01-01');
    // P2 vai para o grupo do P1: os dias em que só o P2 cobria ficam vazios
    const after = applyChanges(before, from, { 'g-P2': { scheduleKey: '4x2-12d-g1' } });
    const expected = buildTeamMonth(after, ...JAN).days.flatMap(d => d.gaps.map(band => ({ date: d.date, band })));
    expect(expected.length).toBeGreaterThan(0);

    const diff = coverageDiff(before, after, from, 31);
    expect(diff).toEqual({ added: expected, resolved: [] });
    expect(coverageDiff(after, before, from, 31)).toEqual({ added: [], resolved: expected });

    const texts = changeSummary(1, from, diff);
    expect(texts.summary).toBe('1 troca a partir de 01/01/2027');
    expect(texts.added).toMatch(/^Vai ficar sem cobertura: \d{2}\/01 \((Dia|Noite)/);
    expect(texts.resolved).toBeNull();
    const many = Array.from({ length: 10 }, (_, i) => ({ date: toOpDate(`2027-01-${String(i + 1).padStart(2, '0')}`), band: 'N' as const }));
    expect(gapListText(many)).toBe('01/01 (Noite), 02/01 (Noite), 03/01 (Noite), 04/01 (Noite), 05/01 (Noite), 06/01 (Noite), 07/01 (Noite), 08/01 (Noite) +2 dias');
  });
});

// ---------- Página, com sessão e banco simulados ----------

const ME = 'e2e-moderador';
const baseUser = { avatar_url: null, suggest_parts: true, auto_fill_timesheet: false, badge_normalized: null, email: null, is_duplicate: false, role: 'user' };
const USERS = [
  { ...baseUser, id: ME, first_name: 'Moderador', last_name: 'Teste', role: 'moderator', badge: '1', profession_code: 1, shift_code: 11 },
  { ...baseUser, id: 'u-maria', first_name: 'Maria', last_name: 'Souza', badge: '100', profession_code: 2, shift_code: 11 },
  { ...baseUser, id: 'u-pedro', first_name: 'Pedro', last_name: 'Lima', badge: '200', profession_code: 2, shift_code: 13 },
];
const PROFESSIONS = [
  { name: 'Eletricista', ref_code: 2 },
  { name: 'Mecânico', ref_code: 1 },
];
const SHIFTS = [1, 2, 3, 4].map(g => ({ id: `s${g}`, name: `Escala 12 dias · Grupo ${g}`, ref_code: 10 + g, entry_time: null, exit_time: null, company: 'usina_vale', schedule_key: `4x2-12d-g${g}` }));
const ASSIGNMENTS = USERS.map(u => ({ id: `a-${u.id}`, user_id: u.id, shift_ref_code: u.shift_code, valid_from: '2026-12-16', created_at: '2026-12-16T00:00:00Z', created_by: null }));

interface TeamRecord {
  id: string;
  name: string;
  members: unknown[];
}
const ELETRICA: TeamRecord = {
  id: 't1',
  name: 'Elétrica',
  members: [{ type: 'user', userId: 'u-maria' }, { type: 'user', userId: 'u-pedro' }, guest('João', '4x2-sem-g2')],
};

interface VacationRecord {
  id: string;
  person_id: string;
  user_id: string | null;
  starts_on: string;
  ends_on: string;
}

async function setup(
  page: Page,
  { role = 'moderator', teams = [] as TeamRecord[], vacations = [] as VacationRecord[] }: { role?: 'moderator' | 'user' | null; teams?: TeamRecord[]; vacations?: VacationRecord[] } = {},
) {
  // Data fixa: 16/12/2026, início da 4x2
  await page.clock.setFixedTime(new Date('2026-12-16T12:00:00'));
  await page.addInitScript(
    ({ id, r }) => {
      localStorage.setItem('welcome_notice_accepted', 'true');
      localStorage.setItem('cookie_consent_given', 'true');
      if (!r) return;
      const user = { id, email: 'mod@e2e.test' };
      localStorage.setItem('autoboard_cached_session_v2', JSON.stringify({ access_token: 'e2e', user }));
      localStorage.setItem('autoboard_cached_user_v2', JSON.stringify(user));
      localStorage.setItem('autoboard_cached_profile_v2', JSON.stringify({ id, role: r, first_name: 'Moderador', shift_code: 11 }));
    },
    { id: ME, r: role },
  );
  const db = {
    teams: [...teams],
    requests: 0,
    vacations: [...vacations] as VacationRecord[],
    assignments: [...ASSIGNMENTS],
    scheduleCalls: [] as Array<{ p_user_id: string; p_ref_code: number | null; p_valid_from: string }>,
  };
  await page.route(/\/rest\/v1\/rpc\/admin_list_users/, route => route.fulfill({ json: USERS }));
  await page.route(/\/rest\/v1\/rpc\/admin_set_user_schedule/, route => {
    const body = route.request().postDataJSON();
    db.scheduleCalls.push(body);
    db.assignments = [
      ...db.assignments.filter(a => !(a.user_id === body.p_user_id && a.valid_from === body.p_valid_from)),
      { id: `a-${db.assignments.length}`, user_id: body.p_user_id, shift_ref_code: body.p_ref_code, valid_from: body.p_valid_from, created_at: '2026-12-16T12:00:00Z', created_by: ME },
    ].sort((a, b) => a.valid_from.localeCompare(b.valid_from));
    return route.fulfill({ status: 204, body: '' });
  });
  await page.route(/\/rest\/v1\/professions(\?|$)/, route => route.fulfill({ json: PROFESSIONS }));
  await page.route(/\/rest\/v1\/shifts(\?|$)/, route => route.fulfill({ json: SHIFTS }));
  await page.route(/\/rest\/v1\/profiles(\?|$)/, route => route.fulfill({ json: [] }));
  await page.route(/\/rest\/v1\/shift_assignments(\?|$)/, route => {
    const filter = new URL(route.request().url()).searchParams.get('user_id') ?? '';
    return route.fulfill({ json: db.assignments.filter(a => filter.includes(a.user_id)) });
  });
  await page.route(/\/rest\/v1\/vacations(\?|$)/, route => {
    const req = route.request();
    const id = new URL(req.url()).searchParams.get('id')?.replace('eq.', '');
    const overlaps = (v: VacationRecord) =>
      db.vacations.some(o => o.id !== v.id && o.person_id === v.person_id && o.starts_on <= v.ends_on && v.starts_on <= o.ends_on);
    if (req.method() === 'POST') {
      const created = { ...req.postDataJSON(), id: `v${db.vacations.length + 1}` };
      if (overlaps(created)) return route.fulfill({ status: 409, json: { code: '23P01', message: 'conflicting key value violates exclusion constraint' } });
      db.vacations.push(created);
      return route.fulfill({ status: 201, json: [created] });
    }
    if (req.method() === 'PATCH') {
      db.vacations = db.vacations.map(v => (v.id === id ? { ...v, ...req.postDataJSON() } : v));
      return route.fulfill({ json: db.vacations.filter(v => v.id === id) });
    }
    if (req.method() === 'DELETE') {
      db.vacations = db.vacations.filter(v => v.id !== id);
      return route.fulfill({ status: 204, body: '' });
    }
    return route.fulfill({ json: db.vacations });
  });
  await page.route(/\/rest\/v1\/schedule_teams(\?|$)/, route => {
    db.requests++;
    const req = route.request();
    const id = new URL(req.url()).searchParams.get('id')?.replace('eq.', '');
    if (req.method() === 'POST') {
      const created = { ...req.postDataJSON(), id: `t${db.teams.length + 1}` };
      db.teams.push(created);
      return route.fulfill({ status: 201, json: [created] });
    }
    if (req.method() === 'PATCH') {
      db.teams = db.teams.map(t => (t.id === id ? { ...t, ...req.postDataJSON() } : t));
      return route.fulfill({ json: db.teams.filter(t => t.id === id) });
    }
    if (req.method() === 'DELETE') {
      db.teams = db.teams.filter(t => t.id !== id);
      return route.fulfill({ status: 204, body: '' });
    }
    return route.fulfill({ json: db.teams });
  });
  return db;
}

const URL_TEAM = '/usina_vale/escala?modo=equipe';

test.describe('Escala da equipe · computador', () => {
  test.use({ viewport: { width: 1280, height: 900 } });

  test('moderador cria uma equipe com filtro por profissão e vê cada nome na faixa certa', async ({ page }) => {
    const db = await setup(page);
    await page.goto('/usina_vale/escala');
    await page.getByTestId('escala-mode').getByRole('radio', { name: 'Equipe' }).click();
    await expect(page).toHaveURL(/modo=equipe/);
    await expect(page.getByText('Nenhuma equipe ainda')).toBeVisible();
    await page.getByRole('button', { name: 'Criar equipe' }).click();

    const editor = page.getByTestId('team-editor');
    await expect(editor.getByRole('button', { name: 'Salvar' })).toBeDisabled();
    await editor.getByLabel('Nome da equipe').fill('Elétrica');
    await editor.getByRole('combobox', { name: 'Profissão' }).click();
    await page.getByRole('option', { name: 'Eletricista' }).click();
    await expect(editor.getByTestId('team-user-options').getByRole('checkbox')).toHaveCount(2);
    await editor.getByRole('checkbox', { name: 'Maria Souza' }).click();
    await editor.getByRole('checkbox', { name: 'Pedro Lima' }).click();
    await editor.getByLabel('Nome da pessoa sem conta').fill('João');
    await editor.getByRole('combobox', { name: 'Grupo' }).click();
    await page.getByRole('option', { name: 'Escala semanal · Grupo 2' }).click();
    await editor.getByRole('button', { name: 'Adicionar' }).click();
    await expect(editor.getByText('Na equipe (3)')).toBeVisible();
    await editor.getByRole('button', { name: 'Salvar' }).click();
    await expect(editor).toBeHidden();
    expect(db.teams[0]).toMatchObject({ name: 'Elétrica', company: 'usina_vale', members: [{ userId: 'u-maria' }, { userId: 'u-pedro' }, { name: 'João', scheduleKey: '4x2-sem-g2' }] });

    // 16/12: Maria (G1) de Dia, Pedro (G3) de Noite, João (semanal G2) de Folga
    const day = page.getByTestId('team-day-2026-12-16');
    await expect(day.getByTestId('band-D')).toContainText('Maria');
    await expect(day.getByTestId('band-N')).toContainText('Pedro');
    await expect(day.getByTestId('band-F')).toContainText('João');
    await expect(day).toHaveAttribute('aria-current', 'date');

    // 18/12: João entra na Noite, ninguém de folga → só 2 faixas
    const noOff = page.getByTestId('team-day-2026-12-18');
    await expect(noOff.getByTestId('band-N')).toContainText('João');
    await expect(noOff.getByTestId(/^band-/)).toHaveCount(2);

    await day.click();
    const detail = page.getByTestId('team-day-detail');
    await expect(detail.getByTestId('detail-D')).toContainText('Maria Souza');
    await expect(detail.getByTestId('detail-D')).toContainText('12 dias G1 · 07:00–19:00');
    await expect(detail.getByTestId('detail-F')).toContainText('Sem conta · Semanal G2');
  });

  test('destaque de cobertura liga e desliga, e a tabela bate com o calendário', async ({ page }) => {
    await setup(page, { teams: [ELETRICA] });
    await page.goto(URL_TEAM);

    // 20/12: Maria e Pedro de folga, João de Noite → Dia sem ninguém
    const band = page.getByTestId('team-day-2026-12-20').getByTestId('band-D');
    await expect(band).toContainText('Ninguém');
    await expect(page.getByTestId('team-uncovered')).toContainText(/\d+ dias sem cobertura neste mês/);
    // Antes da 4x2 não há alerta
    await expect(page.getByTestId('team-day-2026-12-10').getByTestId('band-D')).toContainText('—');

    const codes: Record<string, string[]> = {};
    for (const d of ['16', '18', '20', '28']) {
      const cell = page.getByTestId(`team-day-2026-12-${d}`);
      codes[d] = [];
      for (const name of ['Maria', 'Pedro', 'João']) {
        const code = (await cell.getByTestId(/^band-/).filter({ hasText: name }).getAttribute('data-testid'))!;
        codes[d].push(code.replace('band-', ''));
      }
    }

    await page.getByRole('radio', { name: 'Tabela' }).click();
    const rows = page.getByTestId('team-row');
    await expect(rows).toHaveCount(3);
    for (const [d, expected] of Object.entries(codes)) {
      for (let i = 0; i < 3; i++) await expect(rows.nth(i).getByTestId(`cell-2026-12-${d}`)).toHaveText(expected[i]);
    }
    await expect(page.getByTestId('team-col-2026-12-20')).toHaveAttribute('aria-label', '20/12. Sem ninguém no Dia');

    await page.getByLabel('Destacar dias sem cobertura').click();
    await expect(page.getByTestId('team-uncovered')).toHaveCount(0);
    await expect(page.getByTestId('team-col-2026-12-20')).toHaveAttribute('aria-label', '20/12');
    await page.getByRole('radio', { name: 'Calendário' }).click();
    await expect(band).toContainText('—');

    // Visão e destaque ficam lembrados
    await page.getByRole('radio', { name: 'Tabela' }).click();
    await page.reload();
    await expect(page.getByTestId('team-table')).toBeVisible();
  });

  test('edita, reordena e exclui', async ({ page }) => {
    const db = await setup(page, { teams: [ELETRICA] });
    await page.goto(URL_TEAM);
    const editor = page.getByTestId('team-editor');

    await page.getByRole('button', { name: 'Editar equipe' }).click();
    await editor.getByRole('button', { name: 'Subir Pedro Lima' }).click();
    await editor.getByRole('button', { name: 'Remover João' }).click();
    // Fechar com alterações pede confirmação
    await editor.getByRole('button', { name: 'Cancelar' }).click();
    await expect(page.getByText('Descartar alterações?')).toBeVisible();
    await page.getByRole('button', { name: 'Continuar editando' }).click();
    await editor.getByRole('button', { name: 'Salvar' }).click();
    await expect(editor).toBeHidden();
    expect(db.teams[0].members).toEqual([{ type: 'user', userId: 'u-pedro' }, { type: 'user', userId: 'u-maria' }]);

    await page.getByRole('radio', { name: 'Tabela' }).click();
    await expect(page.getByTestId('team-row').first()).toContainText('Pedro Lima');

    await page.getByRole('button', { name: 'Excluir equipe' }).click();
    await expect(page.getByText('Ela some para todos os admins e moderadores.')).toBeVisible();
    await page.getByRole('button', { name: 'Excluir', exact: true }).click();
    await expect(page.getByTestId('team-empty')).toBeVisible();
    expect(db.teams).toHaveLength(0);
  });

  test('marca, edita e exclui férias; a faixa Férias aparece e a cobertura não muda', async ({ page }) => {
    const db = await setup(page, { teams: [ELETRICA], vacations: [{ id: 'v0', person_id: 'g-João', user_id: null, starts_on: '2026-12-25', ends_on: '2026-12-31' }] });
    await page.goto(URL_TEAM);
    const uncovered = page.getByTestId('team-uncovered');
    await expect(uncovered).toBeVisible();
    const uncoveredBefore = await uncovered.textContent();
    // Férias já salvas aparecem ao abrir
    await expect(page.getByTestId('team-day-2026-12-26').getByTestId('band-V')).toContainText('João');

    await page.getByTestId('team-vacations').click();
    const dialog = page.getByTestId('vacation-dialog');
    await expect(dialog.getByTestId('vacation-item')).toHaveCount(1);
    await dialog.getByRole('combobox', { name: 'Pessoa' }).click();
    await page.getByRole('option', { name: 'Maria Souza' }).click();
    await dialog.getByLabel('Início').fill('2026-12-16');
    await dialog.getByLabel('Fim').fill('2026-12-15');
    await expect(dialog.getByTestId('vacation-error')).toHaveText('O fim não pode ser antes do início.');
    await expect(dialog.getByRole('button', { name: 'Salvar' })).toBeDisabled();
    await dialog.getByLabel('Fim').fill('2026-12-20');
    await expect(dialog.getByTestId('vacation-summary')).toHaveText('16/12 a 20/12 · 5 dias');
    await dialog.getByRole('button', { name: 'Salvar' }).click();
    await expect(page.getByText('Férias de Maria marcadas (16/12 a 20/12)')).toBeVisible();
    expect(db.vacations.at(-1)).toMatchObject({ person_id: 'u-maria', user_id: 'u-maria', starts_on: '2026-12-16', ends_on: '2026-12-20', company: 'usina_vale' });
    await expect(dialog.getByTestId('vacation-item')).toHaveCount(2);
    await expect(dialog.getByTestId('vacation-item').first()).toHaveText(/Maria · 16\/12 a 20\/12 \(5 dias\)/);

    // Sobreposição da mesma pessoa
    await dialog.getByRole('combobox', { name: 'Pessoa' }).click();
    await page.getByRole('option', { name: 'Maria Souza' }).click();
    await dialog.getByLabel('Início').fill('2026-12-20');
    await dialog.getByLabel('Fim').fill('2026-12-22');
    await expect(dialog.getByTestId('vacation-error')).toHaveText('Já existe férias de Maria entre 16/12 e 20/12.');
    await expect(dialog.getByRole('button', { name: 'Salvar' })).toBeDisabled();
    await page.keyboard.press('Escape');
    await expect(dialog).toBeHidden();

    // 16/12: Maria sai do Dia e vai para Férias; a cobertura continua igual
    const day = page.getByTestId('team-day-2026-12-16');
    await expect(day.getByTestId('band-V')).toContainText('Maria');
    await expect(day.getByTestId('band-D')).not.toContainText('Maria');
    await expect(page.getByTestId('team-day-2026-12-21').getByTestId('band-V')).toHaveCount(0);
    await expect(uncovered).toHaveText(uncoveredBefore!);
    await day.click();
    await expect(page.getByTestId('team-day-detail').getByTestId('detail-V')).toContainText('Maria SouzaFérias de 16/12 a 20/12');
    await page.keyboard.press('Escape');

    await page.getByRole('radio', { name: 'Tabela' }).click();
    await expect(page.getByTestId('team-row').first().getByTestId('cell-2026-12-16')).toHaveText('Fé');

    // Edita: termina em 17/12
    await page.getByTestId('team-vacations').click();
    await dialog.getByRole('button', { name: 'Editar férias de Maria' }).click();
    await expect(dialog.getByLabel('Início')).toHaveValue('2026-12-16');
    await dialog.getByLabel('Fim').fill('2026-12-17');
    await dialog.getByRole('button', { name: 'Salvar' }).click();
    await expect(page.getByText('Férias de Maria atualizadas (16/12 a 17/12)')).toBeVisible();
    expect(db.vacations.find(v => v.person_id === 'u-maria')).toMatchObject({ starts_on: '2026-12-16', ends_on: '2026-12-17' });

    // Exclui com confirmação
    await dialog.getByRole('button', { name: 'Excluir férias de Maria' }).click();
    await expect(page.getByText('Excluir estas férias?')).toBeVisible();
    await page.getByRole('button', { name: 'Excluir', exact: true }).click();
    await expect(dialog.getByTestId('vacation-item')).toHaveCount(1);
    expect(db.vacations.some(v => v.person_id === 'u-maria')).toBe(false);
    await page.keyboard.press('Escape');
    await expect(page.getByTestId('team-row').first().getByTestId('cell-2026-12-16')).toHaveText('D');
  });

  test('exporta o mês em JPG e o ano em PDF com 12 páginas', async ({ page }) => {
    test.setTimeout(120_000);
    await setup(page, { teams: [ELETRICA] });
    await page.goto(URL_TEAM);

    await page.getByTestId('team-export').click();
    const dialog = page.getByTestId('team-export-dialog');
    await dialog.getByRole('radio', { name: 'JPG' }).click();
    const jpg = page.waitForEvent('download');
    await dialog.getByTestId('team-export-confirm').click();
    expect((await jpg).suggestedFilename()).toBe('Escala_da_equipe_Eletrica_dezembro_2026.jpg');
    await expect(dialog).toBeHidden();

    await page.getByTestId('team-export').click();
    await dialog.getByRole('radio', { name: 'Ano inteiro (2026)' }).click();
    await dialog.getByRole('radio', { name: 'PDF' }).click();
    const pdf = page.waitForEvent('download', { timeout: 90_000 });
    await dialog.getByTestId('team-export-confirm').click();
    await expect(dialog.getByText(/Gerando \d+ de 12/)).toBeVisible();
    const file = await pdf;
    expect(file.suggestedFilename()).toBe('Escala_da_equipe_Eletrica_2026.pdf');
    const content = (await readFile(await file.path())).toString('latin1');
    expect(content.match(/\/Type\s*\/Page(?!s)/g)).toHaveLength(12);
  });

  test('na tabela, o PDF do ano agrupa vários meses por página', async ({ page }) => {
    test.setTimeout(120_000);
    await setup(page, { teams: [ELETRICA] });
    await page.goto(URL_TEAM);
    await page.getByRole('radio', { name: 'Tabela' }).click();

    await page.getByTestId('team-export').click();
    const dialog = page.getByTestId('team-export-dialog');
    await dialog.getByRole('radio', { name: 'Ano inteiro (2026)' }).click();
    await expect(dialog.getByTestId('team-export-help')).toHaveText('Os meses são agrupados para caber o máximo em cada página.');
    const pdf = page.waitForEvent('download', { timeout: 90_000 });
    await dialog.getByTestId('team-export-confirm').click();
    const file = await pdf;
    expect(file.suggestedFilename()).toBe('Escala_da_equipe_Eletrica_2026.pdf');
    const pages = (await readFile(await file.path())).toString('latin1').match(/\/Type\s*\/Page(?!s)/g) ?? [];
    expect(pages.length).toBeGreaterThanOrEqual(1);
    expect(pages.length).toBeLessThan(12);
  });

  test('período personalizado: validação, intervalo em PDF e meses avulsos em JPG', async ({ page }) => {
    test.setTimeout(120_000);
    await setup(page, { teams: [ELETRICA] });
    await page.goto(URL_TEAM);
    await page.getByRole('radio', { name: 'Tabela' }).click();

    await page.getByTestId('team-export').click();
    const dialog = page.getByTestId('team-export-dialog');
    const confirm = dialog.getByTestId('team-export-confirm');
    await dialog.getByRole('radio', { name: 'Personalizado' }).click();
    await expect(dialog.getByTestId('team-export-summary')).toHaveText('1 mês · dez/2026');

    // Intervalo invertido
    await dialog.getByLabel('Mês (De)').selectOption({ label: 'novembro' });
    await dialog.getByLabel('Ano (De)').selectOption('2027');
    await expect(dialog.getByTestId('team-export-error')).toHaveText('O fim não pode ser antes do início.');
    await expect(confirm).toBeDisabled();

    // nov/2026 a mar/2027
    await dialog.getByLabel('Ano (De)').selectOption('2026');
    await dialog.getByLabel('Mês (Até)').selectOption({ label: 'março' });
    await dialog.getByLabel('Ano (Até)').selectOption('2027');
    await expect(dialog.getByTestId('team-export-summary')).toHaveText('5 meses · nov/2026 a mar/2027');
    const pdf = page.waitForEvent('download', { timeout: 90_000 });
    await confirm.click();
    const file = await pdf;
    expect(file.suggestedFilename()).toBe('Escala_da_equipe_Eletrica_nov_2026_a_mar_2027.pdf');
    expect((await readFile(await file.path())).toString('latin1').match(/\/Type\s*\/Page(?!s)/g)?.length).toBeGreaterThanOrEqual(1);
    await expect(dialog).toBeHidden();

    // Meses avulsos: jan, mar e jul de 2026, em JPG
    await page.getByTestId('team-export').click();
    await dialog.getByRole('radio', { name: 'Meses avulsos' }).click();
    await expect(confirm).toBeDisabled();
    await dialog.getByRole('button', { name: 'Ano anterior' }).click();
    await expect(dialog.getByTestId('team-export-pick-year')).toHaveText('2025');
    await dialog.getByRole('button', { name: 'Próximo ano' }).click();
    for (const m of ['jan', 'mar', 'jul']) await dialog.getByRole('button', { name: m, exact: true }).click();
    await expect(dialog.getByTestId('team-export-summary')).toHaveText('3 meses · jan, mar, jul 2026');
    await dialog.getByRole('radio', { name: 'JPG' }).click();
    await expect(dialog.getByTestId('team-export-help')).toHaveText('Uma imagem longa com os meses em tabela.');
    const jpg = page.waitForEvent('download', { timeout: 90_000 });
    await confirm.click();
    expect((await jpg).suggestedFilename()).toBe('Escala_da_equipe_Eletrica_jan_mar_jul_2026.jpg');
  });

  test('troca a escala de João (sem conta) a partir de 20/12 e marca o dia na tabela', async ({ page }) => {
    const db = await setup(page, { teams: [ELETRICA] });
    await page.goto(URL_TEAM);
    await page.getByRole('radio', { name: 'Tabela' }).click();

    await page.getByTestId('team-change-schedule').click();
    const dialog = page.getByTestId('schedule-change-dialog');
    await expect(dialog.getByLabel('A partir de')).toHaveValue('2026-12-16');
    await expect(dialog.getByTestId('schedule-change-person')).toHaveCount(3);
    await expect(dialog.getByRole('button', { name: 'Salvar trocas' })).toBeDisabled();
    await dialog.getByLabel('A partir de').fill('2026-12-20');
    await dialog.getByRole('combobox', { name: 'Nova escala de João' }).click();
    await page.getByRole('option', { name: 'Semanal G1', exact: true }).click();
    await expect(dialog.getByTestId('schedule-change-summary')).toHaveText('1 troca a partir de 20/12/2026');
    await dialog.getByRole('button', { name: 'Salvar trocas' }).click();
    await expect(page.getByText('Escala de João trocada a partir de 20/12/2026')).toBeVisible();
    await expect(dialog).toBeHidden();
    expect(db.teams[0].members[2]).toMatchObject({ name: 'João', scheduleKey: '4x2-sem-g2', changes: [{ validFrom: '2026-12-20', scheduleKey: '4x2-sem-g1' }] });

    const expected = buildTeamMonth(
      resolveMembers([{ ...guest('João', '4x2-sem-g2'), changes: [{ validFrom: '2026-12-20', scheduleKey: '4x2-sem-g1' }] } as TeamMember], [], noRef),
      ...DEC,
    ).rows[0].cells.map(c => c.code);
    const row = page.getByTestId('team-row').nth(2);
    for (let d = 16; d <= 31; d++) await expect(row.getByTestId(`cell-2026-12-${d}`)).toHaveText(expected[d - 1] ?? '');
    await expect(row.getByTestId('cell-2026-12-20')).toHaveAttribute('data-change', 'true');
    await expect(row.getByTestId('cell-2026-12-20')).toHaveAttribute('title', /Troca de escala: Semanal G2 → Semanal G1/);
    await expect(row.getByTestId('cell-2026-12-19')).not.toHaveAttribute('data-change', 'true');
    await expect(row).toContainText('Semanal G2 → Semanal G1');
    await expect(page.getByTestId('escala-legend')).toContainText('Troca de escala');

    await page.getByRole('radio', { name: 'Calendário' }).click();
    await page.getByTestId('team-day-2026-12-20').click();
    await expect(page.getByTestId('team-day-detail').getByTestId('detail-change')).toHaveText('↻ Escala nova a partir de hoje: Semanal G1');
  });

  test('troca Maria e Pedro de uma vez e avisa os dias sem cobertura', async ({ page }) => {
    const db = await setup(page, { teams: [ELETRICA] });
    await page.goto(URL_TEAM);
    await page.getByRole('radio', { name: 'Tabela' }).click();

    await page.getByTestId('team-change-schedule').click();
    const dialog = page.getByTestId('schedule-change-dialog');
    await expect(dialog.getByTestId('schedule-change-person').first()).toContainText('hoje: 12 dias G1');
    // Pedro sem escala: a Noite fica sem ninguém em alguns dias, mas dá para salvar
    await dialog.getByRole('combobox', { name: 'Nova escala de Pedro Lima' }).click();
    await page.getByRole('option', { name: 'Sem escala' }).click();
    await expect(dialog.getByTestId('schedule-change-gaps')).toContainText('Vai ficar sem cobertura:');
    await expect(dialog.getByRole('button', { name: 'Salvar trocas' })).toBeEnabled();

    await dialog.getByLabel('A partir de').fill('2026-12-20');
    await dialog.getByRole('combobox', { name: 'Nova escala de Pedro Lima' }).click();
    await page.getByRole('option', { name: 'Escala 12 dias · Grupo 1' }).click();
    await dialog.getByRole('combobox', { name: 'Nova escala de Maria Souza' }).click();
    await page.getByRole('option', { name: 'Escala 12 dias · Grupo 3' }).click();
    await expect(dialog.getByTestId('schedule-change-summary')).toHaveText('2 trocas a partir de 20/12/2026');
    await dialog.getByRole('button', { name: 'Salvar trocas' }).click();
    await expect(page.getByText('Escala de Maria e Pedro trocada a partir de 20/12/2026')).toBeVisible();
    expect(db.scheduleCalls).toEqual([
      { p_user_id: 'u-maria', p_ref_code: 13, p_valid_from: '2026-12-20' },
      { p_user_id: 'u-pedro', p_ref_code: 11, p_valid_from: '2026-12-20' },
    ]);

    const maria = page.getByTestId('team-row').first();
    await expect(maria.getByTestId('cell-2026-12-20')).toHaveAttribute('data-change', 'true');
    await expect(maria).toContainText('12 dias G1 → 12 dias G3');
  });

  test('pelo nome na tabela a pessoa vem no topo; pelo editor também abre', async ({ page }) => {
    const db = await setup(page, { teams: [ELETRICA] });
    await page.goto(URL_TEAM);
    await page.getByRole('radio', { name: 'Tabela' }).click();
    const dialog = page.getByTestId('schedule-change-dialog');

    await page.getByRole('button', { name: 'Trocar escala de Pedro Lima' }).click();
    const first = dialog.getByTestId('schedule-change-person').first();
    await expect(first).toContainText('Pedro Lima');
    await expect(first).toHaveAttribute('data-focused', 'true');
    await expect(dialog.getByTestId('schedule-change-summary')).toHaveText('Nenhuma troca escolhida');
    await expect(dialog.getByRole('button', { name: 'Salvar trocas' })).toBeDisabled();
    await dialog.getByRole('button', { name: 'Cancelar' }).click();
    await expect(dialog).toBeHidden();

    // Pelo editor: a troca grava e o rascunho continua sem alterações pendentes
    await page.getByRole('button', { name: 'Editar equipe' }).click();
    const editor = page.getByTestId('team-editor');
    await editor.getByRole('button', { name: 'Trocar escala de João' }).click();
    await expect(dialog.getByTestId('schedule-change-person').first()).toContainText('João');
    await dialog.getByLabel('A partir de').fill('2026-12-20');
    await dialog.getByRole('combobox', { name: 'Nova escala de João' }).click();
    await page.getByRole('option', { name: 'Semanal G3', exact: true }).click();
    await dialog.getByRole('button', { name: 'Salvar trocas' }).click();
    await expect(page.getByText('Escala de João trocada a partir de 20/12/2026')).toBeVisible();
    await expect(dialog).toBeHidden();
    expect(db.teams[0].members[2]).toMatchObject({ changes: [{ validFrom: '2026-12-20', scheduleKey: '4x2-sem-g3' }] });
    await expect(editor).toBeVisible();
    await expect(editor.getByRole('button', { name: 'Salvar' })).toBeDisabled();
  });

  for (const role of ['user', null] as const) {
    test(`${role ? 'usuário comum' : 'visitante'} não vê o modo Equipe nem pelo link`, async ({ page }) => {
      const db = await setup(page, { role, teams: [ELETRICA] });
      await page.goto(URL_TEAM);
      await expect(page.getByTestId('escala-month')).toHaveCount(12);
      await expect(page.getByTestId('escala-mode')).toHaveCount(0);
      await expect(page.getByTestId('team-schedule')).toHaveCount(0);
      expect(db.requests).toBe(0);
    });
  }
});

test.describe('Escala da equipe · celular', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });

  test('nomes nas faixas e só o calendário rola para o lado', async ({ page }) => {
    await setup(page, { teams: [ELETRICA] });
    await page.goto(URL_TEAM);

    // Abre rolado até hoje (quarta-feira)
    const today = page.getByTestId('team-day-2026-12-16');
    await expect(today.getByText('Maria')).toBeVisible();
    const calendar = page.getByTestId('team-calendar');
    expect(await calendar.evaluate(el => el.scrollLeft)).toBeGreaterThan(0);
    const box = (await today.boundingBox())!;
    expect(box.x).toBeGreaterThanOrEqual(0);
    expect(box.x + box.width).toBeLessThanOrEqual(390);

    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(overflow).toBeLessThanOrEqual(0);

    // Sem folga, Dia e Noite dividem o quadrado igualmente, sem sobrar faixa em branco
    const noOff = page.getByTestId('team-day-2026-12-18');
    const cell = (await noOff.boundingBox())!;
    const dia = (await noOff.getByTestId('band-D').boundingBox())!;
    const noite = (await noOff.getByTestId('band-N').boundingBox())!;
    expect(Math.abs(dia.height - noite.height)).toBeLessThan(1);
    expect(Math.abs(noite.y + noite.height - (cell.y + cell.height))).toBeLessThan(2);
    // Com folga, a última faixa também chega ao fim do quadrado
    const off = (await today.getByTestId('band-F').boundingBox())!;
    expect(Math.abs(off.y + off.height - (box.y + box.height))).toBeLessThan(2);
  });
});
