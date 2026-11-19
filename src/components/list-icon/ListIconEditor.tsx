import React, { useRef, useState } from 'react';
import { ChevronDown, HardDrive, Maximize2, Minimize2, Move, Pencil, RotateCcw } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip';
import { isLocalImageIcon, type ListIcon as ListIconData, type ListIconSource } from '@/types/listIcon';
import type { CoverUploadMode } from '@/components/list-cover/tabs/UploadTab';
import type { PickedImage } from '@/components/list-cover/tabs/types';
import { useImageSrc } from '@/components/list-cover/useCoverSrc';
import { useSession } from '@/components/SessionContextProvider';
import { deleteLocalCoverImage } from '@/services/coverService';
import ListIcon, { getAutoListIcon } from './ListIcon';
import IconPickerPopover from './IconPickerPopover';
import IconImageRepositioner from './IconImageRepositioner';
import { ColorPickerDialog, ColorSwatchButton } from './ColorPickerDialog';

interface ListIconEditorProps {
  name: string;
  icon: ListIconData | null;
  onChange: (icon: ListIconData | null) => void;
  /** Ícone mostrado na prévia quando `icon` é null (ex.: ícone herdado da lista). */
  fallbackIcon?: ListIconData | null;
  /** Nome usado no ícone automático do fallback (padrão: `name`). */
  fallbackName?: string;
  /** Texto do botão que volta ao automático. */
  autoLabel?: string;
  /** Destino do upload de imagem. Padrão: admin/moderador → servidor; demais → aparelho. */
  uploadMode?: CoverUploadMode;
  /** false: listas compartilhadas, a imagem nunca fica só no aparelho. */
  allowLocal?: boolean;
}

