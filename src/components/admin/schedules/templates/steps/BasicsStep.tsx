import React from 'react';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';
import { CYCLE_LIMITS, toOpDate, type CycleUnit, type EditorDraft } from '@/domain/schedule';
import IconPicker from '../../IconPicker';
import type { EditorAction } from '../editorReducer';

export const UNIT_LABELS = {
  day: { label: 'Dias', one: 'dia', many: 'dias' },
  week: { label: 'Semanas', one: 'semana', many: 'semanas' },
  month: { label: 'Meses', one: 'mês', many: 'meses' },
} as const satisfies Record<CycleUnit, { label: string; one: string; many: string }>;

export const cycleText = (unit: CycleUnit, length: number) => `Ciclo de ${length} ${length === 1 ? UNIT_LABELS[unit].one : UNIT_LABELS[unit].many}`;

const UNIT_HELP: Record<CycleUnit, string> = {
  day: 'Um ciclo de N dias. Ex.: 6 dias = 4 de trabalho e 2 de folga.',
  week: 'Um ciclo de N semanas, começando na segunda. Ex.: semana A e semana B.',
  month: 'Um ciclo de N meses, do dia 1 ao 31. Nos meses curtos, os dias 29 a 31 são ignorados.',
};

interface Props {
  draft: EditorDraft;
  dispatch: React.Dispatch<EditorAction>;
}

const BasicsStep: React.FC<Props> = ({ draft, dispatch }) => {
  const patch = (p: Extract<EditorAction, { type: 'patch' }>['patch']) => dispatch({ type: 'patch', patch: p });

  return (
    <div className="max-w-2xl space-y-5">
      <div className="space-y-1.5">
        <Label htmlFor="tpl-name">Nome</Label>
        <div className="flex gap-2">
          <IconPicker value={draft.icon} onChange={icon => patch({ icon })} label="Ícone da escala" testId="tpl-icon" />
          <Input id="tpl-name" value={draft.name} onChange={e => patch({ name: e.target.value })} placeholder="Ex.: Escala 3 turnos" />
        </div>
      </div>

      <div className="space-y-1.5">
        <Label htmlFor="tpl-desc">Descrição</Label>
        <Textarea id="tpl-desc" rows={2} value={draft.description} onChange={e => patch({ description: e.target.value })} placeholder="Opcional" />
      </div>

      <div className="space-y-1.5">
        <Label>Unidade do ciclo</Label>
        <ToggleGroup
          type="single"
          variant="outline"
          value={draft.unit}
          onValueChange={v => v && patch({ unit: v as CycleUnit })}
          className="grid grid-cols-3"
          aria-label="Unidade do ciclo"
        >
          {(Object.keys(UNIT_LABELS) as CycleUnit[]).map(u => (
            <ToggleGroupItem key={u} value={u} className="data-[state=on]:bg-primary data-[state=on]:text-primary-foreground">
              {UNIT_LABELS[u].label}
            </ToggleGroupItem>
          ))}
        </ToggleGroup>
        <p className="text-xs text-muted-foreground">{UNIT_HELP[draft.unit]}</p>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-1.5">
          <Label htmlFor="tpl-length">Tamanho do ciclo ({UNIT_LABELS[draft.unit].many})</Label>
          <Input
            id="tpl-length"
            type="number"
            inputMode="numeric"
            min={1}
            max={CYCLE_LIMITS[draft.unit]}
            value={draft.length}
            onChange={e => patch({ length: Number(e.target.value) || 1 })}
            className="w-32"
          />
          <p className="text-xs text-muted-foreground">De 1 a {CYCLE_LIMITS[draft.unit]}.</p>
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="tpl-anchor">Data de início (dia 1 do ciclo)</Label>
          <Input
            id="tpl-anchor"
            type="date"
            value={draft.anchor}
            onChange={e => /^\d{4}-\d{2}-\d{2}$/.test(e.target.value) && patch({ anchor: toOpDate(e.target.value) })}
            className="w-48"
          />
          {draft.unit !== 'day' && (
            <p className="text-xs text-muted-foreground">{draft.unit === 'week' ? 'Vai para a segunda-feira da semana.' : 'Vai para o dia 1 do mês.'}</p>
          )}
        </div>
      </div>
    </div>
  );
};

export default BasicsStep;
