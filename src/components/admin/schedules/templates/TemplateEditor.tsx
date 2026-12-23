import React, { useEffect, useReducer, useRef, useState } from 'react';
import { CalendarRange, Check, Loader2, Save, Users, Paintbrush, Send } from 'lucide-react';
import { Sheet, SheetContent, SheetDescription, SheetTitle } from '@/components/ui/sheet';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { Button } from '@/components/ui/button';
import { useCompany } from '@/context/CompanyContext';
import { invalidateShifts } from '@/hooks/useShiftAssignments';
import { draftToBody, type OpDate, type TemplateId } from '@/domain/schedule';
import { publishTemplate, saveTemplateDraft, type ScheduleTemplate, type ShiftType } from '@/services/scheduleTemplateService';
import { cn } from '@/lib/utils';
import { showError, showSuccess } from '@/utils/toast';
import { editorReducer, initialState, newDraft } from './editorReducer';
import BasicsStep from './steps/BasicsStep';
import GroupsStep from './steps/GroupsStep';
import RotationStep from './steps/RotationStep';
import PublishStep from './steps/PublishStep';

const STEPS = [
  { key: 'basics', label: 'Básico', icon: CalendarRange },
  { key: 'groups', label: 'Grupos', icon: Users },
  { key: 'rotation', label: 'Rotação', icon: Paintbrush },
  { key: 'publish', label: 'Publicar', icon: Send },
] as const;

type StepKey = (typeof STEPS)[number]['key'];

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Escala em edição (`null` = nova). */
  template: ScheduleTemplate | null;
  shiftTypes: readonly ShiftType[];
  onSaved: () => void;
}

const draftOf = (t: ScheduleTemplate | null) => t?.draft ?? { ...newDraft(), ...(t ? { name: t.name, description: t.description, icon: t.icon } : {}) };

