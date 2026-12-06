import { expect, Page } from '@playwright/test';

/** Abre a lista de OS (visitante) e fecha o aviso de boas-vindas se aparecer. */
export async function openServiceOrders(page: Page) {
  await page.addInitScript(() => {
    localStorage.setItem('welcome_notice_accepted', 'true');
    localStorage.setItem('cookie_consent_given', 'true');
  });
  await page.goto('/usina_vale/service-orders');
  await expect(page.getByTestId('os-desktop')).toBeVisible({ timeout: 15000 });
}

/** Abre o painel de Nova OS no computador. */
export async function openNewOsPanel(page: Page) {
  await page.getByTestId('os-new-button').click();
  const panel = page.getByTestId('os-form-panel');
  await expect(panel).toBeVisible();
  return panel;
}

/** Cria uma OS pelo painel lateral do computador. */
export async function createOsDesktop(page: Page, af: string, horaInicio?: string, horaFinal?: string) {
  const panel = await openNewOsPanel(page);
  await panel.getByPlaceholder(/Digite o número do AF/i).fill(af);
  if (horaInicio) await panel.locator('#hora-inicio').fill(horaInicio);
  if (horaFinal) await panel.locator('#hora-final').fill(horaFinal);
  await panel.getByRole('button', { name: /^Salvar/ }).click();
  await expect(page.getByTestId('os-form-column')).toHaveCount(0);
  await expect(page.getByTestId('os-desktop-card').filter({ hasText: `AF: ${af}` })).toBeVisible();
}

/** Copiar texto pelo menu Compartilhar. */
export async function copyListDesktop(page: Page) {
  await page.getByTestId('os-share-button').click();
  await page.getByTestId('os-share-sheet').getByRole('button', { name: /Copiar texto/i }).click();
}
