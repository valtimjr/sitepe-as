import { test, expect, Page, Locator } from '@playwright/test';

test.use({ viewport: { width: 390, height: 844 }, hasTouch: true });

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem('welcome_notice_accepted', 'true');
    localStorage.setItem('cookie_consent_given', 'true');
  });
});

/** Marca em window.__sawAnimating se algum wrapper dentro do painel entrar em animação. */
async function watchAnimating(panel: Locator) {
  await panel.evaluate(el => {
    const w = window as unknown as { __sawAnimating: boolean };
    w.__sawAnimating = false;
    new MutationObserver(() => {
      if (el.querySelector('[data-animating="true"]')) w.__sawAnimating = true;
    }).observe(el, { subtree: true, attributes: true, attributeFilter: ['data-animating'] });
  });
}

const sawAnimating = (page: Page) =>
  page.evaluate(() => (window as unknown as { __sawAnimating: boolean }).__sawAnimating);

const heightOf = (locator: Locator) => async () => Math.round((await locator.boundingBox())?.height ?? 0);

/** Espera o painel parar de animar e devolve a altura final. */
async function settledHeight(panel: Locator) {
  await expect(panel.locator('[data-animating="true"]')).toHaveCount(0);
  return heightOf(panel)();
}

async function openNewOs(page: Page) {
  await page.goto('/usina_vale/service-orders');
  await expect(page.getByTestId('os-day-header')).toBeVisible({ timeout: 15000 });
  await page.getByTestId('os-fab').click();
  const form = page.getByTestId('os-form-sheet');
  await expect(form.getByText('Nova Ordem de Serviço')).toBeVisible();
  // Espera o slide de abertura terminar
  await expect.poll(async () => (await form.boundingBox())?.y ?? -1).toBeGreaterThan(0);
  await page.waitForFunction(() => document.getAnimations().every(a => a.playState !== 'running'));
  return form;
}

test('o sheet da OS encolhe e cresce com animação ao trocar o tipo', async ({ page }) => {
  const form = await openNewOs(page);
  const original = await settledHeight(form);

  await watchAnimating(form);
  await form.getByRole('radio', { name: 'Percurso' }).click();
  await expect.poll(() => sawAnimating(page)).toBe(true);
  const percurso = await settledHeight(form);
  expect(percurso).toBeLessThan(original);

  await form.getByRole('radio', { name: 'OS', exact: true }).click();
  await expect.poll(heightOf(form)).toBe(original);
  await expect(form.getByTestId('os-form-footer').getByRole('button', { name: /Salvar OS/i })).toBeInViewport();
});

test('a gaveta "Mais" ajusta a altura ao entrar e voltar numa categoria', async ({ page }) => {
  const menuStructure = [
    { id: 'cat-motor', parent_id: null, title: 'Motor', order_index: 0, list_id: null, itens_relacionados: [] },
    { id: 'list-oleo', parent_id: 'cat-motor', title: 'Filtro de Óleo', order_index: 0, list_id: 'e2e-list-oleo', itens_relacionados: [] },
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
      body: JSON.stringify([{ id: 'e2e-list-oleo', title: 'Filtro de Óleo', icon: null, items_data: [] }]),
    }),
  );

  await page.goto('/usina_vale', { timeout: 15000 });
  await page.getByTestId('bottom-nav-more').click();
  const drawer = page.getByTestId('mobile-more-drawer');
  await expect(drawer.getByRole('button', { name: /Motor/ })).toBeVisible();
  await page.waitForFunction(() => document.getAnimations().every(a => a.playState !== 'running'));
  const original = await settledHeight(drawer);

  await watchAnimating(drawer);
  await drawer.getByRole('button', { name: /Motor/ }).click();
  await expect(drawer.getByTestId('list-browser-breadcrumb')).toContainText('Motor');
  await expect.poll(() => sawAnimating(page)).toBe(true);
  const inside = await settledHeight(drawer);
  expect(inside).not.toBe(original);

  await drawer.getByTestId('list-browser-back').click();
  await expect.poll(heightOf(drawer)).toBe(original);
});

test('com "reduzir movimento" a altura troca sem animar', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  const form = await openNewOs(page);
  const original = await heightOf(form)();

  await watchAnimating(form);
  await form.getByRole('radio', { name: 'Percurso' }).click();
  await expect(form.getByLabel('Nº OS', { exact: true })).toHaveCount(0);
  await expect.poll(heightOf(form)).toBeLessThan(original);
  expect(await sawAnimating(page)).toBe(false);
});
