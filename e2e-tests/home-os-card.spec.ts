import { test, expect, Page } from '@playwright/test';

async function dismissNotices(page: Page) {
  await page.addInitScript(() => {
    localStorage.setItem('welcome_notice_accepted', 'true');
    localStorage.setItem('cookie_consent_given', 'true');
  });
}

test.describe('Card de OS no Início (celular)', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true });

  test('sem OS mostra o vazio; depois de criar, mostra totais e a espera leva ao formulário', async ({ page }) => {
    await dismissNotices(page);
    await page.goto('/usina_vale');
    const card = page.getByTestId('home-os-card');
    await expect(card).toBeVisible({ timeout: 15000 });
    await expect(card.getByTestId('home-os-card-summary')).toContainText('Nenhuma OS hoje');

    // Cria uma OS pela tela de OS
    await card.getByTestId('home-os-card-new').click();
    await expect(page).toHaveURL(/\/usina_vale\/service-orders/);
    const form = page.getByTestId('os-form-sheet');
    await expect(form.getByText('Nova Ordem de Serviço')).toBeVisible({ timeout: 15000 });
    await form.getByPlaceholder(/Digite o número do AF/i).fill('6060');
    await form.locator('input[type="time"]').nth(0).fill('08:00');
    await form.locator('input[type="time"]').nth(1).fill('10:00');
    await form.getByRole('button', { name: /Salvar OS/i }).click();
    await expect(page.getByText('AF: 6060').first()).toBeVisible();

    await page.goto('/usina_vale');
    await expect(card.getByTestId('home-os-card-summary')).toContainText('1 OS · 02:00 em OS', { timeout: 15000 });
    await expect(card.getByTestId('home-os-card-totals')).toBeVisible();

    await card.locator('[data-testid="os-timeline-waiting"][data-start="10:00"]').click();
    await expect(page).toHaveURL(/\/usina_vale\/service-orders$/);
    await expect(form.locator('input[type="time"]').nth(0)).toHaveValue('10:00');
    await expect(form.locator('input[type="time"]').nth(1)).toHaveValue('17:00');
  });
});

test.describe('Card de OS no Início (computador)', () => {
  test.use({ viewport: { width: 1280, height: 900 } });

  test('aparece abaixo da busca e abre a tela de OS', async ({ page }) => {
    await dismissNotices(page);
    await page.goto('/usina_vale');
    const card = page.getByTestId('home-os-card');
    await expect(card).toBeVisible({ timeout: 15000 });
    await card.getByTestId('home-os-card-summary').click();
    await expect(page.getByTestId('os-desktop')).toBeVisible({ timeout: 15000 });
  });
});
