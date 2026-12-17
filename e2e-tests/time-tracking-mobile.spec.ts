import { test, expect, type Page } from '@playwright/test';

const NOVEMBER = [
  { date: '2026-11-02', entry_time: '07:00', exit_time: '15:00' },
  { date: '2026-11-03', entry_time: '23:00', exit_time: '07:00' },
  { date: '2026-11-04', entry_time: '07:00', exit_time: '15:20' },
  { date: '2026-11-05', status: 'Folga' },
  { date: '2026-11-06', status: 'Falta' },
  { date: '2026-11-07', status: 'Atestado' },
  { date: '2026-11-08', status: 'Outros: Treinamento' },
  { date: '2026-11-09', entry_time: '07:00' },
];

const SHIFT = { id: 's2', name: 'Turno B', ref_code: 2, entry_time: null, exit_time: null };

type Posted = { month_year: string; data: { date: string; entry_time?: string; exit_time?: string; status?: string }[] };

// Usuário simulado pelo cache da sessão; banco responde com dados fixos
async function setup(page: Page) {
  await page.clock.setFixedTime(new Date('2026-11-14T10:00:00'));
  await page.addInitScript(() => {
    localStorage.setItem('welcome_notice_accepted', 'true');
    localStorage.setItem('cookie_consent_given', 'true');
    const user = { id: 'e2e-user', email: 'joao@e2e.test' };
    localStorage.setItem('autoboard_cached_session_v2', JSON.stringify({ access_token: 'e2e', user }));
    localStorage.setItem('autoboard_cached_user_v2', JSON.stringify(user));
    localStorage.setItem(
      'autoboard_cached_profile_v2',
      JSON.stringify({ id: 'e2e-user', role: 'user', first_name: 'João', last_name: 'Silva', badge: '4213', shift_code: 2, auto_fill_timesheet: false }),
    );
  });

  const wantsObject = (accept?: string) => !!accept?.includes('vnd.pgrst.object');

  await page.route(/\/rest\/v1\/shifts(\?|$)/, route =>
    route.fulfill({ json: wantsObject(route.request().headers()['accept']) ? SHIFT : [SHIFT] }),
  );

  // Férias de 16 a 20/11
  await page.route(/\/rest\/v1\/vacations(\?|$)/, route =>
    route.fulfill({ json: [{ id: 'v1', person_id: 'e2e-user', user_id: 'e2e-user', starts_on: '2026-11-16', ends_on: '2026-11-20' }] }),
  );

  const posts: Posted[] = [];
  await page.route(/\/rest\/v1\/monthly_apontamentos(\?|$)/, route => {
    const req = route.request();
    if (req.method() === 'POST') {
      posts.push(req.postDataJSON());
      return route.fulfill({ status: 201, json: [] });
    }
    if (!wantsObject(req.headers()['accept'])) return route.fulfill({ json: [] });
    const month = decodeURIComponent(req.url()).match(/month_year=eq\.(\d{4}-\d{2})/)?.[1] ?? '';
    return route.fulfill({
      json: {
        id: `m-${month}`,
        user_id: 'e2e-user',
        company: 'usina_vale',
        month_year: month,
        data: month === '2026-11' ? NOVEMBER : [],
        updated_at: '2026-11-01T00:00:00Z',
      },
    });
  });
  return posts;
}

const card = (page: Page, date: string) => page.locator(`[data-testid="day-card"][data-date="${date}"]`);
const openDay = (page: Page, date: string) => card(page, date).getByRole('button', { name: /^Editar/ }).click();

