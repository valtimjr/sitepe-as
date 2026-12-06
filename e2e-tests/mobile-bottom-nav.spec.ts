import { test, expect } from '@playwright/test';

test.use({ viewport: { width: 390, height: 844 }, hasTouch: true });

test.describe('Mobile: barra de navegação inferior', () => {
  test.beforeEach(async ({ page }) => {
    await page.addInitScript(() => {
      localStorage.setItem('welcome_notice_accepted', 'true');
      localStorage.setItem('cookie_consent_given', 'true');
    });
  });

  test('navega entre as abas pela barra inferior', async ({ page }) => {
    await page.goto('/usina_vale', { timeout: 15000 });

    const nav = page.getByTestId('bottom-nav');
    await expect(nav).toBeVisible({ timeout: 15000 });

    await page.getByTestId('bottom-nav-list').click();
    await expect(page).toHaveURL(/\/usina_vale\/parts-list$/);
    await expect(page.getByTestId('bottom-nav-list')).toHaveAttribute('aria-current', 'page');

    await page.getByTestId('bottom-nav-orders').click();
    await expect(page).toHaveURL(/\/usina_vale\/service-orders$/);

    await page.getByTestId('bottom-nav-home').click();
    await expect(page).toHaveURL(/\/usina_vale\/?$/);
  });

  test('o destaque desliza até a aba tocada e acompanha o "Mais"', async ({ page }) => {
    await page.goto('/usina_vale', { timeout: 15000 });
    const indicator = page.getByTestId('bottom-nav-indicator');
    const alignedWith = (testId: string) => async () => {
      const [a, b] = await Promise.all([indicator.boundingBox(), page.getByTestId(testId).boundingBox()]);
      return a && b ? Math.round(Math.abs(a.x - b.x)) : -1;
    };

    await expect(page.getByTestId('bottom-nav')).toBeVisible({ timeout: 15000 });
    await page.getByTestId('bottom-nav-list').click();
    await expect(page).toHaveURL(/\/usina_vale\/parts-list$/);
    await expect.poll(alignedWith('bottom-nav-list')).toBe(0);

    await page.getByTestId('bottom-nav-more').click();
    const drawer = page.getByTestId('mobile-more-drawer');
    await expect(drawer).toBeVisible();
    await expect.poll(alignedWith('bottom-nav-more')).toBe(0);

    await page.keyboard.press('Escape');
    await expect(drawer).toBeHidden();
    await expect.poll(alignedWith('bottom-nav-list')).toBe(0);
  });

  test('com "reduzir movimento" o destaque não desliza', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto('/usina_vale', { timeout: 15000 });
    const indicator = page.getByTestId('bottom-nav-indicator');
    await expect(page.getByTestId('bottom-nav')).toBeVisible({ timeout: 15000 });
    await page.getByTestId('bottom-nav-orders').click();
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

  test('Pesquisar da barra inferior abre a busca em tela cheia', async ({ page }) => {
    await page.goto('/usina_vale', { timeout: 15000 });

    await page.getByTestId('bottom-nav-search').click();
    await expect(page.getByTestId('mobile-search-overlay')).toBeVisible();
    await expect(page).toHaveURL(/\/usina_vale\/?$/);

    await page.getByRole('button', { name: 'Fechar busca' }).click();
    await expect(page.getByTestId('mobile-search-overlay')).toBeHidden();
  });

  test('menu em lista do Início leva à Minha Lista de Peças', async ({ page }) => {
    await page.goto('/usina_vale', { timeout: 15000 });

    const menu = page.getByTestId('home-menu');
    await expect(menu).toBeVisible({ timeout: 15000 });
    // A OS fica só no card do topo, sem atalho duplicado
    await expect(page.getByTestId('home-os-card')).toBeVisible();
    await expect(menu.getByText('Ordens de Serviço')).toHaveCount(0);

    await menu.getByText('Minha Lista de Peças').click();
    await expect(page).toHaveURL(/\/usina_vale\/parts-list$/);
  });

  test('navega pelas listas em camadas no "Mais"', async ({ page }) => {
    const menuStructure = [
      { id: 'cat-motor', parent_id: null, title: 'Motor', order_index: 0, list_id: null, itens_relacionados: [], icon: { source: 'emoji', value: '🔧' } },
      { id: 'cat-filtros', parent_id: 'cat-motor', title: 'Filtros', order_index: 0, list_id: null, itens_relacionados: [] },
      { id: 'list-oleo', parent_id: 'cat-filtros', title: 'Filtro de Óleo', order_index: 0, list_id: 'e2e-list-oleo', itens_relacionados: [] },
    ];
    await page.route(/\/rest\/v1\/app_config\?.*key=eq\.menu_structure/, async route => {
      const accept = route.request().headers()['accept'] || '';
      const row = { value: menuStructure };
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify(accept.includes('vnd.pgrst.object') ? row : [row]),
      });
    });
    await page.route(/\/rest\/v1\/custom_lists\?.*id=in\./, route =>
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify([
          { id: 'e2e-list-oleo', title: 'Filtro de Óleo', icon: { source: 'emoji', value: '🛢️' }, items_data: [] },
        ]),
      }),
    );

    await page.goto('/usina_vale', { timeout: 15000 });
    await page.getByTestId('bottom-nav-more').click();

    const drawer = page.getByTestId('mobile-more-drawer');
    await expect(drawer).toBeVisible();
    const motorButton = drawer.getByRole('button', { name: /Motor/ });
    await expect(motorButton.getByTestId('list-icon')).toHaveAttribute('data-icon-value', '🔧');
    await motorButton.click();

    const breadcrumb = drawer.getByTestId('list-browser-breadcrumb');
    await expect(breadcrumb).toContainText('Motor');
    await expect(drawer.getByText('Escala Anual')).toHaveCount(0);

    await drawer.getByRole('button', { name: /Filtros/ }).click();
    await expect(breadcrumb).toContainText('Filtros');

    await drawer.getByTestId('list-browser-back').click();
    await expect(drawer.getByRole('button', { name: /Filtros/ })).toBeVisible();

    await drawer.getByRole('button', { name: /Filtros/ }).click();
    const listLink = drawer.getByRole('link', { name: /Filtro de Óleo/ });
    await expect(listLink.getByTestId('list-icon')).toHaveAttribute('data-icon-value', '🛢️');
    await listLink.click();

    await expect(page).toHaveURL(/\/usina_vale\/custom-list\/e2e-list-oleo$/);
    await expect(drawer).toBeHidden();
  });
});
