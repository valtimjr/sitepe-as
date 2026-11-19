import { test, expect } from '@playwright/test';
import { openServiceOrders, openNewOsPanel } from './fixtures/service-orders';

test.describe('Funcionalidade Agregado na Ordem de Serviço', () => {
  test('deve validar e salvar Ordem de Serviço com Agregado', async ({ page }) => {
    await openServiceOrders(page);
    const panel = await openNewOsPanel(page);

    // Percurso não tem agregado
    await panel.getByRole('radio', { name: /Percurso/ }).click();
    await expect(panel.locator('#is-agregado')).toHaveCount(0);
    await panel.getByRole('radio', { name: /^OS$/ }).click();

    // Marcar Agregado
    await panel.getByText('Agregado', { exact: true }).click();
    const numeroAgregadoInput = panel.getByPlaceholder('Ex: 123456');
    await expect(numeroAgregadoInput).toBeVisible();

    await panel.getByPlaceholder(/Digite o número do AF/i).fill('1001');

    // Salvar com Nº Agregado em branco
    await panel.getByRole('button', { name: /^Salvar/ }).click();
    await expect(panel.getByText('Informe o Nº Agregado para continuar.')).toBeVisible();

    await numeroAgregadoInput.fill('123456');
    await panel.getByPlaceholder('Ex: 45001').fill('2001');
    await panel.getByRole('button', { name: /^Salvar/ }).click();

    const card = page.getByTestId('os-desktop-card').filter({ hasText: 'AF: 1001' });
    await expect(card).toBeVisible();
    await expect(card).toContainText('OS 2001');
    await expect(card).toContainText('Agregado 123456');
  });
});
