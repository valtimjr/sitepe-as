import { test, expect } from '@playwright/test';
import { mockCatalog } from './fixtures/catalog';

test.use({ viewport: { width: 1280, height: 900 } });

test.describe('Painel que se expande da barra lateral (computador)', () => {
  test.beforeEach(async ({ page }) => {
    await mockCatalog(page);
    await page.goto('/usina_vale', { timeout: 15000 });
    await expect(page.getByTestId('side-rail')).toBeVisible({ timeout: 15000 });
  });

  test('Catálogo abre o painel sem mudar de página e navega até uma lista', async ({ page }) => {
    const catalogButton = page.getByTestId('side-rail-catalog');
    await catalogButton.click();

    const panel = page.getByTestId('side-rail-panel');
    await expect(panel).toBeVisible();
    await expect(page).toHaveURL(/\/usina_vale\/?$/);
    await expect(page.getByRole('dialog', { name: 'Catálogo' })).toBeVisible();
    await expect(catalogButton).toHaveAttribute('aria-expanded', 'true');
    await expect(page.getByTestId('side-rail-home')).toHaveAttribute('aria-hidden', 'true');

    await expect(panel.getByRole('link', { name: /Freios/ })).toBeVisible();
    await panel.getByRole('button', { name: /Motor/ }).click();
    await expect(panel.getByTestId('list-browser-back')).toBeVisible();
    await expect(panel.getByTestId('list-browser-breadcrumb')).toContainText('Motor');

    await panel.getByRole('button', { name: /Filtros/ }).click();
    await expect(panel.getByTestId('list-browser-breadcrumb')).toContainText('Filtros');

    await panel.getByTestId('list-browser-back').click();
    await panel.getByTestId('list-browser-back').click();
    await panel.getByRole('link', { name: /Freios/ }).click();
    await expect(page).toHaveURL(/\/usina_vale\/custom-list\/e2e-list-freio$/);
    await expect(panel).toBeHidden();
  });

  test('"Abrir catálogo completo" leva à página do catálogo', async ({ page }) => {
    await page.getByTestId('side-rail-catalog').click();
    await page.getByTestId('rail-open-full-catalog').click();
    await expect(page).toHaveURL(/\/usina_vale\/custom-menu-view$/);
    await expect(page.getByTestId('side-rail-panel')).toBeHidden();
  });

  test('a página continua utilizável com o painel aberto', async ({ page }) => {
    await page.getByTestId('side-rail-catalog').click();
    const panel = page.getByTestId('side-rail-panel');
    await expect(panel.getByRole('link', { name: /Freios/ })).toBeVisible();

    await page.mouse.click(1100, 600);
    await page.mouse.wheel(0, 300);
    await page.keyboard.press('/');
    const search = page.getByTestId('home-search-input');
    await expect(search).toBeFocused();
    await page.keyboard.type('filtro');
    await expect(search).toHaveValue('filtro');
    await expect(panel).toBeVisible();
  });

  test('fecha com Esc, com o X e clicando de novo no título', async ({ page }) => {
    const catalogButton = page.getByTestId('side-rail-catalog');
    const panel = page.getByTestId('side-rail-panel');

    await catalogButton.click();
    await expect(panel.getByRole('link', { name: /Freios/ })).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(panel).toBeHidden();
    await expect(catalogButton).toBeFocused();
    await expect(catalogButton).toHaveAttribute('aria-expanded', 'false');
    // O ícone e o texto reais do botão voltam a aparecer depois que o título "pousa" nele
    await expect(catalogButton.locator('[data-rail-label]')).toBeVisible();
    expect(await catalogButton.locator('[data-rail-label]').evaluate(el => getComputedStyle(el).visibility)).toBe('visible');

    await catalogButton.click();
    await page.getByTestId('side-rail-panel-close').click();
    await expect(panel).toBeHidden();
    await expect(catalogButton).toBeFocused();

    await catalogButton.click();
    await page.getByTestId('side-rail-panel-title-button').click();
    await expect(panel).toBeHidden();
  });

  test('Mais mostra só ferramentas e conta e troca para o Catálogo', async ({ page }) => {
    await page.getByTestId('side-rail-more').click();
    const panel = page.getByTestId('side-rail-panel');
    await expect(page.getByRole('dialog', { name: 'Mais opções' })).toBeVisible();
    const schedule = panel.getByRole('link', { name: 'Escala Anual' });
    await expect(schedule).toBeVisible();
    await expect(schedule).toHaveAttribute('href', '/usina_vale/escala');
    await expect(schedule).not.toHaveAttribute('target', '_blank');
    await expect(panel.getByText('Você está navegando como visitante')).toBeVisible();
    await expect(panel.getByTestId('mobile-list-browser')).toHaveCount(0);

    // Os ícones ficam sob o painel; dispara o clique direto no botão para trocar de painel
    await page.getByTestId('side-rail-catalog').dispatchEvent('click');
    await expect(panel).toHaveAttribute('data-panel', 'catalog');
    await expect(page.getByRole('dialog', { name: 'Catálogo' })).toBeVisible();
    await expect(panel.getByRole('link', { name: /Freios/ })).toBeVisible();
  });

  test('o botão sobe e cresce ao passar o mouse, exceto com "reduzir movimento"', async ({ page }) => {
    const home = page.getByTestId('side-rail-home');
    const tile = home.locator('.rail-tile');
    expect(await tile.evaluate(el => getComputedStyle(el).transform)).toBe('none');

    await home.hover();
    await expect.poll(() => tile.evaluate(el => getComputedStyle(el).transform)).not.toBe('none');

    await page.mouse.move(1100, 600);
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await home.hover();
    await expect.poll(() => tile.evaluate(el => getComputedStyle(el).transform)).toBe('none');
  });

  test('o destaque desliza até o botão clicado', async ({ page }) => {
    const indicator = page.getByTestId('side-rail-indicator');
    const list = page.getByTestId('side-rail-list');
    await list.click();
    await expect(page).toHaveURL(/\/usina_vale\/parts-list$/);
    await expect
      .poll(async () => {
        const [a, b] = await Promise.all([indicator.boundingBox(), list.boundingBox()]);
        return a && b ? Math.round(Math.abs(a.y - b.y)) : -1;
      })
      .toBe(0);
  });

  test('o Catálogo esconde o destaque e ele volta à página atual ao fechar', async ({ page }) => {
    const surface = page.getByTestId('side-rail-indicator').locator('.nav-indicator-surface');
    const indicator = page.getByTestId('side-rail-indicator');
    const home = page.getByTestId('side-rail-home');

    await page.getByTestId('side-rail-catalog').click();
    await expect(page.getByTestId('side-rail-panel').getByRole('link', { name: /Freios/ })).toBeVisible();
    await expect.poll(() => surface.evaluate(el => getComputedStyle(el).opacity)).toBe('0');

    await page.keyboard.press('Escape');
    await expect(page.getByTestId('side-rail-panel')).toBeHidden();
    await expect.poll(() => surface.evaluate(el => getComputedStyle(el).opacity)).toBe('1');
    await expect
      .poll(async () => {
        const [a, b] = await Promise.all([indicator.boundingBox(), home.boundingBox()]);
        return a && b ? Math.round(Math.abs(a.y - b.y)) : -1;
      })
      .toBe(0);
  });

  test('com "reduzir movimento" o destaque não desliza', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    const indicator = page.getByTestId('side-rail-indicator');
    await page.getByTestId('side-rail-orders').click();
    const transformAnimations = () =>
      indicator.evaluate(el =>
        el
          .getAnimations({ subtree: true })
          .filter(a => (a.effect as KeyframeEffect | null)?.getKeyframes().some(k => 'transform' in k)).length,
      );
    expect(await transformAnimations()).toBe(0);
    await expect(page).toHaveURL(/\/usina_vale\/service-orders$/);
    expect(await transformAnimations()).toBe(0);
  });

  test('com "reduzir movimento" a cascata não tem atraso', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.getByTestId('side-rail-catalog').click();
    const firstRow = page.getByTestId('side-rail-panel').getByRole('button', { name: /Motor/ });
    await expect(firstRow).toBeVisible();
    expect(await firstRow.evaluate(el => getComputedStyle(el).animationDelay)).toBe('0s');
  });
});
