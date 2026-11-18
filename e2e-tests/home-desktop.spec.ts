import { test, expect } from '@playwright/test';

test.use({ viewport: { width: 1280, height: 900 } });

test.describe('Início no computador', () => {
  test.beforeEach(async ({ page }) => {
    await page.addInitScript(() => {
      localStorage.setItem('welcome_notice_accepted', 'true');
      localStorage.setItem('cookie_consent_given', 'true');
    });
  });

  test('mostra atalhos e a busca leva à pesquisa e entra nas buscas recentes', async ({ page }) => {
    await page.goto('/usina_vale', { timeout: 15000 });

    const menu = page.getByTestId('home-menu');
    await expect(menu).toBeVisible({ timeout: 15000 });
    await expect(menu.getByText('Ordens de Serviço')).toBeVisible();
    await expect(menu.getByText('Catálogo de Peças')).toBeVisible();
    await expect(page.getByTestId('home-continue')).toBeVisible();

    const search = page.getByTestId('home-search-input');
    await search.fill('filtro');
    await search.press('Enter');
    await expect(page).toHaveURL(/\/usina_vale\/search-parts\?q=filtro$/);
    await expect(page.getByRole('heading', { name: 'Pesquisar Peças' })).toBeVisible();

    await page.goto('/usina_vale');
    await expect(page.getByTestId('recent-search-item').filter({ hasText: 'filtro' })).toBeVisible({ timeout: 15000 });
  });
});