/** Tela cheia para montar a escala: básico, grupos, rotação e publicação. */
const TemplateEditor: React.FC<Props> = ({ open, onOpenChange, template, shiftTypes, onSaved }) => {
  const { company } = useCompany();
  const [state, dispatch] = useReducer(editorReducer, template, t => initialState(draftOf(t)));
  const [step, setStep] = useState<StepKey>('basics');
  const [saving, setSaving] = useState(false);
  const [publishing, setPublishing] = useState(false);
  const [confirmClose, setConfirmClose] = useState(false);
  const idRef = useRef<TemplateId | undefined>(template?.id);

  useEffect(() => {
    if (!open) return;
    dispatch({ type: 'reset', draft: draftOf(template) });
    idRef.current = template?.id;
    setStep('basics');
  }, [open, template]);

  // Ctrl+Z / Ctrl+Shift+Z / Ctrl+Y (fora dos campos de texto)
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (!(e.ctrlKey || e.metaKey)) return;
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA') return;
      const k = e.key.toLowerCase();
      if (k === 'z' && !e.shiftKey) dispatch({ type: 'undo' });
      else if (k === 'y' || (k === 'z' && e.shiftKey)) dispatch({ type: 'redo' });
      else return;
      e.preventDefault();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open]);

  const busy = saving || publishing;

  const save = async () => {
    const id = await saveTemplateDraft(company, state.draft, idRef.current);
    idRef.current = id;
    dispatch({ type: 'saved' });
    onSaved();
    return id;
  };

  const saveDraft = async () => {
    setSaving(true);
    try {
      await save();
      showSuccess('Rascunho salvo.');
    } catch (e) {
      showError('Não foi possível salvar: ' + (e instanceof Error ? e.message : ''));
    } finally {
      setSaving(false);
    }
  };

  const publish = async (validFrom: OpDate) => {
    setPublishing(true);
    try {
      const id = await save();
      await publishTemplate(id, validFrom, draftToBody(state.draft, shiftTypes));
      invalidateShifts(company);
      onSaved();
      showSuccess('Escala publicada. Os grupos já podem ser escolhidos como turno nos usuários.');
      onOpenChange(false);
    } catch (e) {
      showError(e instanceof Error ? e.message : 'Não foi possível publicar.');
    } finally {
      setPublishing(false);
    }
  };

  const requestClose = (o: boolean) => {
    if (o || busy) return;
    if (state.dirty) setConfirmClose(true);
    else onOpenChange(false);
  };

  const lastValidFrom = template?.versions.length ? template.versions[template.versions.length - 1].validFrom : null;
  const stepIndex = STEPS.findIndex(s => s.key === step);

  return (
    <>
      <Sheet open={open} onOpenChange={requestClose}>
        <SheetContent side="right" className="flex w-full max-w-none flex-col gap-0 p-0 sm:max-w-none" data-testid="template-editor">
          <div className="flex flex-wrap items-center gap-2 border-b p-3 pr-12 sm:p-4 sm:pr-14">
            <div className="min-w-0 flex-1">
              <SheetTitle className="truncate">{state.draft.name || 'Nova escala'}</SheetTitle>
              <SheetDescription className="text-xs">{state.dirty ? 'Alterações não salvas' : template ? 'Tudo salvo' : 'Escala nova'}</SheetDescription>
            </div>
            <Button type="button" variant="outline" size="sm" className="gap-1.5" onClick={saveDraft} disabled={busy} data-testid="tpl-save-draft">
              {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />} Salvar rascunho
            </Button>
          </div>

          <nav className="flex overflow-x-auto border-b" aria-label="Passos">
            {STEPS.map((s, i) => {
              const Icon = s.icon;
              const current = s.key === step;
              return (
                <button
                  key={s.key}
                  type="button"
                  onClick={() => setStep(s.key)}
                  aria-current={current ? 'step' : undefined}
                  className={cn(
                    'flex shrink-0 items-center gap-2 border-b-2 px-4 py-3 text-sm',
                    current ? 'border-primary font-semibold text-foreground' : 'border-transparent text-muted-foreground hover:text-foreground',
                  )}
                  data-testid={`tpl-step-${s.key}`}
                >
                  <span className={cn('flex h-5 w-5 items-center justify-center text-[10px] font-bold', current ? 'bg-primary text-primary-foreground' : 'bg-muted')}>
                    {i < stepIndex ? <Check className="h-3 w-3" /> : i + 1}
                  </span>
                  <Icon className="h-4 w-4" />
                  {s.label}
                </button>
              );
            })}
          </nav>

          <div className="flex-1 overflow-y-auto overscroll-contain p-4 sm:p-6">
            {step === 'basics' && <BasicsStep draft={state.draft} dispatch={dispatch} />}
            {step === 'groups' && <GroupsStep draft={state.draft} dispatch={dispatch} />}
            {step === 'rotation' && (
              <RotationStep draft={state.draft} dispatch={dispatch} shiftTypes={shiftTypes} canUndo={state.past.length > 0} canRedo={state.future.length > 0} />
            )}
            {step === 'publish' && (
              <PublishStep draft={state.draft} shiftTypes={shiftTypes} lastValidFrom={lastValidFrom} publishing={publishing} onPublish={publish} />
            )}
          </div>

          <div className="flex gap-2 border-t bg-background p-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))] sm:p-4">
            <Button type="button" variant="outline" disabled={stepIndex === 0} onClick={() => setStep(STEPS[stepIndex - 1].key)}>
              Voltar
            </Button>
            <div className="flex-1" />
            {stepIndex < STEPS.length - 1 && (
              <Button type="button" onClick={() => setStep(STEPS[stepIndex + 1].key)} data-testid="tpl-next">
                Próximo
              </Button>
            )}
          </div>
        </SheetContent>
      </Sheet>

      <AlertDialog open={confirmClose} onOpenChange={setConfirmClose}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Sair sem salvar?</AlertDialogTitle>
            <AlertDialogDescription>As alterações desde o último rascunho salvo serão perdidas.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Continuar editando</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                setConfirmClose(false);
                onOpenChange(false);
              }}
            >
              Sair
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
};

export default TemplateEditor;
