import React, { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { addMonths, eachDayOfInterval, endOfMonth, format, getDay, startOfMonth, subMonths } from 'date-fns';
import { ptBR } from 'date-fns/locale';
import { ArrowLeft, ArrowRight, CalendarCheck, CalendarDays, ChevronLeft, Clock3, Copy, Eraser, FileDown, Loader2, MoreHorizontal, Plus, Trash2 } from 'lucide-react';
import { MadeWithDyad } from '@/components/made-with-dyad';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Skeleton } from '@/components/ui/skeleton';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from '@/components/ui/alert-dialog';
import { useCompany } from '@/context/CompanyContext';
import { useIsCompact } from '@/hooks/use-compact';
import { Timesheet, useTimesheet } from '@/hooks/useTimesheet';
import { ALL_TURNS, ShiftTurn } from '@/services/shiftService';
import { STATUS_MAP, StatusKey, calculateMinutes, formatDuration, getStatusDescription, getStatusKey } from '@/lib/timesheet';
import { cn } from '@/lib/utils';
import MobileTimesheet from '@/components/timesheet/MobileTimesheet';
import DayEditSheet from '@/components/timesheet/DayEditSheet';

interface DesktopProps {
  currentDate: Date;
  onMonthChange: (direction: 'prev' | 'next') => void;
  timesheet: Timesheet;
}

