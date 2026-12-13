// Studio : les sessions, le fil des générations de la session choisie et le composeur (texte, images jointes, options).
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { Brain, Check, Copy, Download, Eraser, ImagePlus, Pencil, Plus, RotateCcw, Send, Trash2, Undo2, X } from 'lucide-react';
import { Empty, Notice, PageHeader, Panel, cx } from 'vibe-design';
import { useConfig } from '@/lib/api';
import {
  IMAGE_MODELS, TEXT_MODELS, addAtt, addFiles, clearSession, createSession, deleteSession, download, generate, keepOption, loadOptions, money,
  removeAtt, removeItem, renameSession, reuseItem, selectSession, setDraft, sumCost, useStore, type Item, type Options, type Session,
} from '@/lib/store';
import { colorOf } from '@/lib/stats';
import { ImageTile, useLightbox } from '@/components/Media';

export function StudioPage() {
  const ready = useStore((s) => s.ready);
  const sessions = useStore((s) => s.sessions);
  const cur = useStore((s) => s.cur);
  const added = useStore((s) => s.added);
  const session = sessions.find((s) => s.id === cur);
  const { data: cfg } = useConfig();
  const qc = useQueryClient();
  const [lightbox, zoom] = useLightbox();

  // nouvelle demande ou autre session : le fil descend jusqu'en bas (une génération qui se termine ne le fait pas bouger)
  useEffect(() => {
    if (!session) return;
    requestAnimationFrame(() => window.scrollTo({ top: document.documentElement.scrollHeight, behavior: added ? 'smooth' : 'auto' }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cur, added, !!session]);

  // une génération terminée : l'état du relais et les dépenses du mois sont relus
  const pending = sessions.reduce((n, s) => n + s.items.filter((i) => i.status === 'pending').length, 0);
  const prev = useRef(pending);
  useEffect(() => {
    if (pending < prev.current) void qc.invalidateQueries({ queryKey: ['config'] }).then(() => qc.invalidateQueries({ queryKey: ['costs'] }));
    prev.current = pending;
  }, [pending, qc]);

  if (!ready) return <Empty>Chargement des sessions…</Empty>;
  if (!session) return <Empty>Aucune session.</Empty>;

  const rename = () => { const n = prompt('Nom de la session', session.name); if (n) void renameSession(session.id, n); };
  const clear = () => { if (confirm('Vider cette session ?')) void clearSession(session.id); };
  const del = (s: Session) => { if (confirm('Supprimer cette session et ses images ?')) void deleteSession(s.id); };

  return (
    <div className="grid gap-4 lg:grid-cols-[232px_minmax(0,1fr)] lg:gap-6">
      <Sessions sessions={sessions} cur={session.id} onDelete={del} />

      <div className="flex min-w-0 flex-col gap-4">
        <PageHeader kicker="Studio" title={session.name} right={<>
          <button type="button" className="btn" onClick={rename}><Pencil size={14} />Renommer</button>
          <button type="button" className="btn" onClick={clear} disabled={!session.items.length}><Eraser size={14} />Vider</button>
          <button type="button" className="btn hover:!border-bad/60 hover:!text-bad lg:hidden" onClick={() => del(session)}><Trash2 size={14} />Supprimer</button>
        </>} />
        {cfg && !cfg.hasKey && <Notice tone="warn">OPENAI_API_KEY n’est pas définie sur le serveur : ajoute-la dans les variables d’environnement de la stack, puis redéploie.</Notice>}

        <div className="flex flex-col gap-4">
          {session.items.length ? session.items.map((it) => <Generation key={it.id} it={it} sid={session.id} zoom={zoom} />) : (
            <Empty>
              <div>
                <div className="font-display text-lg text-text">Prêt à créer</div>
                Écris un prompt ci-dessous, avec ou sans images de référence. Chaque session garde son propre historique.
              </div>
            </Empty>
          )}
        </div>

        <Composer hasKey={cfg?.hasKey ?? true} zoom={zoom} />
      </div>
      {lightbox}
    </div>
  );
}

/** Liste des sessions : colonne sur ordinateur, pastilles qui défilent sur téléphone. */
function Sessions({ sessions, cur, onDelete }: { sessions: Session[]; cur: string; onDelete: (s: Session) => void }) {
  return (
    <>
      <Panel title="Sessions" accent="var(--hud)" className="hidden self-start lg:sticky lg:top-8 lg:block"
        right={<button type="button" onClick={() => void createSession()} className="text-muted hover:text-hud" title="Nouvelle session" aria-label="Nouvelle session"><Plus size={16} /></button>}>
        <div className="-mx-1.5 flex max-h-[calc(100dvh-10rem)] flex-col gap-0.5 overflow-y-auto">
          {sessions.map((s) => {
            const on = s.id === cur;
            return (
              <div key={s.id} className={cx('group flex items-center gap-2 rounded-md px-2 py-1.5 transition', on ? 'bg-hud/10 text-hud shadow-[inset_2px_0_0_var(--hud)]' : 'text-muted hover:bg-panel-2 hover:text-text')}>
                <button type="button" onClick={() => selectSession(s.id)} className="min-w-0 flex-1 text-left" aria-current={on}>
                  <div className="truncate text-[13px]">{s.name}</div>
                  <div className="num text-[10.5px] text-faint">{s.items.length} · {money(sumCost(s))}</div>
                </button>
                <button type="button" onClick={() => onDelete(s)} title="Supprimer" aria-label={`Supprimer ${s.name}`} className="shrink-0 text-faint opacity-0 transition hover:text-bad focus-visible:opacity-100 group-hover:opacity-100"><X size={14} /></button>
              </div>
            );
          })}
        </div>
      </Panel>
      <nav className="-mx-3 flex gap-1.5 overflow-x-auto px-3 lg:hidden" aria-label="Sessions">
        <button type="button" onClick={() => void createSession()} className="flex shrink-0 items-center gap-1 rounded-full border border-hud/50 px-3 py-1 text-[12px] text-hud"><Plus size={13} />Nouvelle</button>
        {sessions.map((s) => (
          <button key={s.id} type="button" onClick={() => selectSession(s.id)} className={cx('max-w-[60vw] shrink-0 truncate rounded-full border px-3 py-1 text-[12px] transition', s.id === cur ? 'border-hud/60 bg-hud/10 text-hud' : 'border-line text-muted')}>
            {s.name}
          </button>
        ))}
      </nav>
    </>
  );
}

const Chip = ({ children, title, color }: { children: ReactNode; title?: string; color?: string }) => (
  <span title={title} className="chip border-line text-muted" style={color ? { color, borderColor: `color-mix(in srgb, ${color} 45%, transparent)` } : undefined}>{children}</span>
);

/** Une génération du fil : prompt, images de référence, étiquettes, résultat et actions. */
function Generation({ it, sid, zoom }: { it: Item; sid: string; zoom: (src: string) => void }) {
  const p = it.params;
  const [copied, setCopied] = useState(false);
  const text = it.kind === 'text';
  return (
    <article className="panel p-4">
      {it.prompt && <p className="mb-2 whitespace-pre-wrap text-[14px] text-text">{it.prompt}</p>}
      {it.refs.length > 0 && (
        <div className="mb-2.5 flex flex-wrap gap-1.5">
          {it.refs.map((r, i) => <img key={i} src={r} alt="Image de référence" className="h-[52px] cursor-zoom-in rounded-md border border-line" onClick={() => zoom(r)} />)}
        </div>
      )}
      <div className="mb-3 flex flex-wrap items-center gap-1.5">
        <Chip color={colorOf(it)}>{p.model}</Chip>
        {it.mem && <Chip title={`Contexte de la session envoyé${it.autoRef ? ' + dernière image en référence' : ''}`}><Brain size={11} />mémoire{it.autoRef ? ' + dernière image' : ''}</Chip>}
        {text ? <>
          <Chip>texte</Chip>
          {!!it.tokens && <Chip>{it.tokens.toLocaleString('fr-FR')} tokens</Chip>}
          {!!it.hist && <Chip><Brain size={11} />{it.hist} {it.hist > 1 ? "échanges" : "échange"} en mémoire</Chip>}
          {p.ctx && !!p.ctxN && <Chip>{p.ctxN} img. de contexte</Chip>}
        </> : <>
          <Chip>{p.size}</Chip><Chip>{p.quality}</Chip><Chip>×{p.n}</Chip>
        </>}
        {!!it.cost && <Chip title="Estimation (tokens × tarif)">≈ {money(it.cost)}</Chip>}
        <span className="num text-[11px] text-faint">{new Date(it.ts).toLocaleString('fr-FR')}</span>
      </div>

      {it.status === 'pending' ? (
        <div className="flex items-center gap-2.5 text-muted">
          <span className="h-4 w-4 animate-spin rounded-full border-2 border-line border-t-hud" />Génération en cours…
        </div>
      ) : it.status === 'error' ? (
        <p className="whitespace-pre-wrap rounded-md border border-bad/40 bg-bad/10 px-3 py-2 text-[13px] text-bad">{it.error}</p>
      ) : text ? (<>
        <div className="whitespace-pre-wrap rounded-lg border border-line bg-panel-2 p-3 leading-relaxed">{it.text}</div>
        <div className="mt-2.5 flex gap-1.5">
          <button type="button" className="btn !px-2.5 !py-1 !text-[12px]" onClick={() => { void navigator.clipboard.writeText(it.text ?? ''); setCopied(true); }}>
            {copied ? <><Check size={13} />Copié</> : <><Copy size={13} />Copier</>}
          </button>
        </div>
      </>) : (
        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-[repeat(auto-fill,minmax(200px,1fr))]">
          {it.images.map((src, i) => (
            <ImageTile key={i} src={src} onZoom={() => zoom(src)} actions={[
              { label: <><Download size={13} /><span className="hidden sm:inline">Télécharger</span></>, title: 'Télécharger', onClick: () => download(src, `image-${it.id}-${i + 1}.${p.format}`) },
              { label: <><Undo2 size={13} /><span className="hidden sm:inline">Réutiliser</span></>, title: 'Joindre cette image à la prochaine demande', onClick: () => { addAtt(src); document.getElementById('prompt')?.focus(); } },
            ]} />
          ))}
        </div>
      )}

      <div className="mt-3 flex flex-wrap gap-1.5">
        <button type="button" className="btn !px-2.5 !py-1 !text-[12px]" onClick={() => { reuseItem(it); document.getElementById('prompt')?.focus(); }}><RotateCcw size={13} />Reprendre le prompt</button>
        <button type="button" className="btn !px-2.5 !py-1 !text-[12px] hover:!border-bad/60 hover:!text-bad" onClick={() => void removeItem(sid, it.id)}><Trash2 size={13} />Supprimer</button>
      </div>
    </article>
  );
}

const SEL = '!py-1 !pl-2 !pr-7 text-[12.5px]';

/** Composeur : images jointes (bouton, glisser-déposer, coller), prompt, sortie image ou texte et ses options. */
function Composer({ hasKey, zoom }: { hasKey: boolean; zoom: (src: string) => void }) {
  const draft = useStore((s) => s.draft);
  const atts = useStore((s) => s.atts);
  const [o, setO] = useState<Options>(loadOptions);
  const [drop, setDrop] = useState(false);
  const file = useRef<HTMLInputElement>(null);
  const opt = <K extends keyof Options>(k: K, v: Options[K]) => { setO((x) => ({ ...x, [k]: v })); keepOption(k, v); };
  const go = () => generate(o, hasKey);

  // coller des images n'importe où dans la page, ou les glisser-déposer
  useEffect(() => {
    const paste = (e: ClipboardEvent) => { const fs = [...(e.clipboardData?.files ?? [])]; if (fs.length) void addFiles(fs); };
    const over = (e: DragEvent) => { e.preventDefault(); setDrop(true); };
    const leave = (e: DragEvent) => { e.preventDefault(); setDrop(false); };
    const dropped = (e: DragEvent) => { e.preventDefault(); setDrop(false); if (e.dataTransfer?.files.length) void addFiles(e.dataTransfer.files); };
    document.addEventListener('paste', paste);
    document.addEventListener('dragover', over);
    document.addEventListener('dragenter', over);
    document.addEventListener('dragleave', leave);
    document.addEventListener('drop', dropped);
    return () => {
      document.removeEventListener('paste', paste);
      document.removeEventListener('dragover', over);
      document.removeEventListener('dragenter', over);
      document.removeEventListener('dragleave', leave);
      document.removeEventListener('drop', dropped);
    };
  }, []);

  const image = o.out === 'image';
  const models = useMemo(() => (IMAGE_MODELS as readonly string[]).includes(o.model) ? IMAGE_MODELS : [o.model, ...IMAGE_MODELS], [o.model]);
  return (
    <div className="z-10 md:sticky md:bottom-4">
      <div className={cx('panel !bg-panel/95 flex flex-col gap-2.5 p-3 shadow-[0_-10px_40px_-20px_var(--shadow)] transition', drop && 'outline-2 outline-dashed -outline-offset-8 outline-hud')}>
        {atts.length > 0 && (
          <div className="flex flex-wrap gap-2 pt-1">
            {atts.map((a, i) => (
              <div key={i} className="relative">
                <img src={a} alt="Image jointe" className="h-14 cursor-zoom-in rounded-md border border-line" onClick={() => zoom(a)} />
                <button type="button" onClick={() => removeAtt(i)} aria-label="Retirer l’image" className="absolute -right-1.5 -top-1.5 grid h-[18px] w-[18px] place-items-center rounded-full bg-bad text-white"><X size={11} /></button>
              </div>
            ))}
          </div>
        )}
        <textarea id="prompt" value={draft} onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => { if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') { e.preventDefault(); go(); } }}
          placeholder="Décris l’image ou la demande de texte… (⌘/Ctrl+Entrée pour générer). Ajoute des images (bouton, glisser-déposer ou coller) pour les modifier ou t’en inspirer."
          className="max-h-[220px] min-h-[68px] w-full resize-y" />
        <div className="flex flex-wrap items-center gap-1.5">
          <select title="Format de sortie" value={o.out} onChange={(e) => opt('out', e.target.value as Options['out'])} className={SEL}>
            <option value="image">Sortie : Image</option><option value="text">Sortie : Texte</option>
          </select>
          <button type="button" className="btn !px-2.5 !py-1 !text-[12.5px]" onClick={() => file.current?.click()}><ImagePlus size={14} />Ajouter des images</button>
          <input ref={file} type="file" accept="image/png,image/jpeg,image/webp" multiple hidden onChange={(e) => { if (e.target.files) void addFiles(e.target.files); e.target.value = ''; }} />
          {image ? <>
            <select title="Modèle" value={o.model} onChange={(e) => opt('model', e.target.value)} className={SEL}>{models.map((m) => <option key={m}>{m}</option>)}</select>
            <select title="Taille" value={o.size} onChange={(e) => opt('size', e.target.value)} className={SEL}>
              <option value="auto">Taille auto</option><option value="1024x1024">1024×1024</option>
              <option value="1536x1024">1536×1024 (paysage)</option><option value="1024x1536">1024×1536 (portrait)</option>
            </select>
            <select title="Qualité" value={o.quality} onChange={(e) => opt('quality', e.target.value)} className={SEL}>
              <option value="auto">Qualité auto</option><option value="low">Basse</option><option value="medium">Moyenne</option><option value="high">Haute</option>
            </select>
            <select title="Nombre d’images" value={o.n} onChange={(e) => opt('n', +e.target.value)} className={SEL}>{[1, 2, 3, 4].map((n) => <option key={n} value={n}>{n}</option>)}</select>
            <select title="Format du fichier" value={o.format} onChange={(e) => opt('format', e.target.value)} className={SEL}>{['png', 'jpeg', 'webp'].map((f) => <option key={f}>{f}</option>)}</select>
            <select title="Fond" value={o.bg} onChange={(e) => opt('bg', e.target.value)} className={SEL}>
              <option value="auto">Fond auto</option><option value="transparent">Transparent</option><option value="opaque">Opaque</option>
            </select>
            <label className="flex items-center gap-1.5 text-[12.5px] text-muted" title="Réutilise le contexte de la session : demandes précédentes + dernière image comme référence">
              <input type="checkbox" checked={o.mem} onChange={(e) => opt('mem', e.target.checked)} className="!p-0 accent-[var(--hud)]" />Mémoire de session
            </label>
          </> : <>
            <select title="Modèle texte" value={o.tmodel} onChange={(e) => opt('tmodel', e.target.value)} className={SEL}>
              {((TEXT_MODELS as readonly string[]).includes(o.tmodel) ? TEXT_MODELS : [o.tmodel, ...TEXT_MODELS]).map((m) => <option key={m}>{m}</option>)}
            </select>
            <label className="flex items-center gap-1.5 text-[12.5px] text-muted">
              <input type="checkbox" checked={o.ctx} onChange={(e) => opt('ctx', e.target.checked)} className="!p-0 accent-[var(--hud)]" />Inclure les images de la session (8 max)
            </label>
          </>}
          <button type="button" className="btn btn-primary ml-auto !px-4" onClick={go} disabled={!draft.trim() && !atts.length}><Send size={14} />Générer</button>
        </div>
      </div>
    </div>
  );
}
