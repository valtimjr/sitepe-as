import { test, expect, Page } from '@playwright/test';

async function dismissNotices(page: Page) {
  await page.addInitScript(() => {
    localStorage.setItem('welcome_notice_accepted', 'true');
    localStorage.setItem('cookie_consent_given', 'true');
  });
}

async function createOsMobile(page: Page, af: string, horaInicio: string, horaFinal: string) {
  await page.getByTestId('os-fab').click();
  const form = page.getByTestId('os-form-sheet');
  await expect(form.getByText('Nova Ordem de Serviço')).toBeVisible();
  await form.getByPlaceholder(/Digite o número do AF/i).fill(af);
  const timeInputs = form.locator('input[type="time"]');
  await timeInputs.nth(0).fill(horaInicio);
  await timeInputs.nth(1).fill(horaFinal);
  await form.getByRole('button', { name: /Salvar OS/i }).click();
  await expect(form).toBeHidden();
}

// Visitante: turno padrão 07:00–17:00
test.describe('Barra do dia e esperas no celular', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true });

  test.beforeEach(async ({ page }) => {
    await dismissNotices(page);
    await page.goto('/usina_vale/service-orders');
    await expect(page.getByTestId('os-day-header')).toBeVisible({ timeout: 15000 });
  });

  test('barra, faixas de espera, destaque e Nova OS a partir de', async ({ page }) => {
    await createOsMobile(page, '8080', '09:00', '11:00');

    const header = page.getByTestId('os-day-header');
    await expect(header.getByTestId('os-timeline-bar')).toBeVisible();
    await expect(page.getByTestId('os-page-icon').first()).toBeVisible();

    // Faixas "Aguardando Serviço" na lista
    const waiting = page.getByTestId('os-day-list').getByTestId('os-waiting-row');
    await expect(waiting.first()).toContainText('07:00–09:00');
    await expect(waiting.last()).toContainText('11:00–17:00');

    // Botão no fim da lista com a última hora final
    await expect(page.getByTestId('os-new-after')).toHaveText(/Nova OS a partir de 11:00/);

    // Fecha o card e toca no bloco da barra: abre e destaca
    const card = page.getByTestId('os-card').first();
    await card.getByTestId('os-card-toggle').click();
    await expect(card.getByTestId('os-card-details')).toBeHidden();
    await header.getByTestId('os-timeline-block').first().click();
    await expect(card).toHaveAttribute('data-highlighted', 'true');
    await expect(card.getByTestId('os-card-details')).toBeVisible();

    // Toque numa espera da barra abre a gaveta com os horários
    await header.locator('[data-testid="os-timeline-waiting"][data-start="11:00"]').click();
    const form = page.getByTestId('os-form-sheet');
    await expect(form.getByText('Nova Ordem de Serviço')).toBeVisible();
    await expect(form.locator('input[type="time"]').nth(0)).toHaveValue('11:00');
    await expect(form.locator('input[type="time"]').nth(1)).toHaveValue('17:00');
  });

  test('faixa de espera da lista abre a gaveta preenchida', async ({ page }) => {
    await createOsMobile(page, '8181', '09:00', '10:00');
    await page.getByTestId('os-day-list').getByTestId('os-waiting-row').first().click();
    const form = page.getByTestId('os-form-sheet');
    await expect(form.locator('input[type="time"]').nth(0)).toHaveValue('07:00');
    await expect(form.locator('input[type="time"]').nth(1)).toHaveValue('09:00');
  });
});
