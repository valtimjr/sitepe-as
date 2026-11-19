import { test, expect, type Page } from '@playwright/test';

// PNG 1x1 usado como imagem de ícone nos testes
const PNG_1X1 = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=',
  'base64',
);
const GOOD_IMAGE = 'https://example.com/icone-e2e.png';
const GALLERY_IMAGE = 'https://example.com/icones_padrao/motor.png';
const BROKEN_IMAGE = 'https://example.com/icone-quebrado.png';

async function setup(page: Page) {
  await page.addInitScript(() => {
    localStorage.setItem('welcome_notice_accepted', 'true');
    localStorage.setItem('cookie_consent_given', 'true');
  });
  await page.route(/\/functions\/v1\/list-covers/, (route) => {
    const url = route.request().url();
    if (url.includes('kind=icon')) {
      return route.fulfill({
        json: { categories: [{ name: 'Mecânica', images: [{ url: GALLERY_IMAGE, name: 'Motor' }] }] },
      });
    }
    return route.fulfill({ json: { categories: [], photos: [], hasMore: false } });
  });
  await page.route(GOOD_IMAGE, (route) => route.fulfill({ body: PNG_1X1, contentType: 'image/png' }));
  await page.route(GALLERY_IMAGE, (route) => route.fulfill({ body: PNG_1X1, contentType: 'image/png' }));
  await page.route(BROKEN_IMAGE, (route) => route.fulfill({ status: 404, body: 'not found' }));
}

async function openNewListIconImage(page: Page, name: string) {
  await page.goto('/usina_vale/parts-list');
  await page.getByRole('button', { name: 'Nova Lista' }).click({ timeout: 15000 });
  const dialog = page.getByRole('dialog', { name: 'Criar Nova Lista' });
  await expect(dialog).toBeVisible();
  await dialog.getByLabel('Nome da Lista').fill(name);
  await dialog.getByTestId('edit-list-icon').click();
  const picker = page.getByTestId('icon-picker');
  await picker.getByTestId('icon-picker-tab-image').click();
  return { dialog, picker };
}

test.describe('Ícone de lista com imagem', () => {
  test.use({ viewport: { width: 1280, height: 800 }, actionTimeout: 15000 });

  test('link de imagem e alternância Preencher/Caber', async ({ page }) => {
    test.setTimeout(60000);
    await setup(page);
    const { dialog, picker } = await openNewListIconImage(page, 'Imagem Link E2E');

    await picker.getByTestId('icon-image-source-link').click();
    await picker.getByLabel('Link da imagem').fill(GOOD_IMAGE);
    await picker.getByRole('button', { name: 'Usar imagem' }).click();
    await expect(picker).toBeHidden();

    await expect(dialog.getByTestId('list-icon')).toHaveAttribute('data-icon-source', 'image');
    const img = dialog.getByTestId('list-icon-image');
    await expect(img).toHaveClass(/object-cover/);
    await expect(dialog.getByTestId('list-icon-color')).toBeDisabled();

    await dialog.getByTestId('list-icon-fit').click();
    await expect(img).toHaveClass(/object-contain/);
    await expect(dialog.getByTestId('list-icon-reposition')).toHaveCount(0);
    await dialog.getByTestId('list-icon-fit').click();
    await expect(img).not.toHaveClass(/object-contain/);

    await dialog.getByRole('button', { name: 'Criar Lista' }).click();
    await expect(dialog).toBeHidden();
    await expect(
      page.locator(`[data-testid="list-icon"][data-icon-source="image"][data-icon-value="${GOOD_IMAGE}"]`).first(),
    ).toBeVisible({ timeout: 15000 });
  });

  test('galeria mostra as categorias de icones_padrão', async ({ page }) => {
    test.setTimeout(60000);
    await setup(page);
    const { dialog, picker } = await openNewListIconImage(page, 'Imagem Galeria E2E');

    const gallery = picker.getByTestId('icon-image-gallery');
    await expect(gallery.getByText('Mecânica')).toBeVisible();
    await gallery.getByTestId('icon-image-default').first().click();
    await expect(picker).toBeHidden();
    await expect(dialog.getByTestId('list-icon')).toHaveAttribute('data-icon-value', GALLERY_IMAGE);
  });

  test('upload do visitante fica no aparelho e persiste ao recarregar', async ({ page }) => {
    test.setTimeout(60000);
    await setup(page);
    const { dialog, picker } = await openNewListIconImage(page, 'Imagem Upload E2E');

    await picker.getByTestId('icon-image-source-upload').click();
    await picker.getByTestId('icon-image-upload-input').setInputFiles({
      name: 'icone.png',
      mimeType: 'image/png',
      buffer: PNG_1X1,
    });
    await expect(picker).toBeHidden({ timeout: 15000 });
    await expect(dialog.getByTestId('list-icon-local-note')).toHaveText('Salvo só neste aparelho');
    await expect(dialog.getByTestId('list-icon')).toHaveAttribute('data-icon-source', 'image');

    await dialog.getByRole('button', { name: 'Criar Lista' }).click();
    await expect(dialog).toBeHidden();
    const localIcon = page.locator('[data-testid="list-icon"][data-icon-source="image"][data-icon-value^="local:"]').first();
    await expect(localIcon).toBeVisible({ timeout: 15000 });

    await page.reload();
    await expect(
      page.locator('[data-testid="list-icon"][data-icon-source="image"][data-icon-value^="local:"]').first(),
    ).toBeVisible({ timeout: 15000 });
  });

  test('imagem quebrada mostra o ícone automático', async ({ page }) => {
    test.setTimeout(60000);
    await setup(page);
    await page.addInitScript((broken) => {
      const now = new Date().toISOString();
      localStorage.setItem(
        'autoboard_lists_v2_usina_vale',
        JSON.stringify({
          activeListId: 'e2e-broken',
          lists: [
            {
              id: 'e2e-broken',
              name: 'Caminhão quebrado',
              createdAt: now,
              updatedAt: now,
              items: [],
              icon: { source: 'image', origin: 'link', value: broken },
            },
          ],
        }),
      );
    }, BROKEN_IMAGE);
    await page.goto('/usina_vale/parts-list');

    await expect(page.locator('[data-testid="list-icon"][data-icon-value="Truck"]').first()).toBeVisible({ timeout: 15000 });
    await expect(page.locator('[data-testid="list-icon"][data-icon-source="image"]')).toHaveCount(0);
  });
});
