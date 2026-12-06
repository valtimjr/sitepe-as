import React, { useState } from 'react';
import { Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { isHttpsUrl } from '@/types/listCover';
import { checkImageLoads } from '@/services/coverService';
import type { ImageTabVariant, PickedImage } from './types';

interface LinkTabProps {
  variant?: ImageTabVariant;
  onPick: (image: PickedImage) => void;
}

const LinkTab: React.FC<LinkTabProps> = ({ variant = 'cover', onPick }) => {
  const [url, setUrl] = useState('');
  const [checking, setChecking] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    // O seletor fica num portal, mas o evento React sobe até o formulário do diálogo (ex.: "Criar Lista")
    e.stopPropagation();
    const value = url.trim();
    setError(null);
    if (!isHttpsUrl(value)) {
      setError('Use um link que comece com https://');
      return;
    }
    setChecking(true);
    const ok = await checkImageLoads(value);
    setChecking(false);
    if (!ok) {
      setError('Não foi possível carregar a imagem desse link.');
      return;
    }
    onPick({ origin: 'link', value });
  };

  return (
    <form onSubmit={submit} className="space-y-2" data-testid={variant === 'icon' ? 'icon-image-link' : 'cover-link'}>
      <Input
        value={url}
        onChange={(e) => setUrl(e.target.value)}
        placeholder="Cole o link da imagem (https://...)"
        aria-label="Link da imagem"
        className="h-10 rounded-none"
        inputMode="url"
        autoComplete="off"
      />
      <Button type="submit" className="w-full rounded-none" disabled={checking || !url.trim()}>
        {checking && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
        Usar imagem
      </Button>
      {error && (
        <p className="text-sm text-destructive" role="alert" data-testid={variant === 'icon' ? 'icon-image-link-error' : 'cover-link-error'}>
          {error}
        </p>
      )}
      <p className="text-xs text-muted-foreground">Funciona com qualquer imagem pública na internet.</p>
    </form>
  );
};

export default LinkTab;
