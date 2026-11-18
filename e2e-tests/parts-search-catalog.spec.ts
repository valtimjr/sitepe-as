import { test, expect, type Page } from '@playwright/test';

type MockPart = { id: string; codigo: string; name: string; descricao: string; tags: string; itens_relacionados: []; updated_at: string };

const part = (id: string, codigo: string, fields: Partial<MockPart> = {}): MockPart => ({
  id,
  codigo,
  name: '',
  descricao: '',
  tags: '',
  itens_relacionados: [],
  updated_at: '2026-01-01T00:00:00+00:00',
  ...fields,
});

interface CatalogMock {
  parts: MockPart[];
  maxUpdatedAt: string;
  /** URLs das consultas à tabela de peças (páginas e alterações). */
  requests: string[];
}

/** Responde a versão do catálogo, as páginas de peças (offset/limit) e uma busca do servidor vazia. */
const mockServer = async (page: Page, mock: CatalogMock) => {
  await page.addInitScript(() => {
    localStorage.setItem('welcome_notice_accepted', 'true');
    localStorage.setItem('cookie_consent_given', 'true');
  });
  await page.route(/\/rest\/v1\/rpc\/parts_catalog_version/, route =>
    route.fulfill({ json: [{ total_count: mock.parts.length, max_updated_at: mock.maxUpdatedAt }] }),
  );
  await page.route(/\/rest\/v1\/rpc\/search_parts_unaccent/, route => route.fulfill({ json: [] }));
  await page.route(/\/rest\/v1\/parts(\?|$)/, async route => {
    const url = new URL(route.request().url());
    mock.requests.push(decodeURIComponent(url.search));
    const since = url.searchParams.get('updated_at')?.replace(/^gt\./, '');
    const rows = since ? mock.parts.filter(p => p.updated_at > since) : mock.parts;
    const offset = Number(url.searchParams.get('offset') || 0);
    const limit = Number(url.searchParams.get('limit') || rows.length);
    await route.fulfill({ json: rows.slice(offset, offset + limit) });
  });
};

const quickCodes = (page: Page) =>
  page.getByTestId('part-quick-results').getByTestId('part-quick-result').locator('.font-bold');

test.use({ viewport: { width: 1280, height: 900 } });

test.describe('Catálogo de peças no aparelho', () => {
  test('Início: sem busca no cabeçalho, resultados rápidos na ordem tags → código → nome → descrição', async ({ page }) => {
    const mock: CatalogMock = {
      maxUpdatedAt: '2026-01-01T00:00:00+00:00',
      requests: [],
      parts: [
        part('d', 'AAA-1', { descricao: 'Peça com bomba na descrição' }),
        part('n', 'AAA-2', { name: 'Bomba de combustível' }),
        part('c', 'BOMBA-3'),
        part('t', 'ZZZ-9', { tags: 'hidraulica, bomba' }),
        part('x', 'AAA-0', { name: 'Filtro', tags: 'óleo' }),
      ],
    };
    await mockServer(page, mock);
    await page.goto('/usina_vale');

    const search = page.getByTestId('home-search-input');
    await expect(search).toBeVisible({ timeout: 15000 });
    await expect(page.getByTestId('header-search-input')).toHaveCount(0);

    await search.fill('bomba');
    await expect(quickCodes(page)).toHaveText(['ZZZ-9', 'BOMBA-3', 'AAA-2', 'AAA-1'], { timeout: 15000 });

    // Termos com várias palavras em campos diferentes
    await search.fill('filtro óleo');
    await expect(quickCodes(page)).toHaveText(['AAA-0'], { timeout: 15000 });

    // Esc fecha; clicar numa peça abre a Pesquisa com o código
    await search.press('Escape');
    await expect(page.getByTestId('part-quick-results')).toHaveCount(0);
    await search.fill('bomba');
    await page.getByTestId('part-quick-result').filter({ hasText: 'BOMBA-3' }).click();
    await expect(page).toHaveURL(/\/usina_vale\/search-parts\?q=BOMBA-3$/);
    await expect(page.getByTestId('header-search-input')).toBeVisible();
  });

  test('baixa mais de mil peças em páginas e encontra uma das últimas', async ({ page }) => {
    const mock: CatalogMock = {
      maxUpdatedAt: '2026-01-01T00:00:00+00:00',
      requests: [],
      parts: Array.from({ length: 2500 }, (_, i) => part(`id-${String(i).padStart(4, '0')}`, `PEC-${String(i).padStart(4, '0')}`)),
    };
    await mockServer(page, mock);
    await page.goto('/usina_vale');

    const search = page.getByTestId('home-search-input');
    await expect(search).toBeVisible({ timeout: 15000 });
    await search.fill('PEC-2499');
    await expect(quickCodes(page)).toHaveText(['PEC-2499'], { timeout: 15000 });

    const stored = await page.evaluate(() => JSON.parse(localStorage.getItem('autoboard_parts_catalog_usina_vale') || '{}'));
    expect(stored).toMatchObject({ count: 2500, complete: true });
    expect(mock.requests.length).toBe(3);
  });

  test('com a versão igual não baixa nada; com alteração baixa só o que mudou', async ({ page }) => {
    const mock: CatalogMock = {
      maxUpdatedAt: '2026-01-01T00:00:00+00:00',
      requests: [],
      parts: [part('a', 'COD-1', { name: 'Correia' }), part('b', 'COD-2', { name: 'Rolamento' })],
    };
    await mockServer(page, mock);
    await page.goto('/usina_vale');
    await expect
      .poll(() => page.evaluate(() => localStorage.getItem('autoboard_parts_catalog_usina_vale')), { timeout: 15000 })
      .toContain('"complete":true');

    // Mesma versão: nenhuma página
    mock.requests.length = 0;
    await page.reload();
    await expect(page.getByTestId('home-search-input')).toBeVisible({ timeout: 15000 });
    await page.getByTestId('home-search-input').fill('correia');
    await expect(quickCodes(page)).toHaveText(['COD-1'], { timeout: 15000 });
    expect(mock.requests).toHaveLength(0);

    // Peça editada: só a consulta de alterações
    mock.maxUpdatedAt = '2026-02-01T00:00:00+00:00';
    mock.parts[1] = { ...mock.parts[1], name: 'Correia dentada', updated_at: mock.maxUpdatedAt };
    await page.reload();
    await page.getByTestId('home-search-input').fill('correia');
    await expect(quickCodes(page)).toHaveText(['COD-1', 'COD-2'], { timeout: 15000 });
    expect(mock.requests).toHaveLength(1);
    expect(mock.requests[0]).toContain('updated_at=gt.');
  });
});
