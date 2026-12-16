import React from 'react';
import { Car, ClipboardList, UtensilsCrossed } from 'lucide-react';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';
import { tap } from '@/lib/haptics';

export type OsKind = 'os' | 'percurso' | 'almoco';

interface OsTypeToggleProps {
  value: OsKind;
  onChange: (kind: OsKind) => void;
}

/** Controle segmentado OS | Percurso | Almoço (azul, vermelho e âmbar). */
const OsTypeToggle: React.FC<OsTypeToggleProps> = ({ value, onChange }) => (
  <ToggleGroup
    type="single"
    value={value}
    onValueChange={(v) => {
      if (!v) return;
      tap();
      onChange(v as OsKind);
    }}
    className="grid grid-cols-3 gap-1 rounded-none bg-muted p-1 h-12"
    aria-label="Tipo de registro"
    data-testid="os-type-toggle"
  >
    <ToggleGroupItem
      value="os"
      className="h-10 rounded-none px-1 text-base font-semibold data-[state=on]:bg-blue-600 data-[state=on]:text-white data-[state=on]:shadow"
    >
      <ClipboardList className="h-4 w-4 mr-1.5 shrink-0" /> OS
    </ToggleGroupItem>
    <ToggleGroupItem
      value="percurso"
      className="h-10 rounded-none px-1 text-base font-semibold data-[state=on]:bg-red-600 data-[state=on]:text-white data-[state=on]:shadow"
    >
      <Car className="h-4 w-4 mr-1.5 shrink-0" /> Percurso
    </ToggleGroupItem>
    <ToggleGroupItem
      value="almoco"
      className="h-10 rounded-none px-1 text-base font-semibold data-[state=on]:bg-amber-500 data-[state=on]:text-white data-[state=on]:shadow"
    >
      <UtensilsCrossed className="h-4 w-4 mr-1.5 shrink-0" /> Almoço
    </ToggleGroupItem>
  </ToggleGroup>
);

export default OsTypeToggle;
