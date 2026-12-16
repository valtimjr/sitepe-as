import { expect, type Page } from '@playwright/test';

/**
 * Fuso UTC+14: no navegador já é 16/12/2026 (ou depois) sem mexer no relógio real,
 * então a sessão do Supabase continua válida e a janela de escolha da escala aparece.
 */
export const AFTER_CUTOFF_TIMEZONE = 'Pacific/Kiritimati';

/** Escolhe modalidade e grupo na janela obrigatória e confirma. */
export async function chooseSchedule(page: Page, modality: 'doze' | 'semanal' = 'doze', group = 4) {
  const dialog = page.getByTestId('schedule-choice-dialog');
  await dialog.getByTestId(`schedule-modality-${modality}`).click();
  await dialog.getByRole('radio', { name: new RegExp(`Grupo ${group}`) }).click();
  await dialog.getByTestId('schedule-confirm').click();
  await expect(dialog).toBeHidden({ timeout: 15000 });
}

/** Para testes com usuário logado: se a janela de escala aparecer, escolhe uma e segue. */
export async function autoChooseSchedule(page: Page) {
  await page.addLocatorHandler(page.getByTestId('schedule-choice-dialog'), () => chooseSchedule(page));
}
