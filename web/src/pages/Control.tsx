// Centre de contrôle : le scan « objectif » des 30 derniers jours, « En bref », les indices et les tendances sur 14 jours.
import { useMemo, useRef, useState, type ReactNode } from 'react';
import { Link } from 'react-router';
import { Activity, AlertTriangle, CircleDollarSign, KeyRound, Sparkles, type LucideIcon } from 'lucide-react';
import { BriefTag, HudPop, Indices, Notice, PageHeader, Panel, ago, cx, longDate, pct, useDismiss, useMedia, type HudTone } from 'vibe-design';
import { monthTotal, useConfig, useCosts } from '@/lib/api';
import { money, useStore } from '@/lib/store';
import { DAY, MODELS, clamp, countBy, excerpt, perDay, plural, seconds, summarize } from '@/lib/stats';
import { LensScan, successTone } from '@/components/LensScan';
import { useLightbox } from '@/components/Media';

/** Une image 1536×1024 en haute qualité avec gpt-image-1 : le repère « cher » de l'indice d'économie. */
const COSTLY = 0.25;

export function ControlPage() {
  const sessions = useStore((s) => s.sessions);
  const ready = useStore((s) => s.ready);
  const { data: cfg } = useConfig();
  const { data: costs } = useCosts();
  const sum = useMemo(() => summarize(sessions), [sessions]);
  const [lightbox, zoom] = useLightbox();

  // « En bref » → zone ouverte sur le scan
  const [focus, setFocus] = useState<string | null>(null);
  const [pin, setPin] = useState<{ key: string; n: number } | null>(null);
  const [pinned, setPinned] = useState<string | null>(null);
  const scanRef = useRef<HTMLDivElement>(null);
  const pick = (zone: string | null) => {
    setPin(zone ? { key: zone, n: Date.now() } : null);
    const r = scanRef.current?.getBoundingClientRect();
    if (zone && r && (r.bottom < 120 || r.top > window.innerHeight - 120)) scanRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const today = new Date().toLocaleDateString('sv-SE');
  const n14 = 14;
  const imgs14 = perDay(sum.all.filter((g) => g.status === 'done' && g.kind !== 'text'), n14, (g) => g.images.length);
  const cost14 = perDay(sum.all, n14, (g) => g.cost || 0);
  const fail14 = perDay(sum.all.filter((g) => g.status === 'error'), n14, () => 1);
  const monthDays = costs?.days?.map((d) => d.amount) ?? [];

  const speedScore = sum.speed === null ? null : clamp(((120_000 - sum.speed) / 105_000) * 100);
  const ecoScore = sum.perImage === null ? null : clamp(100 - (sum.perImage / COSTLY) * 100);

  return (
    <div className="space-y-5 lg:space-y-4">
      <PageHeader kicker="Centre de contrôle" title={<h1 className="truncate text-2xl font-semibold text-text first-letter:uppercase md:text-3xl">{longDate(today)}</h1>}
        right={<Link to="/studio" className="btn btn-primary"><Sparkles size={14} />Créer</Link>} />
      {cfg && !cfg.hasKey && (
        <Notice tone="warn">OPENAI_API_KEY n’est pas définie sur le serveur : aucune génération possible tant qu’elle n’est pas ajoutée à la stack.</Notice>
      )}
      {ready && !sum.all.length && (
        <Notice action={<Link to="/studio" className="btn btn-primary">Ouvrir le Studio</Link>}>
          Rien à analyser pour l’instant : le scan se remplit avec tes générations (gardées dans ce navigateur).
        </Notice>
      )}

      <div className="grid gap-5 lg:grid-cols-[1.45fr_1fr] lg:gap-4 [&>*]:min-w-0">
        <div ref={scanRef} className="scroll-mt-20">
          <Panel className="h-full overflow-hidden !p-0">
            <LensScan sum={sum} costs={costs} onZoom={zoom} focus={focus} pin={pin} onPin={setPinned} />
          </Panel>
        </div>

        <div className="flex flex-col gap-5 lg:gap-4">
          <Panel title="En bref" accent="var(--hud)" className="flex-1">
            <Brief active={pinned} onFocus={setFocus} onPick={pick} sum={sum} />
          </Panel>
          <Panel title="Indices · 30 jours" accent="var(--hud)">
            <Indices items={[
              { key: 'reussite', label: 'Réussite', value: sum.success === null ? null : sum.success * 100, color: 'var(--hud)', title: 'Indice de réussite',
                explain: <><p>La part des demandes (images et texte) terminées sans erreur sur les 30 derniers jours ; une génération interrompue (page fermée) compte comme un échec.</p>
                  <p>{sum.success === null ? 'Aucune demande terminée ces 30 derniers jours.' : <><b>{sum.done.length}</b> réussies, <b>{sum.failed.length}</b> en échec, soit <b>{Math.round(sum.success * 100)} %</b>.</>}</p></> },
              { key: 'rapidite', label: 'Rapidité', value: speedScore, color: 'var(--m-1)', title: 'Indice de rapidité',
                explain: <><p>La durée médiane d’une génération d’image réussie, de l’envoi à la réception : <b>100</b> = 15 s ou moins, <b>0</b> = 2 min ou plus (linéaire entre les deux).</p>
                  <p>{sum.speed === null ? 'Pas encore de durée mesurée (elle est notée pour chaque génération faite depuis la nouvelle interface).' : <>Médiane <b>{seconds(sum.speed)}</b> sur <b>{plural(sum.speedN, 'génération mesurée', 'générations mesurées')}</b>.</>}</p></> },
              { key: 'economie', label: 'Économie', value: ecoScore, color: 'var(--m-mini)', title: 'Indice d’économie',
                explain: <><p>Le coût estimé moyen d’une image (tokens × tarif) sur 30 jours, comparé à <b>{money(COSTLY)}</b>, le prix d’une image 1536×1024 en haute qualité avec gpt-image-1 : <b>100</b> = gratuit, <b>0</b> = {money(COSTLY)} ou plus.</p>
                  <p>{sum.perImage === null ? 'Aucune image chiffrée ces 30 derniers jours.' : <>Moyenne <b>{money(sum.perImage)}</b> par image ; 100 − {money(sum.perImage)} ÷ {money(COSTLY)} × 100.</>}</p></> },
            ]} />
          </Panel>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Trend label="Images · 14 j" values={imgs14} color="var(--hud)" value={plural(imgs14.reduce((a, b) => a + b, 0), 'image')} sub={`aujourd’hui ${imgs14[n14 - 1]}`} />
        <Trend label="Coût estimé · 14 j" values={cost14} color="var(--m-mini)" value={money(cost14.reduce((a, b) => a + b, 0))} sub={`aujourd’hui ${money(cost14[n14 - 1])}`} />
        <Trend label="Échecs · 14 j" values={fail14} color="var(--bad)" value={plural(fail14.reduce((a, b) => a + b, 0), 'échec')} sub={`aujourd’hui ${fail14[n14 - 1]}`} />
        <Trend label="Ce mois · API OpenAI" values={monthDays} color="var(--m-15)"
          value={!costs ? '…' : !costs.available ? '—' : costs.error ? 'erreur' : money(costs.total ?? 0)}
          sub={!costs?.available ? 'clé admin absente' : costs.error ? excerpt(costs.error, 40) : `${monthDays.length} j relevés`} />
      </div>
      {lightbox}
    </div>
  );
}

function Sparkline({ values, color, width = 110, height = 36 }: { values: number[]; color: string; width?: number; height?: number }) {
  if (values.length < 2) return <svg width={width} height={height} />;
  const max = Math.max(...values, 0), min = 0;
  const X = (i: number) => (i / Math.max(1, values.length - 1)) * (width - 4) + 2;
  const Y = (v: number) => height - 3 - ((v - min) / (max - min || 1)) * (height - 6);
  const d = values.map((v, i) => `${i ? 'L' : 'M'}${X(i).toFixed(1)},${Y(v).toFixed(1)}`).join(' ');
  return (
    <svg width={width} height={height} className="shrink-0 overflow-visible">
      <path d={`${d} L${X(values.length - 1)},${height} L${X(0)},${height} Z`} fill={color} opacity={0.1} />
      <path d={d} fill="none" stroke={color} strokeWidth={1.6} style={{ filter: `drop-shadow(0 0 3px ${color})` }} />
      <circle cx={X(values.length - 1)} cy={Y(values[values.length - 1])} r={2.6} fill={color} />
    </svg>
  );
}

function Trend({ label, values, color, value, sub }: { label: string; values: number[]; color: string; value: string; sub: string }) {
  return (
    <div className="panel min-w-0 p-3.5">
      <div className="label truncate !text-[9.5px]">{label}</div>
      <div className="mt-1 flex items-end justify-between gap-2">
        <div className="min-w-0">
          <div className="num truncate text-xl font-semibold">{value}</div>
          <div className="num truncate text-[11px] text-muted">{sub}</div>
        </div>
        <div className="hidden sm:block"><Sparkline values={values} color={color} width={96} /></div>
      </div>
    </div>
  );
}

/** « En bref » : une pastille par sujet ; sur ordinateur un clic ouvre la zone du scan, sur téléphone une fenêtre HUD. */
function Brief({ sum, active, onFocus, onPick }: {
  sum: ReturnType<typeof summarize>; active: string | null; onFocus: (k: string | null) => void; onPick: (k: string | null) => void;
}) {
  const desktop = useMedia('(min-width: 1024px)');
  const [open, setOpen] = useState<string | null>(null);
  const box = useDismiss<HTMLDivElement>(open !== null, () => setOpen(null));
  const { data: cfg } = useConfig();
  const { data: costs } = useCosts();
  const now = Date.now();

  // fournisseur
  const lastOk = Math.max(cfg?.relay.lastOk ?? 0, ...sum.all.filter((g) => g.status === 'done').map((g) => g.doneAt ?? g.ts)) || null;
  const err = cfg?.relay.lastError && (!lastOk || cfg.relay.lastError.at > lastOk) ? cfg.relay.lastError : null;
  const keyTone: HudTone = !cfg ? 'none' : !cfg.hasKey ? 'bad' : err ? 'bad' : lastOk ? 'good' : 'ok';
  const keyText = !cfg ? 'Lecture de l’état du serveur…' : !cfg.hasKey ? 'Clé OPENAI_API_KEY absente du serveur : aucune génération possible.'
    : err ? `Dernier appel en erreur ${ago(err.at)}${err.status ? ` (HTTP ${err.status})` : ''} : ${excerpt(err.message, 90)}`
    : lastOk ? `Clé présente sur le serveur, dernier appel réussi ${ago(lastOk)}.` : 'Clé présente sur le serveur, aucun appel encore.';

  // activité : 7 derniers jours contre les 7 d'avant
  const week = (from: number, to: number) => sum.all.filter((g) => g.ts >= from && g.ts < to);
  const w1 = week(now - 7 * DAY, now + 1), w0 = week(now - 14 * DAY, now - 7 * DAY);
  const imgs = (xs: typeof w1) => xs.filter((g) => g.status === 'done' && g.kind !== 'text').reduce((n, g) => n + g.images.length, 0);
  const i1 = imgs(w1), i0 = imgs(w0);
  const actTone: HudTone = !w1.length && !w0.length ? 'none' : i1 >= i0 ? 'good' : 'ok';

  // réussite sur 7 jours
  const settled = w1.filter((g) => g.status !== 'pending');
  const fails = settled.filter((g) => g.status === 'error');
  const lastFail = fails[fails.length - 1];
  const okTone = successTone(settled.length ? 1 - fails.length / settled.length : null);

  // dépenses
  const month = monthTotal(costs);
  const costTone: HudTone = costs?.available && costs.error ? 'bad' : month !== null || sum.cost30 > 0 ? 'ok' : 'none';

  // modèle favori (images, 30 j)
  const fav = countBy([...sum.byFamily].filter(([k]) => k !== 'texte' && k !== 'autre'), ([k]) => k, ([, e]) => e.images)[0];
  const favModel = fav && fav[1] > 0 ? MODELS.find((m) => m.key === fav[0]) : undefined;
  const favQuality = favModel ? countBy(sum.byFamily.get(favModel.key)!.gens.filter((g) => g.status === 'done'), (g) => g.params.quality ?? 'auto')[0]?.[0] : undefined;

  const items: { key: string; zone: string | null; label: string; icon: LucideIcon; color: string; tone: HudTone; text: ReactNode; wide?: boolean }[] = [
    { key: 'provider', zone: 'ok', label: 'OpenAI', icon: KeyRound, color: 'var(--hud)', tone: keyTone, text: keyText, wide: true },
    { key: 'activity', zone: 'last', label: 'Activité', icon: Activity, color: 'var(--hud)', tone: actTone,
      text: !w1.length && !w0.length ? 'Aucune demande ces 14 derniers jours.' : `${plural(i1, 'image')} en 7 jours (${i0} la semaine d’avant)${sum.last ? `, dernière ${ago(sum.last.doneAt ?? sum.last.ts)}` : ''}.` },
    { key: 'fails', zone: 'ok', label: 'Échecs', icon: AlertTriangle, color: 'var(--bad)', tone: okTone,
      text: !settled.length ? 'Aucune demande ces 7 derniers jours.' : fails.length ? `${plural(fails.length, 'échec')} sur ${plural(settled.length, 'demande')} en 7 j : ${excerpt(lastFail.error ?? '', 60)}` : `Aucun échec sur ${plural(settled.length, 'demande')} en 7 j.` },
    { key: 'cost', zone: 'cost', label: 'Dépenses', icon: CircleDollarSign, color: 'var(--m-mini)', tone: costTone,
      text: costs?.available && costs.error ? `API Costs en erreur : ${excerpt(costs.error, 60)}` : `${month !== null ? `${money(month)} ce mois (API), ` : ''}${money(sum.cost30)} estimés ici en 30 j${!costs?.available ? ' (OPENAI_ADMIN_KEY absente)' : ''}.` },
    { key: 'fav', zone: favModel ? `m:${favModel.key}` : null, label: 'Modèle favori', icon: Sparkles, color: favModel?.color ?? 'var(--hud)', tone: favModel ? 'ok' : 'none',
      text: favModel ? `${favModel.label} : ${pct(fav[1], sum.images)} % des images en 30 j${favQuality ? `, surtout en qualité ${favQuality}` : ''}.` : 'Aucune image ces 30 derniers jours.' },
  ];

  return (
    <div ref={box} className="grid gap-2.5 sm:grid-cols-2">
      {items.map((it) => {
        const on = desktop ? !!it.zone && active === it.zone : open === it.key;
        if (!desktop && on) {
          return (
            <HudPop key={it.key} title={it.label} color={it.color} tone={it.tone} icon={it.icon} onClose={() => setOpen(null)} className={cx('w-full max-w-none', it.wide && 'sm:col-span-2')}>
              <p className="text-sm">{it.text}</p>
              <p className="mt-1 text-[11px] text-faint">Le détail est dans le scan, au-dessus.</p>
            </HudPop>
          );
        }
        return (
          <BriefTag key={it.key} icon={it.icon} label={it.label} tone={it.tone} text={it.text} color={it.color} wide={it.wide} on={on}
            onPointerDown={(e) => desktop && e.nativeEvent.stopImmediatePropagation()}
            onClick={() => (desktop ? it.zone && onPick(active === it.zone ? null : it.zone) : setOpen(it.key))}
            onMouseEnter={() => desktop && onFocus(it.zone)} onMouseLeave={() => desktop && onFocus(null)} />
        );
      })}
    </div>
  );
}
