import React, { useState } from 'react';
import { Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { ResponsivePopover, ResponsivePopoverContent, ResponsivePopoverTrigger } from '@/components/responsive/ResponsivePopover';
import IconGrid from '@/components/list-icon/IconGrid';
import { useIconRegistry } from '@/lib/listIconLoader';
import LucideByName from './LucideByName';

const SUGGESTED = ['CalendarDays', 'Sun', 'Moon', 'Sunrise', 'Sunset', 'Users', 'Factory', 'Wrench', 'Clock', 'Shield', 'Star', 'Zap'];

interface IconPickerProps {
  value: string;
  onChange: (name: string) => void;
  label: string;
  color?: string;
  testId?: string;
}

/** Botão com o ícone atual; abre a busca entre os ícones do lucide. */
const IconPicker: React.FC<IconPickerProps> = ({ value, onChange, label, color, testId }) => {
  const [open, setOpen] = useState(false);
  const registry = useIconRegistry(open);

  return (
    <ResponsivePopover open={open} onOpenChange={setOpen}>
      <ResponsivePopoverTrigger>
        <Button type="button" variant="outline" size="icon" className="h-10 w-10 shrink-0" aria-label={label} data-testid={testId}>
          <LucideByName name={value} className="h-5 w-5" style={color ? { color } : undefined} />
        </Button>
      </ResponsivePopoverTrigger>
      <ResponsivePopoverContent title={label} align="start" popoverClassName="flex w-[360px] max-w-[calc(100vw-1rem)] flex-col p-2">
        {registry ? (
          <IconGrid
            names={registry.lucideNames}
            icons={registry.lucide}
            suggestions={SUGGESTED}
            selected={value}
            onSelect={name => {
              onChange(name);
              setOpen(false);
            }}
            searchIconNames={registry.searchIconNames}
            testIdPrefix="schedule-icon"
          />
        ) : (
          <div className="flex h-[300px] items-center justify-center text-muted-foreground">
            <Loader2 className="h-5 w-5 animate-spin" />
          </div>
        )}
      </ResponsivePopoverContent>
    </ResponsivePopover>
  );
};

export default IconPicker;
