// Images : visionneuse plein écran et vignette avec ses boutons (télécharger, réutiliser).
import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { X } from 'lucide-react';
import { cx } from 'vibe-design';

/** Visionneuse : un clic ou Échap la referme. Renvoie l'élément à poser dans la page et la fonction d'ouverture. */
export function useLightbox(): [ReactNode, (src: string) => void] {
  const [src, setSrc] = useState<string | null>(null);
  useEffect(() => {
    if (!src) return;
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') setSrc(null); };
    document.addEventListener('keydown', key);
    return () => document.removeEventListener('keydown', key);
  }, [src]);
  const open = useCallback((s: string) => setSrc(s), []);
  const node = src ? (
    <div role="dialog" aria-label="Image en grand" className="fixed inset-0 z-50 flex cursor-zoom-out items-center justify-center bg-black/80 p-3 backdrop-blur-sm" onClick={() => setSrc(null)}>
      <img src={src} alt="" className="max-h-[92vh] max-w-[94vw] rounded-lg border border-line shadow-2xl" />
      <button type="button" aria-label="Fermer" className="absolute right-4 top-[calc(1rem+env(safe-area-inset-top))] text-white/80 hover:text-white"><X size={22} /></button>
    </div>
  ) : null;
  return [node, open];
}

/** Vignette d'une image générée : clic = en grand ; boutons au survol (toujours visibles sur écran tactile). */
export function ImageTile({ src, onZoom, actions, className, children, square }: {
  src: string; square?: boolean; onZoom: () => void; actions: { label: ReactNode; title?: string; onClick: () => void }[]; className?: string; children?: ReactNode;
}) {
  return (
    <div className={cx('checker group relative overflow-hidden rounded-lg border border-line', className)}>
      <img src={src} alt="" loading="lazy" className={cx('block w-full cursor-zoom-in', square && 'aspect-square object-cover')} onClick={onZoom} />
      {children}
      <div className="absolute inset-x-0 bottom-0 flex gap-1.5 bg-gradient-to-t from-black/80 to-transparent p-2 pt-6 transition-opacity [@media(hover:hover)]:opacity-0 [@media(hover:hover)]:group-hover:opacity-100 [@media(hover:hover)]:group-focus-within:opacity-100">
        {actions.map((a, i) => (
          <button key={i} type="button" title={a.title} onClick={a.onClick}
            className="flex flex-1 items-center justify-center gap-1.5 rounded-md border border-white/25 bg-black/70 px-2 py-1.5 text-[12px] text-white transition hover:border-white hover:bg-black">
            {a.label}
          </button>
        ))}
      </div>
    </div>
  );
}
