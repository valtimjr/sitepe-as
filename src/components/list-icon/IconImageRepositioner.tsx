import React, { useRef, useState } from 'react';
import { Button } from '@/components/ui/button';

interface IconImageRepositionerProps {
  src: string;
  posX: number;
  posY: number;
  background?: string;
  onSave: (posX: number, posY: number) => void;
  onCancel: () => void;
}

const clamp = (n: number) => Math.min(100, Math.max(0, n));

/** Prévia quadrada ampliada: arraste (mouse ou toque) para ajustar a posição da imagem do ícone. */
const IconImageRepositioner: React.FC<IconImageRepositionerProps> = ({ src, posX, posY, background, onSave, onCancel }) => {
  const [pos, setPos] = useState({ x: posX, y: posY });
  const imgRef = useRef<HTMLImageElement>(null);
  const dragRef = useRef<{ startX: number; startY: number; x: number; y: number; overX: number; overY: number } | null>(null);

  const handlePointerDown = (e: React.PointerEvent<HTMLImageElement>) => {
    const img = imgRef.current;
    if (!img || !img.naturalWidth) return;
    e.preventDefault();
    img.setPointerCapture(e.pointerId);
    const cw = img.clientWidth;
    const ch = img.clientHeight;
    const scale = Math.max(cw / img.naturalWidth, ch / img.naturalHeight);
    dragRef.current = {
      startX: e.clientX,
      startY: e.clientY,
      x: pos.x,
      y: pos.y,
      overX: img.naturalWidth * scale - cw,
      overY: img.naturalHeight * scale - ch,
    };
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLImageElement>) => {
    const d = dragRef.current;
    if (!d) return;
    setPos({
      x: d.overX > 0 ? clamp(d.x - ((e.clientX - d.startX) / d.overX) * 100) : d.x,
      y: d.overY > 0 ? clamp(d.y - ((e.clientY - d.startY) / d.overY) * 100) : d.y,
    });
  };

  const endDrag = () => {
    dragRef.current = null;
  };

  return (
    <div className="flex flex-col items-center gap-2" data-testid="icon-repositioner">
      <div
        className="h-40 w-40 overflow-hidden border border-border shadow-sm bg-muted/80"
        style={background ? { background } : undefined}
      >
        <img
          ref={imgRef}
          src={src}
          alt=""
          referrerPolicy="no-referrer"
          draggable={false}
          className="h-full w-full select-none object-cover cursor-grab active:cursor-grabbing touch-none"
          style={{ objectPosition: `${pos.x}% ${pos.y}%` }}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={endDrag}
          onPointerCancel={endDrag}
          data-testid="icon-reposition-image"
        />
      </div>
      <p className="text-xs text-muted-foreground">Arraste a imagem para reposicionar</p>
      <div className="flex gap-1.5">
        <Button
          type="button"
          size="sm"
          className="h-8"
          onClick={() => onSave(Math.round(pos.x), Math.round(pos.y))}
          data-testid="icon-reposition-save"
        >
          Salvar
        </Button>
        <Button type="button" size="sm" variant="outline" className="h-8" onClick={onCancel}>
          Cancelar
        </Button>
      </div>
    </div>
  );
};

export default IconImageRepositioner;
