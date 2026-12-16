/** Almoço do dia: previsto, já usado, restante e sugestão do Fim. Funções puras. */

export interface TimedItem {
  id?: string;
  hora_inicio?: string | null;
  hora_final?: string | null;
  is_almoco?: boolean;
}

const TIME_RE = /^([0-1]?\d|2[0-3]):[0-5]\d$/;

const toMin = (t: string) => {
  const [h, m] = t.split(':').map(Number);
  return h * 60 + m;
};

/** Minutos entre dois horários (passa da meia-noite). 0 se algum for inválido. */
export const spanMinutes = (start?: string | null, end?: string | null): number => {
  if (!start || !end || !TIME_RE.test(start) || !TIME_RE.test(end)) return 0;
  let d = toMin(end) - toMin(start);
  if (d < 0) d += 24 * 60;
  return d;
};

/** Soma do almoço registrado no dia, ignorando o item em edição. */
export const lunchUsedMinutes = (items: readonly TimedItem[], excludeId?: string): number =>
  items.reduce((acc, it) => (it.is_almoco && it.id !== excludeId ? acc + spanMinutes(it.hora_inicio, it.hora_final) : acc), 0);

export const remainingLunch = (plannedMinutes: number, usedMinutes: number) => Math.max(0, plannedMinutes - usedMinutes);

export const addMinutesToTime = (time: string, minutes: number): string => {
  const total = (((toMin(time) + minutes) % 1440) + 1440) % 1440;
  return `${String(Math.floor(total / 60)).padStart(2, '0')}:${String(total % 60).padStart(2, '0')}`;
};

/** Fim sugerido = Início + o que falta do almoço. `null` se nada falta ou Início inválido. */
export const suggestLunchEnd = (start: string, plannedMinutes: number, usedMinutes: number): string | null => {
  if (!TIME_RE.test(start)) return null;
  const rest = remainingLunch(plannedMinutes, usedMinutes);
  return rest > 0 ? addMinutesToTime(start, rest) : null;
};

/** Total do dia com o novo almoço e se passa do previsto. */
export const lunchExcess = (plannedMinutes: number, usedMinutes: number, newMinutes: number) => {
  const total = usedMinutes + newMinutes;
  return { total, exceeds: plannedMinutes > 0 && total > plannedMinutes };
};

/** 150 → "2h30"; 120 → "2h"; 45 → "45min"; 84 → "1h24". */
export const formatLunch = (minutes: number): string => {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  if (!h) return `${m}min`;
  return m ? `${h}h${String(m).padStart(2, '0')}` : `${h}h`;
};
