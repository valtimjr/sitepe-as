import { test, expect, type Page } from '@playwright/test';
import { AFTER_CUTOFF_TIMEZONE, chooseSchedule } from './fixtures/schedule';

test.use({ timezoneId: AFTER_CUTOFF_TIMEZONE });

async function signIn(page: Page) {
  await page.addInitScript(() => {
    localStorage.setItem('welcome_notice_accepted', 'true');
    localStorage.setItem('cookie_consent_given', 'true');
  });
  await page.goto('/login', { timeout: 15000 });
  await page.getByLabel('E-mail ou crachá').fill(process.env.DYAD_TEST_USER_EMAIL!);
  await page.getByPlaceholder('Sua senha').fill(process.env.DYAD_TEST_USER_PASSWORD!);
  await page.getByRole('button', { name: 'Entrar', exact: true }).click();
  await expect(page).toHaveURL(/\/usina_vale$/, { timeout: 20000 });
}

async function newLunch(page: Page) {
  await page.getByTestId('os-new-button').click();
  const panel = page.getByTestId('os-form-panel');
  await expect(panel).toBeVisible();
  await panel.getByTestId('os-type-toggle').getByRole('radio', { name: /Almoço/ }).click();
  return panel;
}

test('escala 4x2: escolha obrigatória e almoço com Fim sugerido', async ({ page }) => {
  test.setTimeout(120000);
  await signIn(page);

  // Janela obrigatória: não fecha com Esc
  const dialog = page.getByTestId('schedule-choice-dialog');
  await expect(dialog).toBeVisible({ timeout: 20000 });
  await page.keyboard.press('Escape');
  await expect(dialog).toBeVisible();

  // 4 grupos na de 12 dias
  await dialog.getByTestId('schedule-modality-doze').click();
  await expect(dialog.getByRole('radio')).toHaveCount(4);
  await dialog.getByRole('button', { name: 'Voltar' }).click();
  // 3 grupos na semanal
  await dialog.getByTestId('schedule-modality-semanal').click();
  await expect(dialog.getByRole('radio')).toHaveCount(3);
  await dialog.getByRole('button', { name: 'Voltar' }).click();

  // Escala 12 dias · Grupo 1 (Pessoa 1) = Dia (07:00–19:00) em 16/12/2026
  await chooseSchedule(page, 'doze', 1);
  await expect(page.getByText('Escala confirmada.')).toBeVisible();

  await page.goto('/usina_vale/service-orders');
  await expect(page.getByTestId('os-desktop')).toBeVisible({ timeout: 15000 });

  // 1º almoço: o Fim vem sugerido com 2h e nada é salvo antes do Salvar
  let panel = await newLunch(page);
  await panel.locator('#hora-inicio').fill('11:00');
  await expect(panel.locator('#hora-final')).toHaveValue('13:00');
  await expect(panel.getByTestId('lunch-hint')).toContainText('Sugerido');
  await expect(page.getByTestId('os-desktop-card')).toHaveCount(0);
  await panel.getByRole('button', { name: /^Salvar/ }).click();
  await expect(page.getByTestId('os-form-column')).toHaveCount(0);

  // 2º almoço passa do previsto: pede confirmação com o total do dia
  panel = await newLunch(page);
  await panel.locator('#hora-inicio').fill('15:00');
  await expect(panel.locator('#hora-final')).toHaveValue('');
  await panel.locator('#hora-final').fill('15:30');
  await panel.getByRole('button', { name: /^Salvar/ }).click();
  await expect(page.getByTestId('lunch-total')).toHaveText('2h30');
  await page.getByRole('button', { name: 'Salvar mesmo assim' }).click();
  await expect(page.getByTestId('os-form-column')).toHaveCount(0);

  // A janela não volta depois de escolhida
  await page.reload();
  await expect(page.getByTestId('os-desktop')).toBeVisible({ timeout: 15000 });
  await expect(dialog).toHaveCount(0);
});
