import { test, expect, Page } from '@playwright/test';
import { openServiceOrders, createOsDesktop, copyListDesktop } from './fixtures/service-orders';

// Substitui o clipboard do navegador por um stub que guarda o texto copiado.
async function stubClipboard(page: Page) {
  await page.addInitScript(() => {
    (window as any).__copiedTexts = [];
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: {
        writeText: async (text: string) => {
          (window as any).__copiedTexts.push(text);
        },
      },
    });
  });
}

const copiedCount = (page: Page) =>
  page.evaluate(() => ((window as any).__copiedTexts as string[]).length);

test.describe('Exportação de OS com Aguardando Serviço', () => {
  test('Copiar texto inclui blocos de Aguardando Serviço em ordem cronológica', async ({ page }) => {
    await stubClipboard(page);
    await openServiceOrders(page);

    // Visitante usa o turno padrão 07:00 - 17:00
    await createOsDesktop(page, '1234', '09:00', '11:00');
    await copyListDesktop(page);

    await expect.poll(() => copiedCount(page)).toBe(1);
    const copied: string = await page.evaluate(() => (window as any).__copiedTexts[0]);

    const firstGap = copied.indexOf('Aguardando Serviço\n07:00-09:00');
    const activity = copied.indexOf('AF: 1234\n09:00-11:00');
    const lastGap = copied.indexOf('Aguardando Serviço\n11:00-17:00');

    expect(firstGap).toBeGreaterThan(-1);
    expect(activity).toBeGreaterThan(firstGap);
    expect(lastGap).toBeGreaterThan(activity);
  });

  test('bloqueia a exportação e avisa quando uma OS está sem horário', async ({ page }) => {
    await stubClipboard(page);
    await openServiceOrders(page);

    await createOsDesktop(page, '5555');
    await copyListDesktop(page);

    const dialog = page.getByTestId('invalid-times-dialog');
    await expect(dialog).toBeVisible();
    await expect(dialog).toContainText('Não é possível calcular corretamente o Aguardando Serviço.');
    await expect(dialog).toContainText('AF: 5555');
    expect(await copiedCount(page)).toBe(0);

    await dialog.getByRole('button', { name: 'Entendi' }).click();
    await expect(dialog).toBeHidden();
  });

  test('permite salvar OS só com hora inicial e bloqueia apenas na exportação', async ({ page }) => {
    await stubClipboard(page);
    await openServiceOrders(page);

    await createOsDesktop(page, '7777', '09:00');
    await copyListDesktop(page);

    const dialog = page.getByTestId('invalid-times-dialog');
    await expect(dialog).toBeVisible();
    await expect(dialog).toContainText('AF: 7777');
    expect(await copiedCount(page)).toBe(0);
  });
});
