import { test, expect } from '@playwright/test';
import { openServiceOrders, createOsDesktop } from './fixtures/service-orders';

test.describe('Funcionalidade Aguardando Serviço', () => {
  test('deve exibir indicador e gráfico com Aguardando Serviço no resumo diário', async ({ page }) => {
    await openServiceOrders(page);

    // OS das 09:00 às 11:00 (visitante: turno padrão 07:00–17:00)
    await createOsDesktop(page, '9999', '09:00', '11:00');

    // Faixas de espera na lista e na linha do tempo
    await expect(page.getByTestId('os-waiting-row').first()).toContainText('Aguardando Serviço');
    await expect(page.getByTestId('os-timeline-waiting').first()).toBeVisible();
    // Resumo: Hora parada com as subcategorias Aguardando serviço e Almoço
    await expect(page.getByTestId('os-day-summary')).toContainText('Hora parada');
    await expect(page.getByTestId('os-idle-breakdown').first()).toContainText('Aguardando serviço');

    // Popover de gráficos
    await page.locator('button.text-blue-600').first().click();
    await expect(page.getByRole('heading', { name: 'Desempenho Diário' })).toBeVisible();
    await expect(page.getByTitle('Aguardando serviço · Almoço')).toBeVisible();
  });
});
