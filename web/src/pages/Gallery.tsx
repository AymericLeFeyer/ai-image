// Galerie : toutes les images générées, toutes sessions confondues, de la plus récente à la plus ancienne.
import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router';
import { Download, FolderOpen, Undo2 } from 'lucide-react';
import { Empty, PageHeader, Segmented, ago, cx } from 'vibe-design';
import { addAtt, download, selectSession, useStore } from '@/lib/store';
import { MODELS, colorOf, excerpt, familyOf, flatten, plural } from '@/lib/stats';
import { ImageTile, useLightbox } from '@/components/Media';

export function GalleryPage() {
  const ready = useStore((s) => s.ready);
  const sessions = useStore((s) => s.sessions);
  const navigate = useNavigate();
  const [lightbox, zoom] = useLightbox();
  const [family, setFamily] = useState('all');
  const shots = useMemo(() => flatten(sessions).filter((g) => g.status === 'done' && g.kind !== 'text').reverse()
    .flatMap((g) => g.images.map((src, i) => ({ g, src, i }))), [sessions]);
  const families = MODELS.filter((m) => m.key !== 'texte' && shots.some((s) => familyOf(s.g) === m.key));
  const shown = family === 'all' ? shots : shots.filter((s) => familyOf(s.g) === family);
  const open = (sid: string) => { selectSession(sid); navigate('/studio'); };

  return (
    <div className="space-y-5">
      <PageHeader kicker="Galerie" title={plural(shots.length, 'image')} right={families.length > 1 && (
        <Segmented label="Modèle" value={family} onChange={setFamily} options={[{ value: 'all', label: 'Tous' }, ...families.map((m) => ({ value: m.key, label: m.label.replace('gpt-image-', '') }))]} />
      )} />
      {!ready ? <Empty>Chargement…</Empty> : !shown.length ? <Empty>Aucune image pour l’instant : crée-en une dans le Studio.</Empty> : (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-[repeat(auto-fill,minmax(220px,1fr))]">
          {shown.map(({ g, src, i }) => (
            <figure key={`${g.id}:${i}`} className="flex min-w-0 flex-col gap-1.5">
              <ImageTile square src={src} onZoom={() => zoom(src)} actions={[
                { label: <Download size={13} />, title: 'Télécharger', onClick: () => download(src, `image-${g.id}-${i + 1}.${g.params.format}`) },
                { label: <Undo2 size={13} />, title: 'Réutiliser dans le Studio (session de l’image)', onClick: () => { addAtt(src); open(g.session.id); } },
                { label: <FolderOpen size={13} />, title: 'Ouvrir la session', onClick: () => open(g.session.id) },
              ]}>
                <span className="chip absolute left-2 top-2 border-transparent bg-black/60 text-white" title={g.params.model}>
                  <span className="h-1.5 w-1.5 rounded-full" style={{ background: colorOf(g) }} />{g.params.size}
                </span>
              </ImageTile>
              <figcaption className="min-w-0 px-0.5">
                <div className="line-clamp-2 text-[12.5px] leading-snug text-text/85" title={g.prompt}>{excerpt(g.prompt, 120)}</div>
                <div className={cx('num mt-0.5 truncate text-[10.5px] text-faint')}>{g.session.name} · {ago(g.ts)}</div>
              </figcaption>
            </figure>
          ))}
        </div>
      )}
      {lightbox}
    </div>
  );
}
