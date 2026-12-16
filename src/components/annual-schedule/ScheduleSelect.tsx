import React, { useState } from 'react';
import { Check, ChevronDown } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { ResponsivePopover, ResponsivePopoverContent, ResponsivePopoverTrigger } from '@/components/responsive/ResponsivePopover';
import { FOUR_BY_TWO, fourByTwoKey, fourByTwoLabel } from '@/domain/schedule';
import { cn } from '@/lib/utils';
import type { Selection } from './dayInfo';

export const selectionLabel = (s: Selection) => (s === 'mine' ? 'Minha escala' : fourByTwoLabel(s));

interface ScheduleSelectProps {
  value: Selection;
  onChange: (s: Selection) => void;
  /** Mostra "Minha escala" (usuário logado). */
  showMine: boolean;
  /** Chave 4x2 atual do usuário, marcada com "(você)". */
  myKey: string | null;
}

/** Minha escala + todos os grupos da 4x2. Popover no computador, gaveta no celular. */
const ScheduleSelect: React.FC<ScheduleSelectProps> = ({ value, onChange, showMine, myKey }) => {
  const [open, setOpen] = useState(false);

  const Option: React.FC<{ s: Selection; label: string }> = ({ s, label }) => (
    <button
      type="button"
      role="option"
      aria-selected={value === s}
      onClick={() => {
        onChange(s);
        setOpen(false);
      }}
      className={cn('flex w-full items-center justify-between gap-2 px-3 py-2.5 text-left text-sm can-hover:hover:bg-muted', value === s && 'font-semibold text-primary')}
    >
      <span>
        {label}
        {s === myKey && <span className="ml-1 text-xs font-normal text-muted-foreground">(você)</span>}
      </span>
      {value === s && <Check className="h-4 w-4 shrink-0" />}
    </button>
  );

  return (
    <ResponsivePopover open={open} onOpenChange={setOpen}>
      <ResponsivePopoverTrigger>
        <Button variant="outline" className="w-full justify-between rounded-none sm:w-72" data-testid="escala-select" aria-label="Escolher escala">
          <span className="truncate">
            {selectionLabel(value)}
            {value === myKey && ' (você)'}
          </span>
          <ChevronDown className="ml-2 h-4 w-4 shrink-0 opacity-60" />
        </Button>
      </ResponsivePopoverTrigger>
      <ResponsivePopoverContent title="Escala" align="start" className="p-0" popoverClassName="w-72 rounded-none p-0">
        <div role="listbox" aria-label="Escalas" className="divide-y" data-testid="escala-options">
          {showMine && <Option s="mine" label="Minha escala" />}
          {(['doze', 'semanal'] as const).map(m => (
            <div key={m} className="py-1">
              <p className="section-label px-3 pb-1 pt-2">{FOUR_BY_TWO[m].label}</p>
              {FOUR_BY_TWO[m].groups.map(g => (
                <Option key={g.group} s={fourByTwoKey(m, g.group)} label={`Grupo ${g.group} · Pessoa ${g.group}`} />
              ))}
            </div>
          ))}
        </div>
      </ResponsivePopoverContent>
    </ResponsivePopover>
  );
};

export default ScheduleSelect;
