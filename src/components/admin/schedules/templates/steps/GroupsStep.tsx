import React from 'react';
import { DndContext, KeyboardSensor, PointerSensor, TouchSensor, closestCenter, useSensor, useSensors, type DragEndEvent } from '@dnd-kit/core';
import { SortableContext, sortableKeyboardCoordinates, useSortable, verticalListSortingStrategy } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { GripVertical, PlusCircle, Shuffle, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { SHIFT_PALETTE, type DraftGroup, type EditorDraft } from '@/domain/schedule';
import { cn } from '@/lib/utils';
import IconPicker from '../../IconPicker';
import type { EditorAction } from '../editorReducer';
import { UNIT_LABELS } from './BasicsStep';

interface Props {
  draft: EditorDraft;
  dispatch: React.Dispatch<EditorAction>;
}

const GroupRow: React.FC<{ group: DraftGroup; index: number; draft: EditorDraft; dispatch: React.Dispatch<EditorAction> }> = ({ group, index, draft, dispatch }) => {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: group.id });
  const update = (patch: Extract<EditorAction, { type: 'updateGroup' }>['patch']) => dispatch({ type: 'updateGroup', id: group.id, patch });
  const unit = UNIT_LABELS[draft.unit].many;

  return (
    <li
      ref={setNodeRef}
      style={{ transform: CSS.Transform.toString(transform), transition }}
      className={cn('flex flex-col gap-3 border bg-card p-3 sm:flex-row sm:items-center', isDragging && 'z-10 shadow-lg')}
      data-testid="tpl-group"
    >
      <div className="flex min-w-0 flex-1 flex-wrap items-center gap-2">
        <button type="button" className="shrink-0 cursor-grab touch-none p-1 text-muted-foreground" aria-label={`Mover ${group.name}`} {...attributes} {...listeners}>
          <GripVertical className="h-4 w-4" />
        </button>
        <IconPicker value={group.icon} color={group.color} onChange={icon => update({ icon })} label={`Ícone de ${group.name}`} />
        <Input value={group.name} onChange={e => update({ name: e.target.value })} aria-label="Nome do grupo" className="min-w-0 flex-1 basis-32" />
        {/* No celular as cores descem para a linha de baixo em vez de estourar a largura */}
        <div className="flex shrink-0 flex-wrap gap-1.5 pl-8 sm:pl-0" role="radiogroup" aria-label={`Cor de ${group.name}`}>
          {SHIFT_PALETTE.slice(0, 6).map(c => (
            <button
              key={c.hex}
              type="button"
              role="radio"
              aria-checked={group.color === c.hex}
              aria-label={c.name}
              onClick={() => update({ color: c.hex })}
              className={cn('h-6 w-6 border sm:h-5 sm:w-5', group.color === c.hex && 'ring-2 ring-foreground ring-offset-1')}
              style={{ backgroundColor: c.hex }}
            />
          ))}
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-3">
        {index === 0 ? (
          <span className="text-xs font-semibold text-muted-foreground">Sequência base</span>
        ) : (
          <>
            <label className="flex items-center gap-2 text-xs">
              <Switch checked={group.own} onCheckedChange={own => dispatch({ type: 'setOwn', id: group.id, own })} aria-label={`Sequência própria de ${group.name}`} />
              Sequência própria
            </label>
            {!group.own && (
              <div className="flex items-center gap-1.5">
                <Label htmlFor={`offset-${group.id}`} className="text-xs">
                  Defasagem
                </Label>
                <Input
                  id={`offset-${group.id}`}
                  type="number"
                  inputMode="numeric"
                  min={0}
                  value={group.offset}
                  onChange={e => update({ offset: Number(e.target.value) || 0 })}
                  className="h-8 w-16"
                  data-testid="tpl-group-offset"
                />
                <span className="text-xs text-muted-foreground">{unit}</span>
              </div>
            )}
          </>
        )}
        <Button
          type="button"
          variant="ghost"
          size="icon"
          className="h-8 w-8"
          disabled={draft.groups.length <= 1}
          onClick={() => dispatch({ type: 'removeGroup', id: group.id })}
          aria-label={`Remover ${group.name}`}
        >
          <Trash2 className="h-4 w-4" />
        </Button>
      </div>
    </li>
  );
};

const GroupsStep: React.FC<Props> = ({ draft, dispatch }) => {
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 5 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 150, tolerance: 5 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );

  const onDragEnd = (e: DragEndEvent) => {
    if (!e.over || e.active.id === e.over.id) return;
    const from = draft.groups.findIndex(g => g.id === e.active.id);
    const to = draft.groups.findIndex(g => g.id === e.over!.id);
    if (from >= 0 && to >= 0) dispatch({ type: 'moveGroup', from, to });
  };

  return (
    <div className="space-y-4">
      <p className="text-sm text-muted-foreground">
        O Grupo 1 define a sequência base. Os outros seguem a mesma sequência com um atraso (defasagem), ou têm sequência própria.
      </p>
      <div className="flex flex-wrap gap-2">
        <Button type="button" variant="outline" className="gap-2" onClick={() => dispatch({ type: 'addGroup' })} data-testid="tpl-add-group">
          <PlusCircle className="h-4 w-4" /> Novo grupo
        </Button>
        <Button type="button" variant="outline" className="gap-2" onClick={() => dispatch({ type: 'spread' })} disabled={draft.groups.length < 2} data-testid="tpl-spread">
          <Shuffle className="h-4 w-4" /> Espalhar igualmente
        </Button>
      </div>
      <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={onDragEnd}>
        <SortableContext items={draft.groups.map(g => g.id)} strategy={verticalListSortingStrategy}>
          <ul className="space-y-2" data-testid="tpl-groups">
            {draft.groups.map((g, i) => (
              <GroupRow key={g.id} group={g} index={i} draft={draft} dispatch={dispatch} />
            ))}
          </ul>
        </SortableContext>
      </DndContext>
    </div>
  );
};

export default GroupsStep;
