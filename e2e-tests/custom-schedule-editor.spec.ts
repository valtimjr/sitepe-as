import { test, expect, type Page } from '@playwright/test';

const TYPES = [
  { id: 't1', company: 'usina_vale', name: 'Turno 1', short_code: 'T1', color: '#2563eb', kind: 'work', entry_time: '07:00:00', exit_time: '15:00:00', lunch_minutes: 60, archived_at: null },
  { id: 'f', company: 'usina_vale', name: 'Folga', short_code: 'F', color: '#9ca3af', kind: 'off', entry_time: null, exit_time: null, lunch_minutes: 0, archived_at: null },
];

// Simula um administrador pelo cache local e responde as tabelas de escalas com dados fixos
async function setup(page: Page) {
  await page.addInitScript(() => {
    localStorage.setItem('welcome_notice_accepted', 'true');
    localStorage.setItem('cookie_consent_given', 'true');
    const user = { id: 'e2e-admin', email: 'admin@e2e.test' };
    localStorage.setItem('autoboard_cached_session_v2', JSON.stringify({ access_token: 'e2e', user }));
    localStorage.setItem('autoboard_cached_user_v2', JSON.stringify(user));
    localStorage.setItem('autoboard_cached_profile_v2', JSON.stringify({ id: 'e2e-admin', role: 'admin', first_name: 'Admin' }));
  });
  await page.route(/\/rest\/v1\/shift_types(\?|$)/, route => route.fulfill({ json: TYPES }));
  await page.route(/\/rest\/v1\/schedule_templates(\?|$)/, route => route.fulfill({ json: [] }));
  await page.route(/\/rest\/v1\/shifts(\?|$)/, route => route.fulfill({ json: [] }));
  await page.route(/\/rest\/v1\/profiles(\?|$)/, route => route.fulfill({ json: [] }));
}

test('Painel → Escalas: montar a rotação pintando a grade', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await setup(page);
  await page.goto('/usina_vale/admin?secao=escalas');

  await expect(page.getByTestId('tab-shift-types')).toBeVisible();
  await page.getByTestId('new-template').click();

  const editor = page.getByTestId('template-editor');
  await expect(editor).toBeVisible();
  await editor.getByLabel('Nome').fill('Escala Teste');
  await expect(editor.getByRole('heading', { name: 'Escala Teste' })).toBeVisible();

  // Sem nada pintado não dá para publicar
  await editor.getByTestId('tpl-step-publish').click();
  await expect(editor.getByTestId('tpl-publish')).toBeDisabled();

  // Pinta a primeira célula com o Turno 1
  await editor.getByTestId('tpl-step-rotation').click();
  await editor.getByTestId('brush-T1').click();
  await editor.getByTestId('cell-0-0').click();
  await expect(editor.getByTestId('cell-0-0')).toHaveText('T1');

  // Desfazer volta a célula a vazia
  await editor.getByRole('button', { name: 'Desfazer' }).click();
  await expect(editor.getByTestId('cell-0-0')).toHaveText('');
  await editor.getByRole('button', { name: 'Refazer' }).click();
  await expect(editor.getByTestId('cell-0-0')).toHaveText('T1');

  await editor.getByTestId('tpl-step-publish').click();
  await expect(editor.getByTestId('tpl-publish')).toBeEnabled();
  await expect(editor.getByTestId('publish-stats')).toContainText('Grupo 1');
});

test('celular: passos do editor cabem na tela, sem rolagem lateral', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 });
  await setup(page);
  await page.goto('/usina_vale/admin?secao=escalas');
  await page.getByTestId('new-template').click();

  const editor = page.getByTestId('template-editor');
  await expect(editor).toBeVisible();

  // Todos os passos visíveis ao mesmo tempo, sem o editor rolar de lado em nenhum deles
  for (const key of ['basics', 'groups', 'rotation', 'publish']) {
    const tab = editor.getByTestId(`tpl-step-${key}`);
    await expect(tab).toBeInViewport({ ratio: 1 });
    await tab.click();
    await expect(tab).toHaveAttribute('aria-current', 'step');
    const overflow = await editor.evaluate(el => {
      const wide = [...el.querySelectorAll<HTMLElement>('*')].filter(n => {
        // A grade de pintura e a prévia rolam dentro do próprio quadro
        if (n.closest('[data-testid="paint-grid-scroll"], .overflow-x-auto')) return false;
        const r = n.getBoundingClientRect();
        return r.width > 0 && r.right > window.innerWidth + 1;
      });
      return wide.length;
    });
    expect(overflow, `passo ${key}`).toBe(0);
  }
});
