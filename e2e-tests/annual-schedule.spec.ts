import { test, expect, type Page } from '@playwright/test';
import { AFTER_CUTOFF_TIMEZONE, chooseSchedule } from './fixtures/schedule';

async function dismissNotices(page: Page) {
  await page.addInitScript(() => {
    localStorage.setItem('welcome_notice_accepted', 'true');
    localStorage.setItem('cookie_consent_given', 'true');
  });
}

async function signIn(page: Page) {
  await dismissNotices(page);
  await page.goto('/login', { timeout: 15000 });
  await page.getByLabel('E-mail ou crachá').fill(process.env.DYAD_TEST_USER_EMAIL!);
  await page.getByPlaceholder('Sua senha').fill(process.env.DYAD_TEST_USER_PASSWORD!);
  await page.getByRole('button', { name: 'Entrar', exact: true }).click();
  await expect(page).toHaveURL(/\/usina_vale$/, { timeout: 20000 });
}

/** Volta (ou avança) a grade até 2026, onde as datas de referência estão. */
async function goToYear2026(page: Page) {
  const diff = new Date().getFullYear() - 2026;
  for (let i = 0; i < diff; i++) await page.getByRole('button', { name: 'Ano anterior' }).click();
  await expect(page.getByTestId('escala-year')).toHaveText('2026');
}

test.describe('Escala Anual · visitante', () => {
  test.use({ viewport: { width: 1280, height: 900 } });

  test('vê os 12 meses, troca grupo e ano, e exporta JPG', async ({ page }) => {
    await dismissNotices(page);
    await page.goto('/usina_vale/escala', { timeout: 15000 });

    await expect(page.getByTestId('escala-month')).toHaveCount(12, { timeout: 15000 });
    await expect(page.getByTestId('escala-select')).toContainText('Escala 12 dias · Grupo 1');
    await expect(page.getByTestId('escala-notice')).toHaveText('Entre na conta para ver a sua escala.');

    // Grupo 1 (Pessoa 1) começa com 4 dias: 16/12/2026 = Dia
    await goToYear2026(page);
    await expect(page.getByTestId('day-2026-12-16')).toHaveAttribute('data-code', 'D');

    // Semanal · Grupo 2 (Pessoa 2) começa com 2 folgas
    await page.getByTestId('escala-select').click();
    await page.getByRole('option', { name: /Grupo 2 · Pessoa 2/ }).last().click();
    await expect(page.getByTestId('escala-select')).toContainText('Escala semanal · Grupo 2');
    await expect(page.getByTestId('day-2026-12-16')).toHaveAttribute('data-code', 'F');

    // Próximo ano: 01/01/2027 (dia 16 do ciclo) = Noite
    await page.getByRole('button', { name: 'Próximo ano' }).click();
    await expect(page.getByTestId('escala-year')).toHaveText('2027');
    const day = page.getByTestId('day-2027-01-01');
    await expect(day).toHaveAttribute('data-code', 'N');
    await day.click();
    await expect(page.getByTestId('day-detail')).toContainText('Noite · 19:00–07:00');

    // A escolha fica lembrada no aparelho
    await page.reload();
    await expect(page.getByTestId('escala-select')).toContainText('Escala semanal · Grupo 2', { timeout: 15000 });

    const download = page.waitForEvent('download');
    await page.getByTestId('escala-export-jpg').click();
    expect((await download).suggestedFilename()).toMatch(/^Escala_4x2_\d{4}_Escala_semanal_Grupo_2\.jpg$/);
  });
});

test.describe('Escala Anual · celular', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });

  test('o botão Escala Anual do "Mais" abre a página no app', async ({ page }) => {
    await dismissNotices(page);
    await page.goto('/usina_vale', { timeout: 15000 });
    await page.getByTestId('bottom-nav-more').click();
    const drawer = page.getByTestId('mobile-more-drawer');
    await drawer.getByRole('link', { name: 'Escala Anual' }).click();

    await expect(page).toHaveURL(/\/usina_vale\/escala$/);
    expect(page.context().pages()).toHaveLength(1);
    await expect(page.getByTestId('escala-month-bar')).toBeVisible();
    await expect(page.getByTestId('escala-month')).toHaveCount(12);
  });
});

test.describe('Escala Anual · logado', () => {
  test.use({ viewport: { width: 1280, height: 900 }, timezoneId: AFTER_CUTOFF_TIMEZONE });

  test('com o Grupo 3 abre em "Minha escala"', async ({ page }) => {
    test.setTimeout(90000);
    await signIn(page);
    await expect(page.getByTestId('schedule-choice-dialog')).toBeVisible({ timeout: 20000 });
    await chooseSchedule(page, 'doze', 3);

    await page.goto('/usina_vale/escala');
    await expect(page.getByTestId('escala-badge')).toHaveText('Você: Escala 12 dias · Grupo 3', { timeout: 15000 });
    await expect(page.getByTestId('escala-select')).toContainText('Minha escala');
    await expect(page.getByTestId('escala-notice')).toHaveCount(0);

    // Grupo 3 (Pessoa 3) começa com 4 noites
    await goToYear2026(page);
    await expect(page.getByTestId('day-2026-12-16')).toHaveAttribute('data-code', 'N');

    await page.getByTestId('escala-select').click();
    const mine = page.getByTestId('escala-options').getByRole('option', { name: /Grupo 3 · Pessoa 3/ }).first();
    await expect(mine).toContainText('(você)');
  });

  test('sem escala escolhida mostra o aviso', async ({ page }) => {
    test.setTimeout(90000);
    // Sem grupos 4x2 no banco a janela de escolha não aparece
    await page.route(/\/rest\/v1\/shifts\?/, route => route.fulfill({ status: 200, contentType: 'application/json', body: '[]' }));
    await signIn(page);
    await page.goto('/usina_vale/escala');
    await expect(page.getByTestId('escala-notice')).toHaveText('Você ainda não escolheu sua escala.', { timeout: 15000 });
    await expect(page.getByTestId('escala-select')).toContainText('Escala 12 dias · Grupo 1');
  });
});
