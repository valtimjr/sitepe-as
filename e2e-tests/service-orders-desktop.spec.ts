import { test, expect } from '@playwright/test';
import { openServiceOrders, createOsDesktop } from './fixtures/service-orders';

test.describe('Ordens de Serviço no computador', () => {
  test('painel lateral abre com N, empurra a lista e fecha com Esc', async ({ page }) => {
    await openServiceOrders(page);
    const main = page.getByTestId('os-main-column');
    const widthBefore = (await main.boundingBox())!.width;

    await page.locator('body').click({ position: { x: 5, y: 300 } });
    await page.keyboard.press('n');
    const column = page.getByTestId('os-form-column');
    await expect(column).toHaveAttribute('data-state', 'open');
    await expect(page.getByTestId('os-form-panel')).toContainText('Nova Ordem de Serviço');

    // A lista fica mais estreita (o painel não cobre a lista)
    await expect.poll(async () => (await main.boundingBox())!.width).toBeLessThan(widthBefore - 300);

    await page.keyboard.press('Escape');
    await expect(column).toHaveCount(0);
  });

  test('registrar OS numa espera preenche os horários e edição destaca o card', async ({ page }) => {
    await openServiceOrders(page);
    await createOsDesktop(page, '4321', '09:00', '11:00');

    // Espera 07:00–09:00 → nova OS com esses horários
    const waiting = page.getByTestId('os-waiting-row').filter({ hasText: '07:00–09:00' });
    await waiting.getByRole('button', { name: /Registrar OS neste horário/ }).click();
    const panel = page.getByTestId('os-form-panel');
    await expect(panel.locator('#hora-inicio')).toHaveValue('07:00');
    await expect(panel.locator('#hora-final')).toHaveValue('09:00');
    await panel.getByRole('button', { name: 'Cancelar' }).click();
    await expect(page.getByTestId('os-form-column')).toHaveCount(0);

    // Editar pelo menu ⋯: card fica destacado
    const card = page.getByTestId('os-desktop-card').filter({ hasText: 'AF: 4321' });
    await card.getByTestId('os-card-menu').click();
    await page.getByRole('menuitem', { name: 'Editar OS' }).click();
    await expect(panel).toContainText('Editar Ordem de Serviço');
    await expect(card).toHaveAttribute('data-highlighted', 'true');
  });
});
