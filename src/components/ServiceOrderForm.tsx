"use client";

import React, { useState, useEffect, useReducer, useRef, useLayoutEffect, useMemo } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { getAfsFromService, Af } from '@/services/partListService';
import AfSearchInput from './AfSearchInput';
import { showError } from '@/utils/toast';
import { Save, XCircle, Truck, Check, X, UtensilsCrossed } from 'lucide-react';
import { Textarea } from '@/components/ui/textarea';
import { ServiceOrderData } from '@/types/supabase';
import { v4 as uuidv4 } from 'uuid';
import { useCompany } from '@/context/CompanyContext';
import { cn } from '@/lib/utils';
import { Checkbox } from '@/components/ui/checkbox';
import { Switch } from '@/components/ui/switch';
import { useSession } from '@/components/SessionContextProvider';
import { plannedLunchMinutes, validateTimesAgainstShift } from '@/services/shiftService';
import { useShiftAssignments } from '@/hooks/useShiftAssignments';
import { formatLunch, lunchExcess, lunchUsedMinutes, spanMinutes, suggestLunchEnd } from '@/domain/schedule';
import { useIsCompact } from '@/hooks/use-compact';
import { useKeyboardOpen } from '@/hooks/useKeyboardOpen';
import OsTypeToggle, { type OsKind } from '@/components/service-orders/OsTypeToggle';
import OsPartsSection, { partsReducer } from '@/components/service-orders/OsPartsSection';
import OsPanelParts from '@/components/service-orders/desktop/OsPanelParts';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";

interface ServiceOrderFormProps {
  initialData: ServiceOrderData | null;
  onSave: (data: ServiceOrderData) => void;
  onCancel: () => void;
  existingOsList?: ServiceOrderData[];
  selectedDate: Date;
  /** Hora de início sugerida para uma OS nova (ação "Nova OS a partir de..."). */
  initialStartTime?: string;
  /** Hora final sugerida para uma OS nova (ex.: registrar OS numa espera). */
  initialEndTime?: string;
  /** Avisa se há alterações não salvas (para pedir confirmação ao fechar). */
  onDirtyChange?: (dirty: boolean) => void;
  /** "sheet": gaveta do celular. "panel": coluna ao lado da lista no computador. */
  variant?: 'sheet' | 'panel';
}

const nowHHMM = () => {
  const d = new Date();
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
};

const TIME_REGEX = /^([0-1]?[0-9]|2[0-3]):[0-5][0-9]$/;

/** Fade curto para os blocos que aparecem ao trocar OS / Percurso / Almoço. */
const REVEAL = 'animate-in fade-in duration-200 motion-reduce:animate-none';

const toMinutes = (time: string) => {
  const [h, m] = time.split(':').map(Number);
  return h * 60 + m;
};

/** Duração entre dois horários (passa da meia-noite), ex.: "2h30" ou "45min". */
const formatSpan = (start: string, end: string) => {
  if (!TIME_REGEX.test(start) || !TIME_REGEX.test(end)) return '';
  let minutes = toMinutes(end) - toMinutes(start);
  if (minutes < 0) minutes += 24 * 60;
  if (minutes === 0) return '';
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  if (!h) return `${m}min`;
  return m ? `${h}h${String(m).padStart(2, '0')}` : `${h}h`;
};

/** Rola até o campo e dá foco nele (ou no primeiro campo dentro do bloco). */
const focusField = (el: HTMLElement | null) => {
  if (!el) return;
  el.scrollIntoView({ block: 'center', behavior: 'smooth' });
  const target = el.matches('input, textarea') ? el : el.querySelector<HTMLElement>('input, textarea');
  target?.focus({ preventScroll: true });
};

/** Dica do almoço: sugestão do Fim e quanto falta do previsto no dia. */
const LunchHint: React.FC<{ suggested: boolean; planned: number; used: number }> = ({ suggested, planned, used }) => (
  <p className="text-xs text-muted-foreground" id="lunch-suggested" data-testid="lunch-hint">
    {suggested && <span className="font-semibold text-amber-600 dark:text-amber-400">Sugerido — confira. </span>}
    {planned > 0
      ? <>Previsto <span className="tabular-nums">{formatLunch(planned)}</span>{used > 0 && <> · já usado <span className="tabular-nums">{formatLunch(used)}</span></>}</>
      : 'Sem escala neste dia: informe o início e o fim.'}
  </p>
);

