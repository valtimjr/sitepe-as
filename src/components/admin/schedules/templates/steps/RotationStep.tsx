import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Eraser, Redo2, Repeat, Undo2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import type { EditorDraft, Slot } from '@/domain/schedule';
import { cn } from '@/lib/utils';
import type { ShiftType } from '@/services/scheduleTemplateService';
import ShiftChip from '../../ShiftChip';
import PaintGrid, { type GridSelection } from '../PaintGrid';
import type { EditorAction } from '../editorReducer';

interface Props {
  draft: EditorDraft;
  dispatch: React.Dispatch<EditorAction>;
  shiftTypes: readonly ShiftType[];
  canUndo: boolean;
  canRedo: boolean;
}

/** Pinta a sequência de cada grupo com os horários da biblioteca. */
const RotationStep: React.FC<Props> = ({ draft, dispatch, shiftTypes, canUndo, canRedo }) => {
  const active = useMemo(() => shiftTypes.filter(t => !t.archived_at), [shiftTypes]);
  const shiftById = useMemo(() => new Map<string, ShiftType>(shiftTypes.map(t => [t.id, t])), [shiftTypes]);
  // Pincel: um horário ou `null` (borracha)
  const [brush, setBrush] = useState<Slot>(active[0]?.id ?? null);
  const [selection, setSelection] = useState<GridSelection | null>(null);

  useEffect(() => {
    if (brush && !active.some(t => t.id === brush)) setBrush(active[0]?.id ?? null);
  }, [active, brush]);

  const palette: Slot[] = useMemo(() => [...active.map(t => t.id), null], [active]);

  const onPaint = useCallback(
    (row: number, positions: number[], opts?: { continueStroke?: boolean; slot?: Slot }) => {
      dispatch({ type: 'paint', row, positions, slot: opts?.slot !== undefined ? opts.slot : brush, continueStroke: opts?.continueStroke });
      return true;
    },
    [dispatch, brush],
  );

  const onBrushKey = useCallback((i: number) => i < palette.length && setBrush(palette[i]), [palette]);

  const sel = selection && selection.row < draft.groups.length ? selection : null;
  const selPositions = sel ? Array.from({ length: sel.to - sel.from + 1 }, (_, i) => sel.from + i) : [];
  const workTypes = active.filter(t => t.kind === 'work');

  if (!active.length) {
    return (
      <p className="border border-dashed p-6 text-center text-sm text-muted-foreground" data-testid="rotation-no-types">
        Nenhum horário cadastrado. Crie os horários na aba "Horários" antes de montar a rotação.
      </p>
    );
  }

  return (
    <div className="space-y-4">
      <div className="space-y-2">
        <p className="text-sm text-muted-foreground">
          Escolha um horário e clique nas células. Arraste com o mouse para pintar vários dias, ou use Shift + clique para pintar um intervalo. Teclas 1–9 trocam o pincel.
        </p>
        <div className="flex flex-wrap gap-1.5" role="radiogroup" aria-label="Pincel" data-testid="rotation-brushes">
          {active.map((t, i) => (
            <button
              key={t.id}
              type="button"
              role="radio"
              aria-checked={brush === t.id}
              onClick={() => setBrush(t.id)}
              className={cn('flex items-center gap-1.5 border px-2 py-1 text-xs', brush === t.id ? 'border-foreground bg-muted font-semibold' : 'border-border')}
              title={i < 9 ? `Tecla ${i + 1}` : undefined}
              data-testid={`brush-${t.short_code}`}
            >
              <ShiftChip code={t.short_code} color={t.color} />
              {t.name}
            </button>
          ))}
          <button
            type="button"
            role="radio"
            aria-checked={brush === null}
            onClick={() => setBrush(null)}
            className={cn('flex items-center gap-1.5 border px-2 py-1 text-xs', brush === null ? 'border-foreground bg-muted font-semibold' : 'border-border')}
            data-testid="brush-eraser"
          >
            <Eraser className="h-4 w-4" /> Apagar
          </button>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <Button type="button" variant="outline" size="sm" className="gap-1.5" onClick={() => dispatch({ type: 'undo' })} disabled={!canUndo} aria-label="Desfazer">
          <Undo2 className="h-4 w-4" /> Desfazer
        </Button>
        <Button type="button" variant="outline" size="sm" className="gap-1.5" onClick={() => dispatch({ type: 'redo' })} disabled={!canRedo} aria-label="Refazer">
          <Redo2 className="h-4 w-4" /> Refazer
        </Button>
        <span className="mx-1 h-6 w-px bg-border" />
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="gap-1.5"
          disabled={!sel}
          onClick={() => sel && dispatch({ type: 'repeat', row: sel.row, from: sel.from, to: sel.to })}
          data-testid="rotation-repeat"
        >
          <Repeat className="h-4 w-4" /> Repetir seleção até o fim
        </Button>
        <Button type="button" variant="outline" size="sm" className="gap-1.5" disabled={!sel} onClick={() => sel && onPaint(sel.row, selPositions, { slot: null })}>
          <Eraser className="h-4 w-4" /> Limpar seleção
        </Button>
        {sel && (
          <span className="text-xs text-muted-foreground">
            {draft.groups[sel.row]?.name}: {sel.to - sel.from + 1} {sel.to === sel.from ? 'célula' : 'células'}
          </span>
        )}
      </div>

      <PaintGrid draft={draft} shiftById={shiftById} onPaint={onPaint} onBrushKey={onBrushKey} selection={sel} onSelection={setSelection} />

      <p className="text-xs text-muted-foreground">Pintar um grupo que segue a base liga a sequência própria dele.</p>

      {workTypes.length > 0 && (
        <div className="space-y-2 border p-3">
          <p className="text-sm font-semibold">Precisa ter alguém</p>
          <p className="text-xs text-muted-foreground">Marque os horários que não podem ficar sem ninguém. Os dias sem cobertura ficam destacados.</p>
          <div className="flex flex-wrap gap-3">
            {workTypes.map(t => (
              <label key={t.id} className="flex items-center gap-2 text-sm">
                <Checkbox
                  checked={draft.coverage.includes(t.id)}
                  onCheckedChange={() => dispatch({ type: 'toggleCoverage', id: t.id })}
                  aria-label={`Cobertura de ${t.name}`}
                />
                <ShiftChip code={t.short_code} color={t.color} /> {t.name}
              </label>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};

export default RotationStep;
