import React from 'react';
import { Check } from 'lucide-react';
import { Input } from '@/components/ui/input';
import { SHIFT_PALETTE, textOn } from '@/domain/schedule';
import { cn } from '@/lib/utils';

interface ColorPickerProps {
  value: string;
  onChange: (hex: string) => void;
}

const HEX_RE = /^#[0-9a-fA-F]{6}$/;

/** 12 cores com bom contraste e um campo para cor própria (hex). */
const ColorPicker: React.FC<ColorPickerProps> = ({ value, onChange }) => (
  <div className="space-y-2">
    <div className="grid grid-cols-6 gap-1.5" role="radiogroup" aria-label="Cor">
      {SHIFT_PALETTE.map(c => {
        const selected = value.toLowerCase() === c.hex;
        return (
          <button
            key={c.hex}
            type="button"
            role="radio"
            aria-checked={selected}
            aria-label={c.name}
            title={c.name}
            onClick={() => onChange(c.hex)}
            className={cn('flex h-9 items-center justify-center border', selected && 'ring-2 ring-foreground ring-offset-2 ring-offset-background')}
            style={{ backgroundColor: c.hex, color: textOn(c.hex) }}
            data-testid={`color-${c.hex.slice(1)}`}
          >
            {selected && <Check className="h-4 w-4" />}
          </button>
        );
      })}
    </div>
    <div className="flex items-center gap-2">
      <input
        type="color"
        value={HEX_RE.test(value) ? value : '#000000'}
        onChange={e => onChange(e.target.value)}
        className="h-9 w-10 shrink-0 cursor-pointer border bg-transparent p-0.5"
        aria-label="Escolher cor própria"
      />
      <Input
        value={value}
        onChange={e => onChange(e.target.value.startsWith('#') ? e.target.value : `#${e.target.value}`)}
        maxLength={7}
        className="w-28 font-mono uppercase"
        aria-label="Cor em hex"
        aria-invalid={!HEX_RE.test(value)}
      />
    </div>
  </div>
);

export default ColorPicker;
