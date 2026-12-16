import React, { useState } from 'react';
import { CalendarCheck, CalendarDays, Copy, Eraser, FileDown, Loader2 } from 'lucide-react';
import { Sheet, SheetDescription, SheetHeader, SheetTitle } from '@/components/ui/sheet';
import ResponsiveSheetContent from '@/components/responsive/ResponsiveSheetContent';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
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
import type { Timesheet } from '@/hooks/useTimesheet';
import { Link } from 'react-router-dom';
import { useCompany } from '@/context/CompanyContext';

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  timesheet: Timesheet;
}

const SectionTitle: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <h3 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">{children}</h3>
);

/** Escala, preenchimento automático, exportação e limpeza do mês. */
const TimesheetActionsSheet: React.FC<Props> = ({ open, onOpenChange, timesheet: t }) => {
  const { company } = useCompany();
  const [confirmClear, setConfirmClear] = useState(false);
  const empty = t.monthApontamentos.length === 0;

  const run = (fn: () => unknown) => () => {
    onOpenChange(false);
    void fn();
  };

  return (
    <>
      <Sheet open={open} onOpenChange={onOpenChange}>
        <ResponsiveSheetContent className="w-full sm:max-w-md" data-testid="timesheet-actions-sheet">
          <SheetHeader className="text-left">
            <SheetTitle>Ações do mês</SheetTitle>
            <SheetDescription className="capitalize">{t.monthTitle}</SheetDescription>
          </SheetHeader>

          <div className="mt-4 space-y-6">
            <section className="space-y-3">
              <SectionTitle>Escala</SectionTitle>
              <div className="space-y-1.5">
                <Label htmlFor="actions-turn">Turno</Label>
                <Select value={t.selectedTurn} onValueChange={t.changeTurn} disabled={t.isGenerating}>
                  <SelectTrigger id="actions-turn" className="h-11" aria-label="Turno">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {t.turnOptions.map(o => (
                      <SelectItem key={o.value} value={o.value}>{o.label}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <Button className="h-11 w-full" onClick={run(t.generateSchedule)} disabled={t.isGenerating || !t.userId}>
                {t.isGenerating ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <CalendarCheck className="mr-2 h-4 w-4" />}
                Gerar escala
              </Button>
              {t.userId && (
                <div className="flex items-center justify-between gap-3">
                  <Label htmlFor="actions-auto-fill">Preencher automaticamente</Label>
                  <Switch id="actions-auto-fill" checked={t.autoFill} onCheckedChange={t.setAutoFill} disabled={t.isSavingAutoFill} />
                </div>
              )}
            </section>

            <section className="space-y-2">
              <SectionTitle>Compartilhar</SectionTitle>
              <Button variant="outline" className="h-11 w-full justify-start" onClick={run(t.copyText)} disabled={empty}>
                <Copy className="mr-2 h-4 w-4" /> Copiar texto
              </Button>
              <Button variant="outline" className="h-11 w-full justify-start" onClick={run(t.shareWhatsApp)} disabled={empty}>
                <img src="/icons/whatsapp.png" alt="" className="mr-2 h-5 w-5" /> Enviar no WhatsApp
              </Button>
              <Button variant="outline" className="h-11 w-full justify-start" onClick={run(t.exportPdf)} disabled={empty}>
                <FileDown className="mr-2 h-4 w-4" /> Exportar PDF
              </Button>
              <Button variant="outline" className="h-11 w-full justify-start" asChild>
                <Link to={`/${company}/escala`} onClick={() => onOpenChange(false)}>
                  <CalendarDays className="mr-2 h-4 w-4" /> Ver escala anual
                </Link>
              </Button>
            </section>

            <section className="space-y-2">
              <Button variant="outline" className="h-11 w-full justify-start border-destructive/40 text-destructive hover:bg-destructive/10 hover:text-destructive" onClick={() => setConfirmClear(true)} disabled={!t.userId}>
                <Eraser className="mr-2 h-4 w-4" /> Limpar mês
              </Button>
            </section>
          </div>
        </ResponsiveSheetContent>
      </Sheet>

      <AlertDialog open={confirmClear} onOpenChange={setConfirmClear}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Limpar o mês?</AlertDialogTitle>
            <AlertDialogDescription>
              Todos os apontamentos de <span className="capitalize">{t.monthTitle}</span> serão removidos. Esta ação não pode ser desfeita.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction className="bg-destructive text-destructive-foreground hover:bg-destructive/90" onClick={run(t.clearMonth)}>
              Limpar agora
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
};

export default TimesheetActionsSheet;
