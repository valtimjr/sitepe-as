import React, { useMemo, useState } from 'react';
import { AlertTriangle, Loader2, Send } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { addDays, draftToBody, gapsInRange, groupSlot, groupStats, toOpDate, type EditorDraft, type OpDate } from '@/domain/schedule';
import type { ShiftType } from '@/services/scheduleTemplateService';
import ShiftChip from '../../ShiftChip';
import LucideByName from '../../LucideByName';
import { cycleText } from './BasicsStep';

interface Props {
  draft: EditorDraft;
  shiftTypes: readonly ShiftType[];
  /** Início da última versão publicada (a nova não pode ser antes). */
  lastValidFrom: OpDate | null;
  publishing: boolean;
  onPublish: (validFrom: OpDate) => void;
}

const PREVIEW_DAYS = 28;
const GAP_DAYS = 90;
const WEEKDAYS = ['D', 'S', 'T', 'Q', 'Q', 'S', 'S'];
const DATE = /^\d{4}-\d{2}-\d{2}$/;

const fmt = (d: OpDate) => `${d.slice(8, 10)}/${d.slice(5, 7)}`;

/** Resumo da escala e publicação a partir de uma data. */
const PublishStep: React.FC<Props> = ({ draft, shiftTypes, lastValidFrom, publishing, onPublish }) => {
  const today = toOpDate(new Date());
  const [validFrom, setValidFrom] = useState<string>(lastValidFrom && lastValidFrom > today ? lastValidFrom : today);
  const body = useMemo(() => draftToBody(draft, shiftTypes), [draft, shiftTypes]);
  const from = DATE.test(validFrom) ? toOpDate(validFrom) : null;
  const tooEarly = !!from && !!lastValidFrom && from < lastValidFrom;
  const empty = Object.keys(body.shifts).length === 0;

  const stats = useMemo(() => draft.groups.map(g => ({ group: g, stats: groupStats(body, g.id) })), [draft.groups, body]);
  const gaps = useMemo(() => (from ? gapsInRange(body, from, GAP_DAYS) : []), [body, from]);
  const previewDates = useMemo(() => (from ? Array.from({ length: PREVIEW_DAYS }, (_, i) => addDays(from, i)) : []), [from]);

  return (
    <div className="space-y-5">
      <div className="space-y-1.5">
        <Label htmlFor="tpl-valid-from">Vale a partir de</Label>
        <Input id="tpl-valid-from" type="date" value={validFrom} min={lastValidFrom ?? undefined} onChange={e => setValidFrom(e.target.value)} className="w-48" />
        <p className="text-xs text-muted-foreground">
          {lastValidFrom
            ? `A versão atual vale desde ${fmt(lastValidFrom)}/${lastValidFrom.slice(0, 4)}. Os dias antes da nova data não mudam.`
            : 'Primeira publicação. Os grupos passam a aparecer como turno para escolher nos usuários.'}
        </p>
        {tooEarly && <p className="text-xs text-destructive">A data precisa ser igual ou depois da versão atual.</p>}
        {from && from < body.anchor && (
          <p className="text-xs text-muted-foreground">O ciclo só começa em {fmt(body.anchor)}; antes disso os dias ficam sem escala.</p>
        )}
      </div>

      <div className="space-y-2">
        <p className="section-label">{cycleText(draft.unit, draft.length)}</p>
        <ul className="divide-y border" data-testid="publish-stats">
          {stats.map(({ group, stats: s }) => (
            <li key={group.id} className="flex flex-wrap items-center gap-x-4 gap-y-1 px-3 py-2 text-sm">
              <span className="flex min-w-0 items-center gap-2 font-semibold">
                <LucideByName name={group.icon} className="h-4 w-4 shrink-0" style={{ color: group.color }} />
                <span className="truncate">{group.name}</span>
              </span>
              <span className="text-xs text-muted-foreground">
                {s.workDays} trabalho · {s.offDays} folga{s.otherDays ? ` · ${s.otherDays} outros` : ''}
                {s.emptyDays ? ` · ${s.emptyDays} vazios` : ''} · {s.hoursPerWeek.toLocaleString('pt-BR')} h/semana
              </span>
            </li>
          ))}
        </ul>
      </div>

      {gaps.length > 0 && (
        <div className="flex gap-2 border border-amber-500 bg-amber-50 p-3 text-sm text-amber-950 dark:bg-amber-950/30 dark:text-amber-200" data-testid="publish-gaps">
          <AlertTriangle className="h-4 w-4 shrink-0" />
          <p>
            {gaps.length} {gaps.length === 1 ? 'dia' : 'dias'} sem cobertura nos próximos {GAP_DAYS} dias (ex.: {gaps.slice(0, 5).map(g => fmt(g.date)).join(', ')}).
          </p>
        </div>
      )}

      {from && !empty && (
        <div className="space-y-1">
          <p className="section-label">Prévia · {PREVIEW_DAYS} dias</p>
          <div className="max-w-full overflow-x-auto border">
            <table className="border-collapse text-[10px]">
              <thead>
                <tr>
                  <th className="sticky left-0 bg-background px-2" />
                  {previewDates.map(d => (
                    <th key={d} className="w-7 py-1 font-semibold text-muted-foreground">
                      {d.slice(8, 10)}
                      <br />
                      <span className="font-normal">{WEEKDAYS[new Date(`${d}T12:00:00`).getDay()]}</span>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {draft.groups.map(g => (
                  <tr key={g.id}>
                    <th className="sticky left-0 max-w-32 truncate bg-background px-2 text-left text-xs font-semibold">{g.name}</th>
                    {previewDates.map(d => {
                      const slot = groupSlot(body, g.id, d);
                      const snap = slot ? body.shifts[slot] : undefined;
                      return (
                        <td key={d} className="h-7 w-7 border p-0 text-center">
                          {snap && <ShiftChip code={snap.code} color={snap.color} className="h-full w-full min-w-0 px-0 text-[10px]" />}
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {empty && <p className="text-sm text-destructive">Pinte pelo menos um horário na rotação antes de publicar.</p>}

      <Button type="button" className="gap-2" disabled={!from || tooEarly || empty || publishing} onClick={() => from && onPublish(from)} data-testid="tpl-publish">
        {publishing ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />} Publicar escala
      </Button>
    </div>
  );
};

export default PublishStep;
