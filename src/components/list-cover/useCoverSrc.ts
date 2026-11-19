import { useEffect, useState } from 'react';
import type { ListCover } from '@/types/listCover';
import { getLocalCoverBlob } from '@/services/coverService';

export interface ImageSrcState {
  src?: string;
  /** Arquivo local não encontrado no aparelho. */
  missing: boolean;
}

/** URL de uma imagem (https ou "local:<id>"). Para uploads locais, cria e libera o objectURL. */
export const useImageSrc = (value: string | undefined, isLocal: boolean): ImageSrcState => {
  const [local, setLocal] = useState<{ value: string; url?: string } | null>(null);

  useEffect(() => {
    if (!isLocal || !value) {
      setLocal(null);
      return;
    }
    let url: string | undefined;
    let cancelled = false;
    getLocalCoverBlob(value)
      .then((blob) => {
        if (cancelled) return;
        if (!blob) {
          setLocal({ value });
          return;
        }
        url = URL.createObjectURL(blob);
        setLocal({ value, url });
      })
      .catch(() => {
        if (!cancelled) setLocal({ value });
      });
    return () => {
      cancelled = true;
      if (url) URL.revokeObjectURL(url);
    };
  }, [isLocal, value]);

  if (!value) return { missing: false };
  if (!isLocal) return { src: value, missing: false };
  const resolved = local?.value === value ? local : null;
  return { src: resolved?.url, missing: !!resolved && !resolved.url };
};

/** URL da imagem da capa. */
export const useCoverSrc = (cover?: ListCover | null): string | undefined => {
  const isImage = cover?.kind === 'image';
  const { src } = useImageSrc(isImage ? cover?.value : undefined, isImage && cover?.source === 'upload-local');
  return isImage ? src : undefined;
};
