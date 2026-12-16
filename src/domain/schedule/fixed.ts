/** Turnos fixos de horário comercial (07:00–17:00 e 07:30–17:00). Não mudam com a 4x2. */

/** Almoço previsto na escala diurna: 1h24. */
export const FIXED_LUNCH_MINUTES = 84;

/** Nomes antigos dos turnos fixos (sem horário no banco). */
export const LEGACY_FIXED_HOURS: Record<string, { entry: string; exit: string }> = {
  'Turno Dia 07:00 - 17:00': { entry: '07:00', exit: '17:00' },
  'Turno Dia 07:30 - 17:00': { entry: '07:30', exit: '17:00' },
};

export const hhmm = (t: string) => t.slice(0, 5);