/** Bloco de pré-visualização + "Editar ícone" + cores + "Automático". */
const ListIconEditor: React.FC<ListIconEditorProps> = ({
  name,
  icon,
  onChange,
  fallbackIcon = null,
  fallbackName,
  autoLabel = 'Automático',
  uploadMode,
  allowLocal = true,
}) => {
  const { profile } = useSession();
  const roleMode: CoverUploadMode = profile?.role === 'admin' || profile?.role === 'moderator' ? 'remote' : 'local';
  const mode: CoverUploadMode = allowLocal ? uploadMode ?? roleMode : 'remote';

  const [colorTarget, setColorTarget] = useState<'color' | 'background' | null>(null);
  const [repositioning, setRepositioning] = useState(false);
  // Imagem local já salva antes da edição: quem apaga é o armazenamento ao salvar
  const initialValue = useRef(icon?.value);

  const isEmoji = icon?.source === 'emoji';
  const isImage = icon?.source === 'image';
  const noColor = isEmoji || isImage;
  const contain = isImage && icon?.fit === 'contain';
  const imageSrc = useImageSrc(isImage ? icon?.value : undefined, isLocalImageIcon(icon)).src;

  const previewName = icon ? name : fallbackName ?? name;
  const previewIcon = icon ?? fallbackIcon;

  // Ao personalizar a partir do automático (ou do herdado), parte do ícone e da cor atuais
  const base = (): ListIconData => {
    if (icon) return icon;
    if (fallbackIcon) return { ...fallbackIcon };
    const auto = getAutoListIcon(previewName);
    return { source: 'lucide', value: auto.name, color: auto.colorHex };
  };

  // Apaga a imagem local enviada nesta edição quando ela é trocada ou removida
  const change = (next: ListIconData | null) => {
    if (isLocalImageIcon(icon) && icon!.value !== next?.value && icon!.value !== initialValue.current) {
      deleteLocalCoverImage(icon!.value).catch(() => undefined);
    }
    setRepositioning(false);
    onChange(next);
  };

  const handleSelect = (source: ListIconSource, value: string) => {
    const b = base();
    const next: ListIconData = { source, value };
    if (b.color && source !== 'emoji') next.color = b.color;
    if (b.background) next.background = b.background;
    change(next);
  };

  const handleSelectImage = (img: PickedImage) => {
    const next: ListIconData = {
      source: 'image',
      value: img.value,
      origin: img.origin,
      ...(icon?.background ? { background: icon.background } : {}),
      ...(isImage && icon?.fit === 'contain' ? { fit: 'contain' as const } : {}),
      ...(img.credit ? { credit: img.credit } : {}),
    };
    change(next);
  };

  const handleColor = (value: string) => {
    if (!colorTarget) return;
    change({ ...base(), [colorTarget]: value });
  };

  const toggleFit = () => {
    if (!icon || !isImage) return;
    change({ ...icon, fit: contain ? 'cover' : 'contain' });
  };

  const iconColorButton = (
    <ColorSwatchButton
      label="Cor do ícone"
      value={noColor ? undefined : icon?.color ?? getAutoListIcon(name).colorHex}
      onClick={() => setColorTarget('color')}
      disabled={noColor}
      title={isEmoji ? 'Emojis usam as próprias cores' : isImage ? 'Imagens usam as próprias cores' : undefined}
      data-testid="list-icon-color"
    />
  );

  return (
    <TooltipProvider delayDuration={150}>
      <div className="flex flex-col items-center gap-3 rounded-lg border border-border bg-muted/30 p-3" data-testid="list-icon-editor">
        {repositioning && isImage && icon && imageSrc ? (
          <IconImageRepositioner
            src={imageSrc}
            posX={icon.posX ?? 50}
            posY={icon.posY ?? 50}
            background={icon.background}
            onSave={(posX, posY) => change({ ...icon, posX, posY })}
            onCancel={() => setRepositioning(false)}
          />
        ) : (
          <div className="relative">
            <ListIcon name={previewName} icon={previewIcon} size="lg" className="border border-border shadow-sm" />
            {isImage && (
              <Tooltip>
                <TooltipTrigger asChild>
                  <button
                    type="button"
                    onClick={toggleFit}
                    aria-label={contain ? 'Preencher' : 'Caber'}
                    className="absolute -right-2 -bottom-2 flex h-6 w-6 items-center justify-center rounded-full border border-border bg-background text-muted-foreground shadow-sm hover:text-foreground"
                    data-testid="list-icon-fit"
                  >
                    {contain ? <Maximize2 className="h-3 w-3" /> : <Minimize2 className="h-3 w-3" />}
                  </button>
                </TooltipTrigger>
                <TooltipContent>{contain ? 'Preencher o quadrado' : 'Caber a imagem inteira'}</TooltipContent>
              </Tooltip>
            )}
          </div>
        )}

        {isImage && !contain && !repositioning && imageSrc && (
          <button
            type="button"
            onClick={() => setRepositioning(true)}
            className="-mt-1 flex items-center gap-1 text-xs text-muted-foreground underline-offset-2 hover:text-foreground hover:underline"
            data-testid="list-icon-reposition"
          >
            <Move className="h-3 w-3" />
            Ajustar posição
          </button>
        )}

        {isLocalImageIcon(icon) && (
          <p className="-mt-1 flex items-center gap-1 text-xs text-muted-foreground" data-testid="list-icon-local-note">
            <HardDrive className="h-3 w-3" />
            Salvo só neste aparelho
          </p>
        )}

        <IconPickerPopover
          icon={icon}
          onSelect={handleSelect}
          onSelectImage={handleSelectImage}
          uploadMode={mode}
          allowLocal={allowLocal}
        >
          <Button type="button" variant="outline" size="sm" className="gap-1.5" data-testid="edit-list-icon">
            <Pencil className="h-3.5 w-3.5" />
            Editar ícone
            <ChevronDown className="h-3.5 w-3.5 opacity-60" />
          </Button>
        </IconPickerPopover>

        <div className="flex flex-wrap items-center justify-center gap-2">
          {noColor ? (
            <Tooltip>
              <TooltipTrigger asChild>
                <span tabIndex={0}>{iconColorButton}</span>
              </TooltipTrigger>
              <TooltipContent>{isImage ? 'Imagens usam as próprias cores' : 'Emojis usam as próprias cores'}</TooltipContent>
            </Tooltip>
          ) : (
            iconColorButton
          )}
          <ColorSwatchButton
            label="Fundo"
            value={icon?.background}
            onClick={() => setColorTarget('background')}
            data-testid="list-icon-background"
          />
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="gap-1 text-xs"
            onClick={() => change(null)}
            disabled={!icon}
            data-testid="list-icon-auto"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            {autoLabel}
          </Button>
        </div>

        <ColorPickerDialog
          open={colorTarget !== null}
          onOpenChange={open => !open && setColorTarget(null)}
          value={colorTarget === 'background' ? icon?.background : icon?.color ?? getAutoListIcon(name).colorHex}
          onChange={handleColor}
          title={colorTarget === 'background' ? 'Cor do fundo' : 'Cor do ícone'}
          allowTransparent={colorTarget === 'background'}
        />
      </div>
    </TooltipProvider>
  );
};

export default ListIconEditor;