const DesktopTimesheet: React.FC<DesktopProps> = ({ currentDate, onMonthChange, timesheet: t }) => {
  const { company } = useCompany();
  const [otherDay, setOtherDay] = useState<Date | null>(null);
  const [confirmFillDay, setConfirmFillDay] = useState<Date | null>(null);

  const days = useMemo(
    () => eachDayOfInterval({ start: startOfMonth(currentDate), end: endOfMonth(currentDate) }),
    [currentDate],
  );

  const handleTimeBlur = (day: Date, field: 'entry_time' | 'exit_time', value: string) => {
    const date = format(day, 'yyyy-MM-dd');
    const existing = t.getDay(date);
    if (value === (existing?.[field]?.slice(0, 5) ?? '')) return;
    void t.saveDay(date, { ...(existing ?? { date }), [field]: value || undefined, status: undefined });
  };

  const setStatus = (day: Date, status: StatusKey) => {
    const date = format(day, 'yyyy-MM-dd');
    void t.saveDay(date, { date, status, created_at: t.getDay(date)?.created_at }, `Dia marcado como ${STATUS_MAP[status].displayName}!`);
  };

  const clearStatus = (day: Date) => {
    const date = format(day, 'yyyy-MM-dd');
    const existing = t.getDay(date);
    if (existing) void t.saveDay(date, { ...existing, status: undefined }, 'Status removido.');
  };

  const requestFill = (day: Date) => {
    const existing = t.getDay(format(day, 'yyyy-MM-dd'));
    if (existing && (existing.entry_time || existing.exit_time || existing.status)) setConfirmFillDay(day);
    else void t.fillFromShift(day);
  };

  return (
    <div className="min-h-screen flex flex-col items-center p-4 bg-background text-foreground bg-[radial-gradient(ellipse_at_top,_var(--tw-gradient-stops))] from-primary/5 via-background to-background">
      <div className="w-full max-w-4xl">
        <div className="flex justify-between items-center mb-4 mt-8">
          <div className="flex flex-col items-start">
            <h1 className="text-4xl font-extrabold text-primary dark:text-primary flex flex-col items-start gap-1">
              <div className="flex items-center gap-3">
                <img src="/icons/tela_inicial/10.png" alt="" className="h-16 w-auto object-contain" />
                Apontamento de Horas
              </div>
              <span className="text-xl font-bold opacity-80 ml-16">{t.brandingName}</span>
            </h1>
            <p className="text-lg font-semibold text-foreground/70 mt-1">{t.employeeHeader}</p>
            {t.userId && (
              <div className="flex items-center space-x-2 mt-3 bg-primary/5 px-3 py-1.5 rounded-lg border border-primary/10 w-fit">
                <Checkbox
                  id="auto-fill"
                  checked={t.autoFill}
                  onCheckedChange={checked => t.setAutoFill(!!checked)}
                  disabled={t.isSavingAutoFill}
                />
                <label htmlFor="auto-fill" className="text-sm font-semibold peer-disabled:cursor-not-allowed peer-disabled:opacity-70 cursor-pointer text-primary">
                  Preencher automaticamente
                </label>
              </div>
            )}
          </div>
          <a href="https://escala.eletricarpm.com.br" target="_blank" rel="noopener noreferrer">
            <Tooltip>
              <TooltipTrigger asChild>
                <Button variant="ghost" className="h-16 w-16 !p-0 [&>svg]:!h-16 [&>svg]:!w-16" aria-label="Visualizar Escala Anual">
                  <CalendarDays className="h-16 w-16 text-primary" />
                </Button>
              </TooltipTrigger>
              <TooltipContent>Visualizar Escala Anual</TooltipContent>
            </Tooltip>
          </a>
        </div>

        <Card className="mb-4">
          <CardHeader>
            <CardTitle className="text-xl">Gerar Escala Automática</CardTitle>
          </CardHeader>
          <CardContent className="flex flex-col sm:flex-row gap-4 items-end">
            <div className="flex-1 w-full">
              <Label htmlFor="shift-turn">Selecione seu Turno</Label>
              <Select value={t.selectedTurn} onValueChange={v => t.changeTurn(v as ShiftTurn)} disabled={t.isGenerating}>
                <SelectTrigger id="shift-turn" className="w-full">
                  <SelectValue placeholder="Selecione o Turno" />
                </SelectTrigger>
                <SelectContent>
                  {ALL_TURNS.map(turn => (
                    <SelectItem key={turn} value={turn}>{turn}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="flex gap-2 w-full sm:w-auto">
              <AlertDialog>
                <AlertDialogTrigger asChild>
                  <Button variant="destructive" className="flex items-center gap-2 w-full sm:w-auto" disabled={t.isGenerating || !t.userId}>
                    <Eraser className="h-4 w-4" /> Limpar Mês
                  </Button>
                </AlertDialogTrigger>
                <AlertDialogContent>
                  <AlertDialogHeader>
                    <AlertDialogTitle>Tem certeza?</AlertDialogTitle>
                    <AlertDialogDescription>
                      Esta ação irá remover TODOS os apontamentos para o mês de {t.monthTitle}. Esta ação não pode ser desfeita.
                    </AlertDialogDescription>
                  </AlertDialogHeader>
                  <AlertDialogFooter>
                    <AlertDialogCancel>Cancelar</AlertDialogCancel>
                    <AlertDialogAction onClick={t.clearMonth}>Limpar Agora</AlertDialogAction>
                  </AlertDialogFooter>
                </AlertDialogContent>
              </AlertDialog>
              <Button onClick={t.generateSchedule} disabled={t.isGenerating || !t.userId} className="w-full sm:w-auto">
                {t.isGenerating ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <CalendarCheck className="mr-2 h-4 w-4" />}
                Gerar Escala
              </Button>
            </div>
          </CardContent>
        </Card>

        <Card className="mb-8">
          <CardHeader className="flex flex-col space-y-2">
            <div className="flex items-center justify-between">
              <Button variant="ghost" onClick={() => onMonthChange('prev')} size="icon" aria-label="Mês anterior">
                <ArrowLeft className="h-4 w-4" />
              </Button>
              <CardTitle className="text-xl font-semibold capitalize">{t.monthTitle}</CardTitle>
              <Button variant="ghost" onClick={() => onMonthChange('next')} size="icon" aria-label="Próximo mês">
                <ArrowRight className="h-4 w-4" />
              </Button>
            </div>

            <div className="flex flex-row flex-wrap items-center justify-end gap-2 pt-2">
              <Button
                variant="outline"
                onClick={t.copyText}
                className="flex items-center gap-2 border-primary text-primary hover:bg-primary hover:text-primary-foreground"
              >
                <Copy className="h-4 w-4" /> Copiar Texto
              </Button>
              <Button
                onClick={t.shareWhatsApp}
                disabled={t.monthApontamentos.length === 0}
                variant="ghost"
                className="h-10 w-10 p-0 rounded-full"
                aria-label="Compartilhar no WhatsApp"
              >
                <img src="/icons/whatsapp.png" alt="WhatsApp Icon" className="h-full w-full" />
              </Button>
              <Button onClick={t.exportPdf} disabled={t.monthApontamentos.length === 0} className="flex items-center gap-2">
                <FileDown className="h-4 w-4" /> Exportar PDF
              </Button>
            </div>
          </CardHeader>
          <CardContent>
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead className="w-[80px]">Dia</TableHead>
                    <TableHead className="w-auto min-w-[200px]">Entrada / Saída</TableHead>
                    <TableHead className="w-[80px]">Total</TableHead>
                    <TableHead className="w-[50px] text-right">Ações</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {t.isLoading
                    ? Array.from({ length: 8 }, (_, i) => (
                        <TableRow key={i}>
                          <TableCell colSpan={4}>
                            <Skeleton className="h-9 w-full" />
                          </TableCell>
                        </TableRow>
                      ))
                    : days.map(day => {
                        const dateString = format(day, 'yyyy-MM-dd');
                        const apontamento = t.getDay(dateString);
                        const isSaving = t.savingDates.has(dateString);
                        const dayName = format(day, 'EEE', { locale: ptBR });
                        const isWeekend = getDay(day) === 0 || getDay(day) === 6;
                        const statusKey = getStatusKey(apontamento?.status);
                        const statusInfo = statusKey ? STATUS_MAP[statusKey] : null;
                        const StatusIcon = statusInfo?.icon;
                        const statusDescription = getStatusDescription(apontamento?.status);
                        const minutes = statusKey ? null : calculateMinutes(apontamento?.entry_time, apontamento?.exit_time);

                        return (
                          <TableRow key={dateString} className={isWeekend ? 'bg-muted/50' : ''}>
                            <TableCell className="font-medium">
                              {format(day, 'dd/MM')} ({dayName.substring(0, 3)})
                            </TableCell>

                            <TableCell>
                              {statusInfo ? (
                                <div className={cn('flex flex-col items-center justify-center p-2 rounded-md', statusInfo.bgColor)}>
                                  <div className="flex items-center gap-2">
                                    {StatusIcon && <StatusIcon className={cn('h-5 w-5', statusInfo.color)} />}
                                    <span className={cn('font-semibold', statusInfo.color)}>{statusInfo.displayName}</span>
                                  </div>
                                  {statusDescription && <span className="text-xs text-muted-foreground mt-1 text-center">{statusDescription}</span>}
                                </div>
                              ) : (
                                <div className="flex items-center gap-2">
                                  <div className="flex-1">
                                    <Label htmlFor={`entry-${dateString}`} className="sr-only">Entrada</Label>
                                    <Input
                                      key={`entry-${dateString}-${apontamento?.entry_time ?? ''}`}
                                      id={`entry-${dateString}`}
                                      type="time"
                                      defaultValue={apontamento?.entry_time?.slice(0, 5) ?? ''}
                                      onBlur={e => handleTimeBlur(day, 'entry_time', e.target.value)}
                                      disabled={isSaving}
                                    />
                                  </div>
                                  <div className="flex-1">
                                    <Label htmlFor={`exit-${dateString}`} className="sr-only">Saída</Label>
                                    <Input
                                      key={`exit-${dateString}-${apontamento?.exit_time ?? ''}`}
                                      id={`exit-${dateString}`}
                                      type="time"
                                      defaultValue={apontamento?.exit_time?.slice(0, 5) ?? ''}
                                      onBlur={e => handleTimeBlur(day, 'exit_time', e.target.value)}
                                      disabled={isSaving}
                                    />
                                  </div>
                                </div>
                              )}
                            </TableCell>

                            <TableCell className="tabular-nums text-sm">{minutes !== null ? formatDuration(minutes) : ''}</TableCell>

                            <TableCell className="text-right">
                              <div className="flex justify-end items-center gap-1">
                                {t.hasShift && (
                                  <Button
                                    variant="ghost"
                                    size="icon"
                                    onClick={() => requestFill(day)}
                                    disabled={isSaving}
                                    title="Preencher com Horário do Turno"
                                    className="text-primary hover:bg-primary/10 h-8 w-8"
                                  >
                                    <Plus className="h-4 w-4" />
                                  </Button>
                                )}

                                {statusInfo ? (
                                  <Button variant="ghost" size="icon" onClick={() => clearStatus(day)} disabled={isSaving} aria-label="Reverter para Horas">
                                    <Clock3 className="h-4 w-4 text-primary" />
                                  </Button>
                                ) : (
                                  <Button
                                    variant="ghost"
                                    size="sm"
                                    onClick={() => setStatus(day, 'Folga')}
                                    disabled={isSaving}
                                    className="text-green-600 hover:bg-green-100 dark:hover:bg-green-900/50"
                                  >
                                    Folga
                                  </Button>
                                )}

                                <DropdownMenu>
                                  <DropdownMenuTrigger asChild>
                                    <Button variant="ghost" size="icon" disabled={isSaving} aria-label="Mais ações">
                                      <MoreHorizontal className="h-4 w-4" />
                                    </Button>
                                  </DropdownMenuTrigger>
                                  <DropdownMenuContent align="end">
                                    <DropdownMenuItem onClick={() => setStatus(day, 'Atestado')} disabled={!!statusInfo}>Atestado</DropdownMenuItem>
                                    <DropdownMenuItem onClick={() => setStatus(day, 'Falta')} disabled={!!statusInfo}>Falta</DropdownMenuItem>
                                    <DropdownMenuItem onClick={() => setStatus(day, 'Suspensao')} disabled={!!statusInfo}>Suspensão</DropdownMenuItem>
                                    <DropdownMenuItem onClick={() => setOtherDay(day)} disabled={!!statusInfo}>Outros...</DropdownMenuItem>
                                    {apontamento && (
                                      <>
                                        <DropdownMenuSeparator />
                                        <DropdownMenuItem onClick={() => void t.deleteDay(dateString)} className="text-destructive">
                                          <Trash2 className="h-4 w-4 mr-2" /> Excluir Registro
                                        </DropdownMenuItem>
                                      </>
                                    )}
                                  </DropdownMenuContent>
                                </DropdownMenu>
                              </div>
                            </TableCell>
                          </TableRow>
                        );
                      })}
                </TableBody>
              </Table>
            </div>
          </CardContent>
        </Card>
      </div>

      <div className="flex justify-center mt-8 mb-8">
        <Link to={`/${company}`}>
          <Button variant="outline" className="flex items-center gap-2">
            <ChevronLeft className="h-4 w-4" /> Voltar ao Início
          </Button>
        </Link>
      </div>

      <MadeWithDyad />

      <DayEditSheet
        day={otherDay}
        preset="Outros"
        apontamento={otherDay ? t.getDay(format(otherDay, 'yyyy-MM-dd')) : undefined}
        hasShift={t.hasShift}
        getShiftSchedule={t.getShiftScheduleFor}
        onSave={t.saveDay}
        onClose={() => setOtherDay(null)}
      />

      <AlertDialog open={!!confirmFillDay} onOpenChange={open => !open && setConfirmFillDay(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Usar horário do turno?</AlertDialogTitle>
            <AlertDialogDescription>
              Já existem dados no dia {confirmFillDay ? format(confirmFillDay, 'dd/MM') : ''}. Deseja substituir pelo horário do seu turno?
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                if (confirmFillDay) void t.fillFromShift(confirmFillDay);
                setConfirmFillDay(null);
              }}
            >
              Substituir
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
};

const TimeTrackingPage: React.FC = () => {
  const { branding } = useCompany();
  const isCompact = useIsCompact();
  const [currentDate, setCurrentDate] = useState(() => new Date());
  const timesheet = useTimesheet(currentDate);

  useEffect(() => {
    document.title = `Apontamento de Horas - AutoBoard (${branding.name})`;
  }, [branding.name]);

  const changeMonth = (direction: 'prev' | 'next') =>
    setCurrentDate(d => (direction === 'prev' ? subMonths(d, 1) : addMonths(d, 1)));

  if (isCompact) {
    return (
      <MobileTimesheet
        currentDate={currentDate}
        onPrev={() => changeMonth('prev')}
        onNext={() => changeMonth('next')}
        onToday={() => setCurrentDate(new Date())}
        timesheet={timesheet}
      />
    );
  }

  return <DesktopTimesheet currentDate={currentDate} onMonthChange={changeMonth} timesheet={timesheet} />;
};

export default TimeTrackingPage;
