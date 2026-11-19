import React, { useState } from 'react';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';
import GalleryTab from '@/components/list-cover/tabs/GalleryTab';
import UploadTab, { type CoverUploadMode } from '@/components/list-cover/tabs/UploadTab';
import LinkTab from '@/components/list-cover/tabs/LinkTab';
import PexelsTab from '@/components/list-cover/tabs/PexelsTab';
import type { PickedImage } from '@/components/list-cover/tabs/types';
import type { ListIcon } from '@/types/listIcon';

type ImageSource = 'gallery' | 'upload' | 'link' | 'pexels';

const sourceFor = (icon?: ListIcon | null): ImageSource => {
  if (icon?.source !== 'image') return 'gallery';
  switch (icon.origin) {
    case 'upload-local':
    case 'upload-b2':
      return 'upload';
    case 'link':
      return 'link';
    case 'pexels':
      return 'pexels';
    default:
      return 'gallery';
  }
};

interface IconImageTabProps {
  icon?: ListIcon | null;
  uploadMode: CoverUploadMode;
  onPick: (image: PickedImage) => void;
}

const itemClass =
  'h-7 flex-1 rounded-none px-2 text-xs data-[state=on]:bg-primary data-[state=on]:text-primary-foreground';

/** Aba "Imagem" do seletor de ícone: Galeria · Upload · Link · Pexels. */
const IconImageTab: React.FC<IconImageTabProps> = ({ icon, uploadMode, onPick }) => {
  const [source, setSource] = useState<ImageSource>(sourceFor(icon));
  const currentValue = icon?.source === 'image' ? icon.value : undefined;

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-2" data-testid="icon-image-tab">
      <ToggleGroup
        type="single"
        size="sm"
        value={source}
        onValueChange={(v) => v && setSource(v as ImageSource)}
        className="w-full shrink-0 gap-0.5 rounded-none border border-border p-0.5"
      >
        <ToggleGroupItem value="gallery" className={itemClass} data-testid="icon-image-source-gallery">Galeria</ToggleGroupItem>
        <ToggleGroupItem value="upload" className={itemClass} data-testid="icon-image-source-upload">Upload</ToggleGroupItem>
        <ToggleGroupItem value="link" className={itemClass} data-testid="icon-image-source-link">Link</ToggleGroupItem>
        <ToggleGroupItem value="pexels" className={itemClass} data-testid="icon-image-source-pexels">Pexels</ToggleGroupItem>
      </ToggleGroup>

      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain pr-0.5 lg:max-h-[300px]">
        {source === 'gallery' && <GalleryTab variant="icon" currentValue={currentValue} onPick={onPick} />}
        {source === 'upload' && <UploadTab variant="icon" mode={uploadMode} onPick={onPick} />}
        {source === 'link' && <LinkTab variant="icon" onPick={onPick} />}
        {source === 'pexels' && <PexelsTab variant="icon" onPick={onPick} />}
      </div>
    </div>
  );
};

export default IconImageTab;
