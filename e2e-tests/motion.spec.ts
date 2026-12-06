import { test, expect } from '@playwright/test';

test.use({ viewport: { width: 1280, height: 900 } });

test.describe('Animações', () => {
  test.beforeEach(async ({ page }) => {
    await page.addInitScript(() => {
      localStorage.setItem('welcome_notice_accepted', 'true');
      localStorage.setItem('cookie_consent_given', 'true');
    });
  });

  test('a tela entra com animação ao navegar e os atalhos entram em cascata', async ({ page }) => {
    await page.goto('/usina_vale', { timeout: 15000 });

    const menu = page.getByTestId('home-menu');
    await expect(menu).toBeVisible({ timeout: 15000 });
    await expect(menu).toHaveClass(/\bstagger\b/);
    await expect(page.getByTestId('home-os-card')).toHaveClass(/card-interactive/);

    const transition = page.getByTestId('page-transition');
    await expect(transition).toHaveClass(/page-enter/);
    await expect
      .poll(() => transition.evaluate((el) => getComputedStyle(el).animationName))
      .toBe('page-in');

    await page.goto('/usina_vale/parts-list');
    await expect(page).toHaveURL(/\/usina_vale\/parts-list$/);
    await expect(page.getByText(/Suas Listas/).first()).toBeVisible({ timeout: 15000 });
    await expect(page.getByTestId('page-transition')).toHaveClass(/page-enter/);

    // Cards da coluna de listas reagem ao hover e o ativo "assenta" ao ser selecionado
    const activeCard = page.locator('[data-testid="list-column-card"][data-active]');
    await expect(activeCard).toHaveClass(/card-interactive/);
    await expect(activeCard).toHaveClass(/animate-card-select/);
  });

  test('com "reduzir movimento" a tela só faz fade', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto('/usina_vale', { timeout: 15000 });
    await expect(page.getByTestId('home-menu')).toBeVisible({ timeout: 15000 });

    const transition = page.getByTestId('page-transition');
    await expect
      .poll(() => transition.evaluate((el) => getComputedStyle(el).animationName))
      .toBe('content-in');
  });
});
