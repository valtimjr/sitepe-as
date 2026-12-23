import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AlertTriangle } from 'lucide-react';
import { addDays, normalizeAnchor, slotCount, textOn, type EditorDraft, type ShiftTypeId, type Slot } from '@/domain/schedule';
import { cn } from '@/lib/utils';
import type { ShiftType } from '@/services/scheduleTemplateService';
import { rowSlots } from './editorReducer';

export interface GridSelection {
  row: number;
  from: number;
  to: number;
}

interface PaintGridProps {
  draft: EditorDraft;
  shiftById: ReadonlyMap<string, ShiftType>;
  /** `slot` ausente = pincel atual. */
  onPaint: (row: number, positions: number[], opts?: { continueStroke?: boolean; slot?: Slot }) => boolean;
  onBrushKey: (index: number) => void;
  selection: GridSelection | null;
  onSelection: (s: GridSelection | null) => void;
}

const WEEKDAYS = ['Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb', 'Dom'];
const CELL = 34;
const LABEL_W = 132;

interface Block {
  title: string | null;
  positions: number[];
}

const blocksOf = (d: EditorDraft): Block[] => {
  const n = slotCount(d.unit, d.length);
  if (d.unit !== 'month') return [{ title: null, positions: Array.from({ length: n }, (_, i) => i) }];
  return Array.from({ length: d.length }, (_, m) => ({ title: `Mês ${m + 1}`, positions: Array.from({ length: 31 }, (_, i) => m * 31 + i) }));
};

const headerOf = (d: EditorDraft, pos: number) => {
  if (d.unit === 'month') return { top: String((pos % 31) + 1), sub: null as string | null };
  const date = addDays(normalizeAnchor(d.unit, d.anchor), pos);
  const sub = d.unit === 'week' ? WEEKDAYS[pos % 7] : `${date.slice(8, 10)}/${date.slice(5, 7)}`;
  return { top: `D${pos + 1}`, sub };
};