test.describe('Apontamento de Horas no celular', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true });

  let posts: Posted[];

  test.beforeEach(async ({ page }) => {
    posts = await setup(page);
    await page.goto('/usina_vale/time-tracking');
    await expect(page.getByTestId('timesheet-header')).toBeVisible({ timeout: 15000 });
  });

  test('abre com HOJE em destaque e o resumo do mês', async ({ page }) => {
    await expect(page.getByText('Carregando...')).toHaveCount(0);
    await expect(page.getByTestId('timesheet-month-title')).toHaveText('novembro 2026');
    const today = page.locator('[data-testid="day-card"][data-today]');
    await expect(today).toBeVisible();
    await expect(today).toHaveAttribute('data-date', '2026-11-14');
    await expect(today).toContainText('Hoje');

    await expect(page.getByTestId('summary-hours')).toHaveText('24h 20m');
    await expect(page.getByTestId('summary-days')).toHaveText('4');
    await expect(page.getByTestId('summary-folgas')).toHaveText('1');
    await expect(page.getByTestId('summary-absences')).toHaveText('2');

    await page.getByRole('button', { name: 'Ver ausências do mês' }).click();
    await expect(page.getByTestId('summary-absences-breakdown')).toContainText('Faltas1');
    await page.keyboard.press('Escape');

    await expect(card(page, '2026-11-03')).toContainText('8h');
    await expect(card(page, '2026-11-09')).toContainText('07:00 → --:--');
    await expect(card(page, '2026-11-08')).toContainText('Treinamento');

    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(overflow).toBeLessThanOrEqual(0);
  });

  test('o cabeçalho fixo não cobre os dias', async ({ page }) => {
    const header = page.getByTestId('timesheet-header');
    const today = page.locator('[data-testid="day-card"][data-today]');
    await expect(today).toBeVisible();
    const headerBottom = async () => (await header.boundingBox())!.y + (await header.boundingBox())!.height;

    // HOJE aparece abaixo do cabeçalho ao abrir
    await expect.poll(async () => (await today.boundingBox())!.y >= (await headerBottom()) - 1).toBe(true);

    // No topo da página, o dia 1 fica inteiro abaixo do cabeçalho
    await page.evaluate(() => window.scrollTo(0, 0));
    const first = card(page, '2026-11-01');
    await expect.poll(async () => (await first.boundingBox())!.y >= (await headerBottom()) - 1).toBe(true);
  });

  test('edita um dia e salva com um único pedido', async ({ page }) => {
    await expect(card(page, '2026-11-10')).toContainText('Toque para preencher');
    await openDay(page, '2026-11-10');
    const sheet = page.getByTestId('day-edit-sheet');
    await expect(sheet).toBeVisible();

    await sheet.getByLabel('Entrada').fill('07:00');
    await sheet.getByLabel('Saída').fill('15:20');
    await expect(sheet.getByTestId('day-edit-total')).toHaveText('8h 20m');

    const before = posts.length;
    await sheet.getByRole('button', { name: 'Salvar' }).click();
    await expect(sheet).toBeHidden();
    await expect(card(page, '2026-11-10')).toContainText('07:00 → 15:20');
    await expect(card(page, '2026-11-10')).toContainText('8h 20m');
    await expect.poll(() => posts.length).toBe(before + 1);
    expect(posts.at(-1)!.data).toContainEqual(expect.objectContaining({ date: '2026-11-10', entry_time: '07:00', exit_time: '15:20' }));
    await expect(page.getByTestId('summary-hours')).toHaveText('32h 40m');
  });

  test('marca Folga e Outros com descrição', async ({ page }) => {
    await openDay(page, '2026-11-11');
    const sheet = page.getByTestId('day-edit-sheet');
    await sheet.getByRole('radio', { name: 'Folga' }).click();
    await sheet.getByRole('button', { name: 'Salvar' }).click();
    await expect(sheet).toBeHidden();
    await expect(card(page, '2026-11-11')).toContainText('Folga');
    await expect(page.getByText('Folha')).toHaveCount(0);

    await openDay(page, '2026-11-12');
    await sheet.getByRole('radio', { name: 'Outros…' }).click();
    await sheet.getByLabel('Descrição').fill('Treinamento NR10');
    await sheet.getByRole('button', { name: 'Salvar' }).click();
    await expect(sheet).toBeHidden();
    await expect(card(page, '2026-11-12')).toContainText('Treinamento NR10');
    await expect
      .poll(() => posts.at(-1)?.data.find(d => d.date === '2026-11-12')?.status)
      .toBe('Outros: Treinamento NR10');
  });

  test('marca Férias à mão: conta em férias, não em folgas nem ausências', async ({ page }) => {
    await openDay(page, '2026-11-10');
    const sheet = page.getByTestId('day-edit-sheet');
    await sheet.getByRole('radio', { name: 'Férias' }).click();
    await sheet.getByRole('button', { name: 'Salvar' }).click();
    await expect(sheet).toBeHidden();
    await expect(card(page, '2026-11-10')).toContainText('Férias');
    await expect(page.getByTestId('summary-ferias')).toHaveText('1');
    await expect(page.getByTestId('summary-folgas')).toHaveText('1');
    await expect(page.getByTestId('summary-absences')).toHaveText('2');
    await expect.poll(() => posts.at(-1)?.data.find(d => d.date === '2026-11-10')?.status).toBe('Férias');
  });

  test('Gerar escala grava Férias nos dias de férias', async ({ page }) => {
    await expect(page.getByTestId('summary-ferias')).toHaveCount(0);
    await page.getByRole('button', { name: 'Mais ações' }).click();
    const actions = page.getByTestId('timesheet-actions-sheet');
    const before = posts.length;
    await actions.getByRole('button', { name: 'Gerar escala' }).click();
    await expect.poll(() => posts.length).toBeGreaterThan(before);
    const data = posts.at(-1)!.data;
    for (const d of ['16', '17', '18', '19', '20']) {
      const day = data.find(a => a.date === `2026-11-${d}`);
      expect(day).toMatchObject({ status: 'Férias' });
      expect(day?.entry_time).toBeFalsy();
    }
    expect(data.find(a => a.date === '2026-11-21')?.status).not.toBe('Férias');
    await page.keyboard.press('Escape');
    await expect(page.getByTestId('summary-ferias')).toHaveText('5');
  });

  test('fechar com alterações pede para descartar', async ({ page }) => {
    await openDay(page, '2026-11-13');
    const sheet = page.getByTestId('day-edit-sheet');
    await sheet.getByLabel('Entrada').fill('08:00');
    await sheet.getByRole('button', { name: 'Cancelar' }).click();
    await expect(page.getByText('Descartar alterações?')).toBeVisible();
    await page.getByRole('button', { name: 'Descartar' }).click();
    await expect(sheet).toBeHidden();
    await expect(card(page, '2026-11-13')).toContainText('Toque para preencher');
  });

  test('troca de mês e abre o menu de ações', async ({ page }) => {
    await expect(page.getByTestId('summary-hours')).toHaveText('24h 20m');
    await page.getByRole('button', { name: 'Próximo mês' }).click();
    await expect(page.getByTestId('timesheet-month-title')).toHaveText('dezembro 2026');
    await expect(page.getByTestId('day-card').first()).toHaveAttribute('data-date', '2026-12-01');
    await expect(page.locator('[data-testid="day-card"][data-date^="2026-11"]')).toHaveCount(0);
    await expect(page.getByTestId('summary-hours')).toHaveText('0h');

    await page.getByRole('button', { name: 'Mais ações' }).click();
    const actions = page.getByTestId('timesheet-actions-sheet');
    await expect(actions).toBeVisible();
    await expect(actions.getByRole('button', { name: 'Gerar escala' })).toBeVisible();
    await expect(actions.getByRole('switch', { name: 'Preencher automaticamente' })).toBeVisible();
    await expect(actions.getByRole('button', { name: 'Limpar mês' })).toBeVisible();
  });
});

test.describe('Apontamento de Horas no computador', () => {
  test.use({ viewport: { width: 1280, height: 900 } });

  test('salva o horário ao sair do campo, com um único pedido', async ({ page }) => {
    const posts = await setup(page);
    await page.goto('/usina_vale/time-tracking');
    const entry = page.locator('#entry-2026-11-10');
    await expect(entry).toBeVisible({ timeout: 15000 });
    await expect(page.getByTestId('timesheet-header')).toHaveCount(0);

    const before = posts.length;
    await entry.fill('07:00');
    expect(posts.length).toBe(before);
    await page.locator('#exit-2026-11-10').click();
    await expect.poll(() => posts.length).toBe(before + 1);
    expect(posts.at(-1)!.data).toContainEqual(expect.objectContaining({ date: '2026-11-10', entry_time: '07:00' }));

    await page.locator('#exit-2026-11-10').fill('15:20');
    await page.locator('#entry-2026-11-12').click();
    await expect.poll(() => posts.length).toBe(before + 2);
    await expect(page.getByRole('row').filter({ hasText: '10/11' })).toContainText('8h 20m');
    await expect(page.getByText('Folha')).toHaveCount(0);
  });
});
