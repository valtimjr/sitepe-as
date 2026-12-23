/** Estado do editor de escalas. Cada ação gera um rascunho novo, o que deixa desfazer e refazer de graça. */
import { v4 as uuid } from 'uuid';
import {
  SHIFT_PALETTE,
  asGroupId,
  nextGroupName,
  normalizeDraft,
  slotAtPosition,
  slotCount,
  spreadOffsets,
  toOpDate,
  type DraftGroup,
  type EditorDraft,
  type GroupId,
  type ShiftTypeId,
  type Slot,
} from '@/domain/schedule';

const HISTORY_LIMIT = 100;

export interface EditorState {
  draft: EditorDraft;
  past: EditorDraft[];
  future: EditorDraft[];
  /** Há mudanças não gravadas. */
  dirty: boolean;
}

/** Linha da grade: o índice do grupo na lista. A linha 0 é a sequência base. */
export type EditorAction =
  | { type: 'reset'; draft: EditorDraft }
  | { type: 'patch'; patch: Partial<Pick<EditorDraft, 'name' | 'description' | 'icon' | 'unit' | 'length' | 'anchor'>> }
  | { type: 'addGroup' }
  | { type: 'removeGroup'; id: GroupId }
  | { type: 'updateGroup'; id: GroupId; patch: Partial<Pick<DraftGroup, 'name' | 'icon' | 'color' | 'offset'>> }
  | { type: 'setOwn'; id: GroupId; own: boolean }
  | { type: 'moveGroup'; from: number; to: number }
  | { type: 'spread' }
  /** `continueStroke`: faz parte do mesmo arraste (um só passo no desfazer). */
  | { type: 'paint'; row: number; positions: readonly number[]; slot: Slot; continueStroke?: boolean }
  | { type: 'repeat'; row: number; from: number; to: number }
  | { type: 'toggleCoverage'; id: ShiftTypeId }
  | { type: 'saved' }
  | { type: 'undo' }
  | { type: 'redo' };

export const newGroup = (groups: readonly DraftGroup[], n: number): DraftGroup => ({
  id: asGroupId(uuid()),
  name: nextGroupName(groups),
  icon: 'Users',
  color: SHIFT_PALETTE[groups.length % SHIFT_PALETTE.length].hex,
  offset: 0,
  own: false,
  pattern: Array.from({ length: n }, () => null),
});

export const newDraft = (): EditorDraft => {
  const length = 6;
  return normalizeDraft({
    name: 'Nova escala',
    description: '',
    icon: 'CalendarDays',
    unit: 'day',
    length,
    anchor: toOpDate(new Date()),
    groups: [newGroup([], length)],
    base: [],
    coverage: [],
  });
};

export const initialState = (draft: EditorDraft): EditorState => ({ draft: normalizeDraft(draft), past: [], future: [], dirty: false });

/** Sequência atual de uma linha (base, própria ou base deslocada). */
export const rowSlots = (d: EditorDraft, row: number): Slot[] => {
  const g = d.groups[row];
  const n = slotCount(d.unit, d.length);
  if (row === 0 || !g) return d.base;
  if (g.own) return g.pattern;
  return Array.from({ length: n }, (_, pos) => slotAtPosition(d, { groupId: g.id, offset: g.offset }, pos));
};

const setRow = (d: EditorDraft, row: number, slots: Slot[]): EditorDraft => {
  if (row === 0) return { ...d, base: slots };
  return { ...d, groups: d.groups.map((g, i) => (i === row ? { ...g, own: true, pattern: slots } : g)) };
};

const apply = (d: EditorDraft, action: EditorAction): EditorDraft => {
  switch (action.type) {
    case 'patch':
      return normalizeDraft({ ...d, ...action.patch });
    case 'addGroup':
      return { ...d, groups: [...d.groups, newGroup(d.groups, slotCount(d.unit, d.length))] };
    case 'removeGroup':
      return d.groups.length <= 1 ? d : { ...d, groups: d.groups.filter(g => g.id !== action.id) };
    case 'updateGroup':
      return normalizeDraft({ ...d, groups: d.groups.map(g => (g.id === action.id ? { ...g, ...action.patch } : g)) });
    case 'setOwn': {
      const row = d.groups.findIndex(g => g.id === action.id);
      if (row <= 0) return d;
      // Ao ligar, começa com a base deslocada (nada muda na tela)
      const pattern = action.own ? rowSlots(d, row) : d.groups[row].pattern;
      return { ...d, groups: d.groups.map((g, i) => (i === row ? { ...g, own: action.own, pattern } : g)) };
    }
    case 'moveGroup': {
      const groups = [...d.groups];
      const [moved] = groups.splice(action.from, 1);
      groups.splice(action.to, 0, moved);
      return { ...d, groups };
    }
    case 'spread': {
      const offsets = spreadOffsets(d.length, d.groups.length);
      return { ...d, groups: d.groups.map((g, i) => ({ ...g, own: i === 0 ? false : g.own, offset: offsets[i] })) };
    }
    case 'paint': {
      const slots = [...rowSlots(d, action.row)];
      for (const p of action.positions) if (p >= 0 && p < slots.length) slots[p] = action.slot;
      return setRow(d, action.row, slots);
    }
    case 'repeat': {
      const slots = [...rowSlots(d, action.row)];
      const from = Math.min(action.from, action.to);
      const block = slots.slice(from, Math.max(action.from, action.to) + 1);
      for (let p = from + block.length, k = 0; p < slots.length; p++, k++) slots[p] = block[k % block.length];
      return setRow(d, action.row, slots);
    }
    case 'toggleCoverage':
      return { ...d, coverage: d.coverage.includes(action.id) ? d.coverage.filter(x => x !== action.id) : [...d.coverage, action.id] };
    default:
      return d;
  }
};

export const editorReducer = (state: EditorState, action: EditorAction): EditorState => {
  switch (action.type) {
    case 'reset':
      return initialState(action.draft);
    case 'saved':
      return { ...state, dirty: false };
    case 'undo': {
      const prev = state.past[state.past.length - 1];
      if (!prev) return state;
      return { draft: prev, past: state.past.slice(0, -1), future: [state.draft, ...state.future], dirty: true };
    }
    case 'redo': {
      const [next, ...rest] = state.future;
      if (!next) return state;
      return { draft: next, past: [...state.past, state.draft], future: rest, dirty: true };
    }
    default: {
      const draft = apply(state.draft, action);
      if (draft === state.draft) return state;
      const merge = action.type === 'paint' && action.continueStroke;
      return {
        draft,
        past: merge ? state.past : [...state.past, state.draft].slice(-HISTORY_LIMIT),
        future: [],
        dirty: true,
      };
    }
  }
};