/** Grade de pintura: clique, arraste, Shift + clique e teclado. Rola para o lado no celular. */
const PaintGrid: React.FC<PaintGridProps> = ({ draft, shiftById, onPaint, onBrushKey, selection, onSelection }) => {
  const rows = useMemo(() => draft.groups.map((_, i) => rowSlots(draft, i)), [draft]);
  const blocks = useMemo(() => blocksOf(draft), [draft]);
  const [focus, setFocus] = useState<{ row: number; pos: number }>({ row: 0, pos: 0 });
  const stroke = useRef<{ row: number; from: number; to: number } | null>(null);
  const anchor = useRef<{ row: number; pos: number } | null>(null);
  const cellRefs = useRef(new Map<string, HTMLDivElement>());
  const total = slotCount(draft.unit, draft.length);

  useEffect(() => {
    const end = () => {
      if (stroke.current) onSelection({ ...stroke.current });
      stroke.current = null;
    };
    window.addEventListener('pointerup', end);
    window.addEventListener('pointercancel', end);
    return () => {
      window.removeEventListener('pointerup', end);
      window.removeEventListener('pointercancel', end);
    };
  }, [onSelection]);

  const focusCell = (row: number, pos: number) => {
    const r = Math.max(0, Math.min(draft.groups.length - 1, row));
    const p = Math.max(0, Math.min(total - 1, pos));
    setFocus({ row: r, pos: p });
    cellRefs.current.get(`${r}:${p}`)?.focus();
  };

  const range = (a: number, b: number) => Array.from({ length: Math.abs(b - a) + 1 }, (_, i) => Math.min(a, b) + i);

  const down = (e: React.PointerEvent, row: number, pos: number) => {
    if (e.button !== 0) return;
    e.preventDefault();
    setFocus({ row, pos });
    if (e.shiftKey && anchor.current?.row === row) {
      const from = anchor.current.pos;
      if (onPaint(row, range(from, pos))) onSelection({ row, from: Math.min(from, pos), to: Math.max(from, pos) });
      return;
    }
    if (!onPaint(row, [pos])) return;
    anchor.current = { row, pos };
    onSelection({ row, from: pos, to: pos });
    // No toque, arrastar rola a grade; só o mouse pinta arrastando
    if (e.pointerType === 'mouse' || e.pointerType === 'pen') stroke.current = { row, from: pos, to: pos };
  };

  const enter = (row: number, pos: number) => {
    const s = stroke.current;
    if (!s || s.row !== row) return;
    onPaint(row, [pos], { continueStroke: true });
    stroke.current = { row, from: Math.min(s.from, pos), to: Math.max(s.to, pos) };
  };

  const key = (e: React.KeyboardEvent, row: number, pos: number) => {
    const moves: Record<string, [number, number]> = { ArrowLeft: [0, -1], ArrowRight: [0, 1], ArrowUp: [-1, 0], ArrowDown: [1, 0] };
    const m = moves[e.key];
    if (m) {
      e.preventDefault();
      const next = { row: row + m[0], pos: pos + m[1] };
      if (e.shiftKey && m[0] === 0) {
        const from = anchor.current?.row === row ? anchor.current.pos : pos;
        onSelection({ row, from: Math.min(from, next.pos), to: Math.max(from, next.pos) });
        if (!anchor.current || anchor.current.row !== row) anchor.current = { row, pos };
      }
      focusCell(next.row, next.pos);
      return;
    }
    if (/^[1-9]$/.test(e.key)) {
      e.preventDefault();
      onBrushKey(Number(e.key) - 1);
      return;
    }
    if (e.key === 'Delete' || e.key === 'Backspace') {
      e.preventDefault();
      onPaint(row, [pos], { slot: null });
      return;
    }
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      if (onPaint(row, [pos])) {
        anchor.current = { row, pos };
        onSelection({ row, from: pos, to: pos });
      }
    }
  };

  const coverageAt = (pos: number) => {
    const counts = new Map<ShiftTypeId, number>();
    for (const r of rows) {
      const s = r[pos];
      if (s) counts.set(s, (counts.get(s) ?? 0) + 1);
    }
    return counts;
  };

  const required = draft.coverage.filter(id => shiftById.has(id));

  return (
    <div className="space-y-4" data-testid="paint-grid">
      {draft.unit === 'month' && (
        <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
          <AlertTriangle className="h-3.5 w-3.5 shrink-0" /> Os dias 29 a 31 só valem nos meses que têm esses dias.
        </p>
      )}
      {blocks.map((block, bi) => (
        <div key={bi} className="space-y-1">
          {block.title && <p className="section-label">{block.title}</p>}
          <div className="max-w-full overflow-x-auto overscroll-x-contain border" data-testid="paint-grid-scroll">
            <div
              role="grid"
              aria-label={block.title ? `Ciclo · ${block.title}` : 'Ciclo'}
              className="grid w-max select-none"
              style={{ gridTemplateColumns: `${LABEL_W}px repeat(${block.positions.length}, ${CELL}px)` }}
            >
              <div role="row" className="contents">
                <span className="sticky left-0 z-10 border-b border-r bg-background" />
                {block.positions.map(pos => {
                  const h = headerOf(draft, pos);
                  const short = draft.unit === 'month' && pos % 31 >= 28;
                  return (
                    <span
                      key={pos}
                      role="columnheader"
                      className={cn('flex flex-col items-center justify-center border-b py-1 text-[10px] font-semibold leading-tight text-muted-foreground', short && 'italic text-amber-700 dark:text-amber-400')}
                    >
                      {h.top}
                      {h.sub && <span className="font-normal">{h.sub}</span>}
                    </span>
                  );
                })}
              </div>

              {draft.groups.map((g, row) => {
                const faded = row > 0 && !g.own;
                return (
                  <div role="row" key={g.id} className="contents">
                    <span role="rowheader" className="sticky left-0 z-10 flex items-center gap-1.5 truncate border-r bg-background px-2 text-xs font-semibold">
                      <span className="h-2.5 w-2.5 shrink-0" style={{ backgroundColor: g.color }} />
                      <span className="truncate">{g.name}</span>
                      {faded && <span className="shrink-0 text-[10px] font-normal text-muted-foreground">+{g.offset}</span>}
                    </span>
                    {block.positions.map(pos => {
                      const slot = rows[row][pos];
                      const t = slot ? shiftById.get(slot) : undefined;
                      const isFocus = focus.row === row && focus.pos === pos;
                      const selected = selection && selection.row === row && pos >= selection.from && pos <= selection.to;
                      return (
                        <div
                          key={pos}
                          ref={el => {
                            if (el) cellRefs.current.set(`${row}:${pos}`, el);
                            else cellRefs.current.delete(`${row}:${pos}`);
                          }}
                          role="gridcell"
                          tabIndex={isFocus ? 0 : -1}
                          aria-label={`${g.name}, ${headerOf(draft, pos).top}: ${t ? t.name : 'vazio'}`}
                          aria-selected={!!selected}
                          onPointerDown={e => down(e, row, pos)}
                          onPointerEnter={() => enter(row, pos)}
                          onKeyDown={e => key(e, row, pos)}
                          onFocus={() => setFocus({ row, pos })}
                          className={cn(
                            'flex h-[34px] cursor-pointer items-center justify-center border-b border-r text-[11px] font-bold outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-foreground',
                            !t && 'bg-muted/30',
                            faded && 'opacity-50',
                            selected && 'shadow-[inset_0_0_0_2px_hsl(var(--primary))]',
                          )}
                          style={t ? { backgroundColor: t.color, color: textOn(t.color) } : undefined}
                          data-testid={`cell-${row}-${pos}`}
                          data-slot={slot ?? ''}
                        >
                          {t?.short_code}
                        </div>
                      );
                    })}
                  </div>
                );
              })}

              <div role="row" className="contents">
                <span className="sticky left-0 z-10 flex items-center bg-background px-2 text-[10px] font-semibold text-muted-foreground">Cobertura</span>
                {block.positions.map(pos => {
                  const counts = coverageAt(pos);
                  const ids = [...new Set([...required, ...counts.keys()])];
                  const missing = required.some(id => !counts.get(id));
                  return (
                    <span
                      key={pos}
                      className={cn('flex flex-col items-center gap-0.5 py-1 text-[9px] leading-tight', missing && 'bg-amber-100 text-amber-950 dark:bg-amber-950/40 dark:text-amber-200')}
                      title={ids.map(id => `${shiftById.get(id)?.short_code ?? '?'}: ${counts.get(id) ?? 0}`).join(' · ')}
                      data-testid={`coverage-${pos}`}
                      data-missing={missing || undefined}
                    >
                      {ids.map(id => (
                        <span key={id} className={cn(!counts.get(id) && 'font-bold')}>
                          {!counts.get(id) && '⚠'}
                          {shiftById.get(id)?.short_code ?? '?'}:{counts.get(id) ?? 0}
                        </span>
                      ))}
                    </span>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      ))}
    </div>
  );
};

export default PaintGrid;