const SectionTitle: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <h3 className="text-xs font-bold uppercase tracking-wide text-muted-foreground">{children}</h3>
);

const ServiceOrderForm: React.FC<ServiceOrderFormProps> = ({
  initialData,
  onSave,
  onCancel,
  existingOsList,
  selectedDate,
  initialStartTime,
  initialEndTime,
  onDirtyChange,
  variant = 'sheet',
}) => {
  const isCompact = useIsCompact();
  const isPanel = variant === 'panel';
  const formRef = useRef<HTMLFormElement>(null);
  const keyboardOpen = useKeyboardOpen();
  const { company } = useCompany();
  const { profile } = useSession();
  
  const { ref: scheduleRef } = useShiftAssignments();

  const [isConfirmDialogOpen, setIsConfirmDialogOpen] = useState(false);
  const [validationInfo, setValidationInfo] = useState<{ shiftRangeStr: string; offTime: string } | null>(null);

  const [af, setAf] = useState('');
  const [os, setOs] = useState('');
  const [horaInicio, setHoraInicio] = useState('');
  const [horaFinal, setHoraFinal] = useState('');
  const [servicoExecutado, setServicoExecutado] = useState('');
  const [parts, dispatchParts] = useReducer(partsReducer, []);
  const [kind, setKind] = useState<OsKind>('os');
  const isPercurso = kind === 'percurso';
  const isAlmoco = kind === 'almoco';
  /** Percurso e Almoço não têm OS, serviço, peças nem agregado. */
  const isSimple = kind !== 'os';
  const [suggestedEnd, setSuggestedEnd] = useState<string | null>(null);
  const [lunchConfirm, setLunchConfirm] = useState<{ total: number; planned: number } | null>(null);
  const [isAgregado, setIsAgregado] = useState(false);
  const [numeroAgregado, setNumeroAgregado] = useState('');
  const [agregadoError, setAgregadoError] = useState(false);
  const [partsError, setPartsError] = useState(false);

  // Refs para rolar até o campo com erro
  const afFieldRef = useRef<HTMLDivElement>(null);
  const agregadoInputRef = useRef<HTMLInputElement>(null);
  const horaInicioRef = useRef<HTMLInputElement>(null);
  const horaFinalRef = useRef<HTMLInputElement>(null);
  const partsRef = useRef<HTMLDivElement>(null);
  const servicoRef = useRef<HTMLTextAreaElement>(null);

  const [availableAfs, setAvailableAfs] = useState<Af[]>([]);

  useEffect(() => {
    const loadAfs = async () => {
      const data = await getAfsFromService(company);
      setAvailableAfs(data);
    };
    loadAfs();
    
    if (initialData) {
      setAf(initialData.af);
      setOs(initialData.os || '');
      setHoraInicio(initialData.hora_inicio || '');
      setHoraFinal(initialData.hora_final || '');
      setServicoExecutado(initialData.servico_executado || '');
      dispatchParts({ type: 'reset', parts: initialData.parts || [] });
      setKind(initialData.is_almoco ? 'almoco' : initialData.is_percurso ? 'percurso' : 'os');
      setIsAgregado(!initialData.is_percurso && !initialData.is_almoco && !!initialData.agregado);
      setNumeroAgregado(!initialData.is_percurso && !initialData.is_almoco ? (initialData.numero_agregado || '') : '');
    } else {
      setKind('os');
      setIsAgregado(false);
      setNumeroAgregado('');
      if (initialStartTime) setHoraInicio(initialStartTime);
      if (initialEndTime) setHoraFinal(initialEndTime);
    }
  }, [initialData, company, initialStartTime, initialEndTime]);

  // Painel: foco no primeiro campo ao abrir
  useEffect(() => {
    if (!isPanel) return;
    const t = setTimeout(() => {
      formRef.current?.querySelector<HTMLInputElement>('#af-input')?.focus({ preventScroll: true });
    }, 50);
    return () => clearTimeout(t);
  }, [isPanel]);

  useEffect(() => {
    if (isSimple) {
      setIsAgregado(false);
      setNumeroAgregado('');
      setAgregadoError(false);
    }
  }, [isSimple]);

  // Almoço: previsto na escala do dia e o que já foi usado (sem o item em edição)
  const plannedLunch = useMemo(() => plannedLunchMinutes(selectedDate, scheduleRef), [selectedDate, scheduleRef]);
  const usedLunch = useMemo(() => lunchUsedMinutes(existingOsList ?? [], initialData?.id), [existingOsList, initialData?.id]);

  /** Sugere o Fim do almoço (sem salvar) quando o Fim está vazio ou ainda é a sugestão anterior. */
  const suggestEnd = (start: string, currentEnd: string) => {
    if (currentEnd && currentEnd !== suggestedEnd) return;
    const s = suggestLunchEnd(start, plannedLunch, usedLunch);
    if (!s) return;
    setHoraFinal(s);
    setSuggestedEnd(s);
  };

  const handleStartChange = (value: string) => {
    setHoraInicio(value);
    if (isAlmoco) suggestEnd(value, horaFinal);
  };

  const handleKindChange = (next: OsKind) => {
    setKind(next);
    if (next === 'almoco' && horaInicio) suggestEnd(horaInicio, horaFinal);
  };

  const isEndSuggested = isAlmoco && !!suggestedEnd && horaFinal === suggestedEnd;

  // Alterações não salvas: compara com o estado inicial
  const initialSnapshot = useMemo(() => {
    const p = !!initialData?.is_percurso || !!initialData?.is_almoco;
    return JSON.stringify([
      initialData?.is_almoco ? 'almoco' : initialData?.is_percurso ? 'percurso' : 'os',
      initialData?.af || '',
      initialData?.os || '',
      initialData ? initialData.hora_inicio || '' : initialStartTime || '',
      initialData ? initialData.hora_final || '' : initialEndTime || '',
      initialData?.servico_executado || '',
      initialData?.parts || [],
      !p && !!initialData?.agregado,
      !p ? initialData?.numero_agregado || '' : '',
    ]);
  }, [initialData, initialStartTime, initialEndTime]);
  const currentSnapshot = JSON.stringify([
    kind, af, os, horaInicio, horaFinal, servicoExecutado, parts, isAgregado, numeroAgregado,
  ]);
  const isDirty = currentSnapshot !== initialSnapshot;
  useEffect(() => {
    onDirtyChange?.(isDirty);
  }, [isDirty, onDirtyChange]);

  // Caixa do serviço cresce com o texto (celular)
  useLayoutEffect(() => {
    const el = servicoRef.current;
    if (!el || !isCompact) return;
    el.style.height = 'auto';
    el.style.height = `${el.scrollHeight}px`;
  }, [servicoExecutado, isCompact, isSimple]);

  const checkTimeOverlap = (
    horaInicioA: string,
    horaFinalA: string,
    horaInicioB: string,
    horaFinalB: string
  ): boolean => {
    if (!horaInicioA || !horaFinalA || !horaInicioB || !horaFinalB) return false;

    let startA = toMinutes(horaInicioA);
    let endA = toMinutes(horaFinalA);
    let startB = toMinutes(horaInicioB);
    let endB = toMinutes(horaFinalB);

    if (endA < startA) endA += 24 * 60;
    if (endB < startB) endB += 24 * 60;

    const overlaps = (s1: number, e1: number, s2: number, e2: number) => {
      return Math.max(s1, s2) < Math.min(e1, e2);
    };

    if (overlaps(startA, endA, startB, endB)) return true;
    if (overlaps(startA, endA, startB + 24 * 60, endB + 24 * 60)) return true;
    if (overlaps(startA + 24 * 60, endA + 24 * 60, startB, endB)) return true;

    return false;
  };

  const buildServiceOrderObject = (): ServiceOrderData => {
    // Se já tinha um crachá no registro existente, preserva.
    // Caso contrário (registro antigo ou novo), usa o crachá do profile.
    const crachaToSave = initialData?.cracha || profile?.badge || "";

    return {
      id: initialData?.id || uuidv4(),
      cracha: crachaToSave,
      af: isAlmoco ? "" : af || "",
      os: isSimple ? "" : os,
      hora_inicio: horaInicio,
      hora_final: horaFinal,
      servico_executado: isAlmoco ? "Almoço" : isPercurso ? "Percurso" : servicoExecutado,
      parts: isSimple ? [] : parts,
      is_percurso: isPercurso,
      ...(isAlmoco ? { is_almoco: true } : {}),
      agregado: !isSimple && isAgregado,
      numero_agregado: (!isSimple && isAgregado) ? numeroAgregado.trim() : null
    };
  };

  const handleConfirmSave = () => {
    setIsConfirmDialogOpen(false);
    onSave(buildServiceOrderObject());
  };

  /** Validação do turno e salvamento (depois das outras checagens). */
  const validateShiftAndSave = () => {
    if (horaInicio || horaFinal) {
      // Usando a data operacional (selectedDate) e o turno vigente nela (histórico)
      const validation = validateTimesAgainstShift(horaInicio, horaFinal, selectedDate, scheduleRef);
      if (!validation.isValid) {
        setValidationInfo({
          shiftRangeStr: validation.shiftRangeStr || 'Folga',
          offTime: validation.offTime || ''
        });
        setIsConfirmDialogOpen(true);
        return;
      }
    }
    onSave(buildServiceOrderObject());
  };

  const handleConfirmLunch = () => {
    setLunchConfirm(null);
    validateShiftAndSave();
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();

    // 1. Validar campos obrigatórios e compatibilidade com Agregado
    if (isSimple && isAgregado) {
      showError('Percurso e almoço não podem possuir agregado.');
      return;
    }

    if (!isSimple && isAgregado && !numeroAgregado.trim()) {
      setAgregadoError(true);
      showError('Informe o Nº Agregado para continuar.');
      focusField(agregadoInputRef.current);
      return;
    }

    if (!isSimple && !af) {
      showError('O número do AF é obrigatório.');
      focusField(afFieldRef.current);
      return;
    }

    if (!isSimple && parts.some(p => !(p.quantidade > 0))) {
      setPartsError(true);
      showError('Informe a quantidade de todas as peças.');
      focusField(partsRef.current);
      return;
    }
    setPartsError(false);

    if (isAlmoco && (!TIME_REGEX.test(horaInicio) || !TIME_REGEX.test(horaFinal))) {
      showError('Informe o início e o fim do almoço.');
      focusField(!TIME_REGEX.test(horaInicio) ? horaInicioRef.current : horaFinalRef.current);
      return;
    }

    // 2. Validar formato das horas
    if (horaInicio && !TIME_REGEX.test(horaInicio)) {
      showError('O horário de início deve estar no formato de horas válido (HH:MM).');
      focusField(horaInicioRef.current);
      return;
    }
    if (horaFinal && !TIME_REGEX.test(horaFinal)) {
      showError('O horário de término deve estar no formato de horas válido (HH:MM).');
      focusField(horaFinalRef.current);
      return;
    }

    // 3. Validar conflitos já existentes no sistema (sobreposição de horário)
    if (horaInicio && horaFinal && existingOsList) {
      const hasConflict = existingOsList.some(item => {
        if (initialData && item.id === initialData.id) return false;
        return checkTimeOverlap(horaInicio, horaFinal, item.hora_inicio, item.hora_final);
      });
      if (hasConflict) {
        showError('Há uma sobreposição de horários com outra Ordem de Serviço ou Percurso já existente nesta data.');
        focusField(horaInicioRef.current);
        return;
      }
    }

    // 4. Almoço acima do previsto no dia
    if (isAlmoco) {
      const { total, exceeds } = lunchExcess(plannedLunch, usedLunch, spanMinutes(horaInicio, horaFinal));
      if (exceeds) {
        setLunchConfirm({ total, planned: plannedLunch });
        return;
      }
    }

    // 5. Validar horário do turno e salvar
    validateShiftAndSave();
  };

  /** Enter num campo (celular) vai para o próximo campo em vez de enviar o formulário. */
  const handleEnterNext = (e: React.KeyboardEvent<HTMLFormElement>) => {
    const target = e.target as HTMLElement;
    if (e.key !== 'Enter' || target.tagName !== 'INPUT' || !e.currentTarget.contains(target)) return;
    e.preventDefault();
    const fields = Array.from(
      e.currentTarget.querySelectorAll<HTMLElement>('input:not([type="hidden"]):not([disabled]), textarea'),
    ).filter(el => el.offsetParent !== null);
    const next = fields[fields.indexOf(target) + 1];
    if (next) next.focus();
    else target.blur();
  };

  const duration = formatSpan(horaInicio, horaFinal);
  const partsSubtitle = af ? `AF ${af}${os ? ` · OS ${os}` : ''}` : 'Nova OS';

  const footer = (
    <div
      className={cn(
        "flex gap-3",
        isCompact
          ? cn(
              "sticky bottom-0 z-10 -mx-6 border-t bg-background px-6 pt-3",
              keyboardOpen ? "pb-3" : "pb-[calc(0.75rem+env(safe-area-inset-bottom))]",
            )
          : "pt-4"
      )}
      data-testid="os-form-footer"
    >
      <Button type="button" variant="outline" className={cn("flex-1", isCompact && "h-12 text-base")} onClick={onCancel}>
        <XCircle className="h-4 w-4 mr-2" /> Cancelar
      </Button>
      <Button type="submit" className={cn("flex-1", isCompact && "h-12 text-base")}>
        <Save className="h-4 w-4 mr-2" /> {isAlmoco ? 'Salvar almoço' : 'Salvar OS'}
      </Button>
    </div>
  );

  const compactForm = (
    <form onSubmit={handleSubmit} onKeyDown={handleEnterNext} className="space-y-6" noValidate>
      <div className="space-y-3">
        <OsTypeToggle value={kind} onChange={handleKindChange} />
        {!isSimple && (
          <div className={cn(REVEAL, "rounded-lg border px-3 bg-blue-50/40 dark:bg-blue-950/10 border-blue-100 dark:border-blue-900/30")}>
            <div className="flex items-center justify-between min-h-12">
              <Label htmlFor="is-agregado" className="flex items-center gap-2 text-base font-medium cursor-pointer">
                <Truck className="h-4 w-4 text-blue-600" /> Agregado
              </Label>
              <Switch
                id="is-agregado"
                checked={isAgregado}
                onCheckedChange={(checked) => {
                  setIsAgregado(checked);
                  setAgregadoError(false);
                }}
                className="data-[state=checked]:bg-blue-600"
              />
            </div>
            {isAgregado && (
              <div className={cn(REVEAL, "pb-3 space-y-1.5")}>
                <Label htmlFor="numero-agregado">
                  Nº Agregado <span className="text-destructive">*</span>
                </Label>
                <Input
                  id="numero-agregado"
                  ref={agregadoInputRef}
                  value={numeroAgregado}
                  inputMode="numeric"
                  enterKeyHint="next"
                  autoComplete="off"
                  aria-invalid={agregadoError}
                  aria-describedby={agregadoError ? 'numero-agregado-error' : undefined}
                  onChange={(e) => {
                    setNumeroAgregado(e.target.value);
                    setAgregadoError(false);
                  }}
                  placeholder="Ex: 123456"
                  className={cn("h-11 text-base", agregadoError && "border-destructive focus-visible:ring-destructive")}
                />
                {agregadoError && (
                  <p id="numero-agregado-error" className="text-sm text-destructive">
                    Informe o Nº Agregado para continuar.
                  </p>
                )}
              </div>
            )}
          </div>
        )}
      </div>

      {!isAlmoco && (
      <section className={cn(REVEAL, "space-y-3")}>
        <SectionTitle>Identificação</SectionTitle>
        <div ref={afFieldRef} className="space-y-1.5">
          <Label htmlFor="af-input">
            AF {!isSimple && <span className="text-destructive">*</span>}
          </Label>
          <AfSearchInput
            value={af}
            onChange={setAf}
            onSelectAf={setAf}
            availableAfs={availableAfs}
            inputProps={{ className: 'h-11 text-base', enterKeyHint: 'next' }}
          />
        </div>
        {!isSimple && (
          <div className={cn(REVEAL, "space-y-1.5")}>
            <Label htmlFor="os-number">Nº OS</Label>
            <Input
              id="os-number"
              value={os}
              onChange={e => setOs(e.target.value)}
              placeholder="Ex: 45001"
              inputMode="numeric"
              enterKeyHint="next"
              autoComplete="off"
              className="h-11 text-base"
            />
          </div>
        )}
      </section>
      )}

      <section className="space-y-3">
        <SectionTitle>{isAlmoco ? 'Almoço' : 'Horário'}</SectionTitle>
        <div className="flex items-end gap-2">
          <div className="flex-1 min-w-0 space-y-1.5">
            <Label htmlFor="hora-inicio">Início</Label>
            <Input
              id="hora-inicio"
              ref={horaInicioRef}
              type="time"
              value={horaInicio}
              onChange={e => handleStartChange(e.target.value)}
              className="h-11 text-base"
            />
          </div>
          <span className="pb-3 text-muted-foreground" aria-hidden="true">→</span>
          <div className="flex-1 min-w-0 space-y-1.5">
            <Label htmlFor="hora-final">Fim</Label>
            <Input
              id="hora-final"
              ref={horaFinalRef}
              type="time"
              value={horaFinal}
              onChange={e => setHoraFinal(e.target.value)}
              aria-describedby={isEndSuggested ? 'lunch-suggested' : undefined}
              className={cn("h-11 text-base", isEndSuggested && "border-dashed border-amber-500 bg-amber-50/40 dark:bg-amber-950/10")}
            />
          </div>
          <div
            className="w-14 shrink-0 pb-3 text-right text-sm font-semibold tabular-nums text-muted-foreground"
            data-testid="os-duration"
            aria-label={duration ? `Duração ${duration}` : undefined}
          >
            {duration || '—'}
          </div>
        </div>
        {isAlmoco && <LunchHint suggested={isEndSuggested} planned={plannedLunch} used={usedLunch} />}
      </section>

      {!isSimple && (
        <>
          <section className={cn(REVEAL, "space-y-3")}>
            <SectionTitle>
              <label htmlFor="servico-executado">Serviço</label>
            </SectionTitle>
            <Textarea
              id="servico-executado"
              ref={servicoRef}
              value={servicoExecutado}
              onChange={e => setServicoExecutado(e.target.value)}
              placeholder="Descreva o trabalho realizado..."
              rows={2}
              className="min-h-0 resize-none overflow-hidden text-base"
            />
          </section>

          <div ref={partsRef} className={REVEAL}>
            <OsPartsSection parts={parts} dispatch={dispatchParts} subtitle={partsSubtitle} hasError={partsError} />
          </div>
        </>
      )}

      {footer}
    </form>
  );

  /** Ctrl+Enter salva; Enter sozinho num campo não envia o formulário. */
  const handlePanelKeyDown = (e: React.KeyboardEvent<HTMLFormElement>) => {
    if (e.key !== 'Enter') return;
    if (e.ctrlKey || e.metaKey) {
      e.preventDefault();
      formRef.current?.requestSubmit();
      return;
    }
    if ((e.target as HTMLElement).tagName === 'INPUT') e.preventDefault();
  };

  const panelSubtitle = isAlmoco ? 'Intervalo de almoço' : af ? `AF ${af}${!isSimple && os ? ` · OS ${os}` : ''}` : 'Preencha os dados abaixo';

  const panelForm = (
    <form
      ref={formRef}
      onSubmit={handleSubmit}
      onKeyDown={handlePanelKeyDown}
      className="flex min-h-0 flex-1 flex-col animate-in fade-in duration-150"
      noValidate
      data-testid="os-panel-form"
    >
      <div className="flex items-start gap-2 border-b px-4 py-3">
        <div className="min-w-0 flex-1">
          <h2 className="font-heading text-base font-extrabold text-primary">
            {isAlmoco ? (initialData ? 'Editar almoço' : 'Novo almoço') : initialData ? 'Editar Ordem de Serviço' : 'Nova Ordem de Serviço'}
          </h2>
          <p className="truncate text-xs text-muted-foreground" data-testid="os-panel-subtitle">{panelSubtitle}</p>
        </div>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          className="h-8 w-8 shrink-0 rounded-none"
          onClick={onCancel}
          aria-label="Fechar painel"
        >
          <X className="h-4 w-4" />
        </Button>
      </div>

      <div className="min-h-0 flex-1 space-y-4 overflow-y-auto px-4 py-4">
        <OsTypeToggle value={kind} onChange={handleKindChange} />

        {!isAlmoco && (
        <div className={cn("grid gap-3", !isSimple && "grid-cols-2")}>
          <div ref={afFieldRef} className="min-w-0 space-y-1">
            <Label htmlFor="af-input" className="section-label">
              AF {!isSimple && <span className="text-destructive">*</span>}
            </Label>
            <AfSearchInput
              value={af}
              onChange={setAf}
              onSelectAf={setAf}
              availableAfs={availableAfs}
              inputProps={{ className: 'h-9 rounded-none', placeholder: 'Digite o número do AF...' }}
            />
          </div>
          {!isSimple && (
            <div className="min-w-0 space-y-1">
              <Label htmlFor="os-number" className="section-label">Nº OS</Label>
              <Input
                id="os-number"
                value={os}
                onChange={e => setOs(e.target.value)}
                placeholder="Ex: 45001"
                autoComplete="off"
                className="h-9 rounded-none"
              />
            </div>
          )}
        </div>
        )}

        <div className="grid grid-cols-2 gap-3">
          <div className="min-w-0 space-y-1">
            <Label htmlFor="hora-inicio" className="section-label">Início</Label>
            <Input
              id="hora-inicio"
              ref={horaInicioRef}
              type="time"
              value={horaInicio}
              onChange={e => handleStartChange(e.target.value)}
              className="h-9 rounded-none"
            />
          </div>
          <div className="min-w-0 space-y-1">
            <div className="flex items-center justify-between gap-2">
              <Label htmlFor="hora-final" className="section-label">Fim</Label>
              <button
                type="button"
                className="text-[11px] font-bold uppercase tracking-wider text-primary hover:underline"
                onClick={() => setHoraFinal(nowHHMM())}
              >
                Agora
              </button>
            </div>
            <Input
              id="hora-final"
              ref={horaFinalRef}
              type="time"
              value={horaFinal}
              onChange={e => setHoraFinal(e.target.value)}
              aria-describedby={isEndSuggested ? 'lunch-suggested' : undefined}
              className={cn("h-9 rounded-none", isEndSuggested && "border-dashed border-amber-500 bg-amber-50/40 dark:bg-amber-950/10")}
            />
          </div>
        </div>
        <p className="-mt-2 text-xs text-muted-foreground">
          Duração: <span className="font-semibold tabular-nums text-foreground" data-testid="os-duration">{duration || '—'}</span>
        </p>
        {isAlmoco && <LunchHint suggested={isEndSuggested} planned={plannedLunch} used={usedLunch} />}

        {!isSimple && (
          <>
            <div className="border bg-primary/5 px-3 py-2">
              <div className="flex items-center gap-2">
                <Checkbox
                  id="is-agregado"
                  checked={isAgregado}
                  onCheckedChange={(checked) => {
                    setIsAgregado(!!checked);
                    setAgregadoError(false);
                  }}
                  className="h-4 w-4 rounded-none"
                />
                <label htmlFor="is-agregado" className="flex cursor-pointer items-center gap-1.5 text-sm font-semibold select-none">
                  <Truck className="h-4 w-4 text-primary" /> Agregado
                </label>
              </div>
              {isAgregado && (
                <div className="mt-2 space-y-1 animate-in fade-in duration-150">
                  <Label htmlFor="numero-agregado" className="section-label">
                    Nº Agregado <span className="text-destructive">*</span>
                  </Label>
                  <Input
                    id="numero-agregado"
                    ref={agregadoInputRef}
                    value={numeroAgregado}
                    autoComplete="off"
                    aria-invalid={agregadoError}
                    aria-describedby={agregadoError ? 'numero-agregado-error' : undefined}
                    onChange={(e) => {
                      setNumeroAgregado(e.target.value);
                      setAgregadoError(false);
                    }}
                    placeholder="Ex: 123456"
                    className={cn("h-9 rounded-none", agregadoError && "border-destructive focus-visible:ring-destructive")}
                  />
                  {agregadoError && (
                    <p id="numero-agregado-error" className="text-xs text-destructive">
                      Informe o Nº Agregado para continuar.
                    </p>
                  )}
                </div>
              )}
            </div>

            <div className="space-y-1">
              <Label htmlFor="servico-executado" className="section-label">Serviço executado</Label>
              <Textarea
                id="servico-executado"
                ref={servicoRef}
                value={servicoExecutado}
                onChange={e => setServicoExecutado(e.target.value)}
                placeholder="Descreva o trabalho realizado..."
                rows={3}
                className="resize-none rounded-none text-sm"
              />
            </div>

            <div ref={partsRef}>
              <OsPanelParts parts={parts} dispatch={dispatchParts} hasError={partsError} />
            </div>
          </>
        )}
      </div>

      <div className="flex gap-2 border-t bg-card px-4 py-3" data-testid="os-form-footer">
        <Button type="button" variant="outline" className="h-10 flex-1 rounded-none" onClick={onCancel}>
          Cancelar
        </Button>
        <Button type="submit" className="h-10 flex-[2] rounded-none">
          <Check className="mr-1.5 h-4 w-4" /> Salvar
          <span className="kbd ml-2 border-primary-foreground/30 bg-primary-foreground/20 text-primary-foreground">Ctrl+Enter</span>
        </Button>
      </div>
    </form>
  );

  return (
    <>
    {isPanel ? panelForm : compactForm}

    <AlertDialog open={isConfirmDialogOpen} onOpenChange={setIsConfirmDialogOpen}>
      <AlertDialogContent className="max-w-md">
        <AlertDialogHeader>
          <AlertDialogTitle className="text-destructive flex items-center gap-2">
            Horário fora do turno
          </AlertDialogTitle>
          <AlertDialogDescription className="space-y-4 pt-2 text-foreground">
            <p>O horário informado está fora do horário previsto para o seu turno.</p>
            
            <div className="bg-muted p-3 rounded-md space-y-2 border text-left">
              <div>
                <span className="font-semibold block text-xs uppercase text-muted-foreground">Turno do funcionário:</span>
                <span className="text-sm font-medium">{validationInfo?.shiftRangeStr || 'Folga'}</span>
              </div>
              <div>
                <span className="font-semibold block text-xs uppercase text-muted-foreground">Horário informado:</span>
                <span className="text-sm font-medium text-destructive">{validationInfo?.offTime || '--:--'}</span>
              </div>
            </div>
            
            <p className="font-semibold text-sm">Deseja salvar mesmo assim?</p>
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter className="flex gap-2 sm:gap-0 sm:flex-row justify-end">
          <AlertDialogCancel asChild>
            <Button variant="outline" className="mt-0" onClick={() => setIsConfirmDialogOpen(false)}>
              Cancelar
            </Button>
          </AlertDialogCancel>
          <AlertDialogAction asChild>
            <Button variant="destructive" onClick={handleConfirmSave}>
              Salvar mesmo assim
            </Button>
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>

    <AlertDialog open={!!lunchConfirm} onOpenChange={open => !open && setLunchConfirm(null)}>
      <AlertDialogContent className="max-w-md rounded-none">
        <AlertDialogHeader>
          <AlertDialogTitle className="flex items-center gap-2 text-amber-600 dark:text-amber-400">
            <UtensilsCrossed className="h-5 w-5" /> Almoço acima do previsto
          </AlertDialogTitle>
          <AlertDialogDescription className="space-y-4 pt-2 text-foreground">
            <span className="block">
              Almoço acima do previsto ({formatLunch(lunchConfirm?.planned ?? 0)}). Total no dia:{' '}
              <span className="font-semibold tabular-nums" data-testid="lunch-total">{formatLunch(lunchConfirm?.total ?? 0)}</span>.
            </span>
            <span className="block font-semibold text-sm">Salvar mesmo assim?</span>
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter className="flex gap-2 sm:gap-0 sm:flex-row justify-end">
          <AlertDialogCancel asChild>
            <Button variant="outline" className="mt-0 rounded-none" onClick={() => setLunchConfirm(null)}>
              Cancelar
            </Button>
          </AlertDialogCancel>
          <AlertDialogAction asChild>
            <Button className="rounded-none bg-amber-500 text-white hover:bg-amber-600" onClick={handleConfirmLunch}>
              Salvar mesmo assim
            </Button>
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  </>
  );
};

export default ServiceOrderForm;
