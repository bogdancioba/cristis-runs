import { X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { getAttachment } from '../lib/db';

/** Downscale photos before storing them, so years of race photos don't fill the phone. */
export async function resizeImage(file: File, maxSide = 1600, quality = 0.85): Promise<Blob> {
  try {
    const bmp = await createImageBitmap(file);
    const scale = Math.min(1, maxSide / Math.max(bmp.width, bmp.height));
    if (scale === 1 && file.size < 900_000) return file;
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(bmp.width * scale);
    canvas.height = Math.round(bmp.height * scale);
    canvas.getContext('2d')!.drawImage(bmp, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise<Blob | null>((res) => canvas.toBlob(res, 'image/jpeg', quality));
    return blob ?? file;
  } catch {
    return file;
  }
}

export function useAttachmentUrl(id: string): string | null {
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    let revoked = false;
    let u: string | null = null;
    void getAttachment(id).then((a) => {
      if (!a || revoked) return;
      u = URL.createObjectURL(a.blob);
      setUrl(u);
    });
    return () => {
      revoked = true;
      if (u) URL.revokeObjectURL(u);
    };
  }, [id]);
  return url;
}

export function PhotoThumb({ id, onRemove, onOpen, size = 96 }: { id: string; onRemove?: () => void; onOpen?: () => void; size?: number }) {
  const url = useAttachmentUrl(id);
  return (
    <div className="relative shrink-0 overflow-hidden rounded-2xl bg-raised" style={{ width: size, height: size }}>
      {url ? (
        <button type="button" onClick={onOpen} className="block h-full w-full" aria-label="Deschide fotografia">
          <img src={url} alt="" className="h-full w-full object-cover" />
        </button>
      ) : null}
      {onRemove ? (
        <button
          type="button"
          onClick={onRemove}
          aria-label="Șterge fotografia"
          className="absolute top-1 right-1 grid h-8 w-8 place-items-center rounded-full bg-black/60 text-white"
        >
          <X size={18} />
        </button>
      ) : null}
    </div>
  );
}

export function PhotoViewer({ id, onClose }: { id: string | null; onClose: () => void }) {
  const url = useAttachmentUrl(id ?? '');
  if (!id) return null;
  return (
    <div className="fade-in fixed inset-0 z-50 flex items-center justify-center bg-black/90 p-3" role="dialog" aria-modal="true" onClick={onClose}>
      {url ? <img src={url} alt="Fotografie de la concurs" className="max-h-full max-w-full rounded-xl object-contain" /> : null}
      <button type="button" aria-label="Închide" className="absolute top-[calc(env(safe-area-inset-top)+12px)] right-3 grid h-12 w-12 place-items-center rounded-full bg-white/15 text-white">
        <X size={26} />
      </button>
    </div>
  );
}
