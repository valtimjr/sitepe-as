/**
 * Tempos do dia: OS, Percurso, Almoço e "Aguardando serviço" (lacunas no turno).
 * Hora parada = Aguardando serviço + Almoço. O almoço ocupa o turno, então nunca vira espera
 * (não é contado duas vezes).
 */

export interface DayItem {
  hora_inicio?: string | null;
  hora_final?: string | null;
  is_percurso?: boolean;
  is_almoco?: boolean;
}

export interface Interval { start: string; end: string; durationMinutes: number }

export interface DayTimes {
  osMinutes: number;
  percursoMinutes: number;
  lunchMinutes: number;
  waitingMinutes: number;
  idleMinutes: number;
  totalMinutes: number;
  waitingIntervals: Interval[];
  lunchIntervals: Interval[];
}

/** HH:MM → minutos desde as 07:00 (07:00 = 0, 06:59 = 1439). */
export function timeToOpMinutes(time: string): number {
  if (!time) return 0;
  const parts = time.split(':').map(Number);
  if (parts.length < 2 || isNaN(parts[0]) || isNaN(parts[1])) return 0;
  const h = parts[0] < 7 ? parts[0] + 24 : parts[0];
  return (h - 7) * 60 + parts[1];
}

export function opMinutesToTime(opMin: number): string {
  const totalH = Math.floor(opMin / 60) + 7;
  const h = ((totalH % 24) + 24) % 24;
  const m = Math.floor(opMin % 60);
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

const parseDuration = (item: DayItem): number | null => {
  if (!item || !item.hora_inicio || !item.hora_final) return null;
  const [sH, sM] = item.hora_inicio.split(':').map(Number);
  const [eH, eM] = item.hora_final.split(':').map(Number);
  if (isNaN(sH) || isNaN(sM) || isNaN(eH) || isNaN(eM)) return null;
  const start = sH * 60 + sM;
  let end = eH * 60 + eM;
  if (end < start) end += 24 * 60;
  return end - start;
};

export const idleTime = (waitingMinutes: number, lunchMinutes: number) => ({
  idleMinutes: waitingMinutes + lunchMinutes,
  waitingMinutes,
  lunchMinutes,
});

/** `window` = entrada/saída do turno no dia; `null` = folga ou sem escala (sem "Aguardando"). */
export function computeDayTimes(items: readonly DayItem[], window: { entry: string; exit: string } | null): DayTimes {
  let osMinutes = 0;
  let percursoMinutes = 0;
  let lunchMinutes = 0;
  const lunchIntervals: Interval[] = [];

  for (const it of items ?? []) {
    const d = parseDuration(it);
    if (d === null) continue;
    if (it.is_almoco) {
      lunchMinutes += d;
      lunchIntervals.push({ start: it.hora_inicio!, end: it.hora_final!, durationMinutes: d });
    } else if (it.is_percurso) percursoMinutes += d;
    else osMinutes += d;
  }
  lunchIntervals.sort((a, b) => timeToOpMinutes(a.start) - timeToOpMinutes(b.start));

  if (!window) {
    return {
      osMinutes, percursoMinutes, lunchMinutes, waitingMinutes: 0,
      ...idleTime(0, lunchMinutes),
      totalMinutes: osMinutes + percursoMinutes + lunchMinutes,
      waitingIntervals: [], lunchIntervals,
    };
  }

  const shiftStart = timeToOpMinutes(window.entry);
  let shiftEnd = timeToOpMinutes(window.exit);
  if (shiftEnd <= shiftStart) shiftEnd += 24 * 60;

  const occupied: Array<[number, number]> = [];
  for (const it of items ?? []) {
    if (!it || !it.hora_inicio || !it.hora_final) continue;
    const s = timeToOpMinutes(it.hora_inicio);
    let e = timeToOpMinutes(it.hora_final);
    if (e <= s) e += 24 * 60;
    const cs = Math.max(s, shiftStart);
    const ce = Math.min(e, shiftEnd);
    if (cs < ce) occupied.push([cs, ce]);
  }
  occupied.sort((a, b) => a[0] - b[0]);

  const merged: Array<[number, number]> = [];
  for (const iv of occupied) {
    const last = merged[merged.length - 1];
    if (last && iv[0] <= last[1]) last[1] = Math.max(last[1], iv[1]);
    else merged.push([...iv]);
  }

  const waitingIntervals: Interval[] = [];
  let ptr = shiftStart;
  for (const [s, e] of merged) {
    if (s > ptr) waitingIntervals.push({ start: opMinutesToTime(ptr), end: opMinutesToTime(s), durationMinutes: s - ptr });
    ptr = Math.max(ptr, e);
  }
  if (ptr < shiftEnd) waitingIntervals.push({ start: opMinutesToTime(ptr), end: opMinutesToTime(shiftEnd), durationMinutes: shiftEnd - ptr });

  const waitingMinutes = waitingIntervals.reduce((acc, w) => acc + w.durationMinutes, 0);
  return {
    osMinutes, percursoMinutes, lunchMinutes, waitingMinutes,
    ...idleTime(waitingMinutes, lunchMinutes),
    totalMinutes: osMinutes + percursoMinutes + waitingMinutes + lunchMinutes,
    waitingIntervals, lunchIntervals,
  };
}
