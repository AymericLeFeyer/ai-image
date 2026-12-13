// Scan « objectif » : le studio vu comme un objectif photo, nourri par les générations des 30 derniers jours.
// - la bague extérieure est une frise de 30 jours (sens des aiguilles, aujourd'hui en haut) : un trait par demande,
//   de la couleur de son modèle, d'autant plus long qu'elle a produit d'images ; les échecs sont des traits rouges courts ;
// - la bague du milieu partage les images par modèle, la bague intérieure par taille ;
// - le diaphragme s'ouvre avec le taux de réussite ; au centre, le nombre d'images.
// En bas, une pellicule : les dernières images. Étiquettes HUD reliées à l'objectif (modèles à gauche ; tailles,
// réussite, dépenses et dernière image à droite) : survol = la zone s'allume, clic = une fenêtre HUD avec le détail.
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { useNavigate } from 'react-router';
import { AlertTriangle, Clock3, CircleDollarSign, Crop, MessageSquareText, Sparkles, type LucideIcon } from 'lucide-react';
import { HudPop, HudStat, ScanBackdrop, StatusDot, ago, cx, pct, useDismiss, type HudTone } from 'vibe-design';
import { monthTotal, type Costs } from '@/lib/api';
import { money, selectSession } from '@/lib/store';
import { DAY, MODELS, SIZES, WINDOW, colorOf, countBy, excerpt, familyOf, plural, seconds, type Gen, type Summary } from '@/lib/stats';
import { BILLING } from '@/components/Layout';

type Tag = {
  key: string; side: 'left' | 'right'; label: string; icon: LucideIcon; color: string; tone: HudTone;
  value: string; sub?: string; body: ReactNode;
  /** générations allumées sur la frise quand l'étiquette est active */
  match: (g: Gen) => boolean;
};

export const successTone = (s: number | null): HudTone => (s === null ? 'none' : s >= 0.95 ? 'good' : s >= 0.85 ? 'ok' : s >= 0.7 ? 'warn' : 'bad');
const familyTone = (gens: Gen[]): HudTone => {
  const settled = gens.filter((g) => g.status !== 'pending');
  if (!settled.length) return 'none';
  const f = settled.filter((g) => g.status === 'error').length / settled.length;
  return f > 0.25 ? 'bad' : f > 0.1 ? 'warn' : 'ok';
};
const short = (ms: number) => ago(ms).replace('il y a ', '');
const top = <T,>(xs: [T, number][]) => xs[0]?.[0];

/** Petites barres de répartition (tailles, qualités, formats). */
function Split({ title, rows }: { title: string; rows: [string, number][] }) {
  const sum = rows.reduce((a, [, n]) => a + n, 0);
  if (!sum) return null;
  return (
    <div className="mt-2.5">
      <div className="label !text-[9px]">{title}</div>
      <div className="mt-1 space-y-1">
        {rows.map(([k, n]) => (
          <div key={k} className="flex items-center gap-2 text-[12px]">
            <span className="w-20 shrink-0 truncate text-text/85">{k}</span>
            <span className="h-1.5 min-w-0 flex-1 overflow-hidden rounded-full bg-line-soft"><span className="block h-full rounded-full bg-hud" style={{ width: `${(n / sum) * 100}%` }} /></span>
            <span className="num w-10 shrink-0 text-right text-muted">{pct(n, sum)} %</span>
          </div>
        ))}
      </div>
    </div>
  );
}

export function LensScan({ sum, costs, onZoom, focus, pin, onPin }: {
  sum: Summary; costs?: Costs; onZoom: (src: string) => void;
  focus?: string | null; pin?: { key: string; n: number } | null; onPin?: (k: string | null) => void;
}) {
  const navigate = useNavigate();
  const box = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ w: 0, h: 0 });
  useLayoutEffect(() => {
    const el = box.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setSize({ w: el.clientWidth, h: el.clientHeight }));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const mobile = size.w > 0 && size.w < 560;
  const now = useMemo(() => Date.now(), [sum]);

  // géométrie : objectif centré au-dessus de la pellicule
  const STRIP = 118;
  const W = size.w, H = mobile ? Math.min(size.w, 400) + 24 : size.h;
  const cxp = W / 2, cyp = mobile ? H / 2 + 12 : (H - STRIP) / 2 + 14;
  const R = Math.max(60, mobile ? Math.min(W, H - 24) / 2 - 34 : Math.min((H - STRIP) / 2 - 44, (W - 2 * 160) / 2 - 30));
  const rA0 = R * 0.8, rA1 = R * 0.97, rB0 = R * 0.66, rB1 = R * 0.76, rC0 = R * 0.57, rC1 = R * 0.63, rG = R * 0.53;

  const t0 = now - WINDOW * DAY;
  const GAP = 0.09;
  const ang = (t: number) => -Math.PI / 2 + GAP + ((t - t0) / (now - t0)) * (2 * Math.PI - 2 * GAP);
  const pt = (a: number, r: number): [number, number] => [cxp + r * Math.cos(a), cyp + r * Math.sin(a)];
  const annulus = (r0: number, r1: number, a0: number, a1: number) => {
    const large = a1 - a0 > Math.PI ? 1 : 0;
    const [x0, y0] = pt(a0, r1), [x1, y1] = pt(a1, r1), [x2, y2] = pt(a1, r0), [x3, y3] = pt(a0, r0);
    return `M${x0},${y0} A${r1},${r1} 0 ${large} 1 ${x1},${y1} L${x2},${y2} A${r0},${r0} 0 ${large} 0 ${x3},${y3} Z`;
  };

  const { recent, failed, done, byFamily, success, last, lastImage } = sum;
  const imgDone = done.filter((g) => g.kind !== 'text');
  const month = monthTotal(costs);

  // parts des bagues : images par modèle (une réponse texte compte pour un), puis images par taille
  const familyArcs = useMemo(() => {
    const rows = MODELS.map((m) => ({ ...m, n: byFamily.get(m.key)?.images ?? 0 })).filter((r) => r.n > 0);
    const other = byFamily.get('autre')?.images ?? 0;
    if (other) rows.push({ key: 'autre', label: 'Autres', color: 'var(--m-other)', n: other });
    return rows;
  }, [byFamily]);
  const sizeRows = useMemo(() => countBy(imgDone, (g) => g.params.size ?? 'auto', (g) => g.images.length), [imgDone]);

  const tags: Tag[] = useMemo(() => {
    const left: Tag[] = MODELS.map((m) => {
      const e = byFamily.get(m.key);
      const gens = e?.gens ?? [];
      const ok = gens.filter((g) => g.status === 'done');
      const text = m.key === 'texte';
      const lastG = [...ok].reverse()[0];
      const timed = ok.filter((g) => g.doneAt).map((g) => g.doneAt! - g.ts).sort((a, b) => a - b);
      const med = timed.length ? timed[Math.floor(timed.length / 2)] : null;
      const share = sum.images + (byFamily.get('texte')?.images ?? 0);
      return {
        key: `m:${m.key}`, side: 'left', label: m.label.replace('gpt-image-', 'image '), icon: text ? MessageSquareText : Sparkles, color: m.color,
        tone: familyTone(gens),
        value: text ? plural(e?.images ?? 0, 'réponse') : plural(e?.images ?? 0, 'image'),
        sub: gens.length ? `${pct(e?.images ?? 0, share)} % · ${money(e?.cost ?? 0)}` : 'pas utilisé',
        match: (g) => familyOf(g) === m.key,
        body: <>
          <div className="grid grid-cols-3 gap-2">
            <HudStat label={text ? 'Réponses' : 'Images'} value={e?.images ?? 0} color={m.color} />
            <HudStat label="Demandes" value={gens.length} />
            <HudStat label={text ? 'Tokens' : 'Coût est.'} value={text ? ok.reduce((n, g) => n + (g.tokens ?? 0), 0).toLocaleString('fr-FR') : money(e?.cost ?? 0)} />
          </div>
          {!gens.length && <p className="mt-2 text-[12px] text-muted">Pas utilisé ces 30 derniers jours.</p>}
          {!text && ok.length > 0 && <p className="mt-2 text-[12px] text-muted">
            Qualité la plus demandée : <span className="text-text">{top(countBy(ok, (g) => g.params.quality ?? 'auto'))}</span>, taille : <span className="text-text">{top(countBy(ok, (g) => g.params.size ?? 'auto'))}</span>.
            {med !== null && <> Durée médiane : <span className="num text-text">{seconds(med)}</span>.</>}
          </p>}
          {gens.length - ok.length > 0 && <p className="mt-1 text-[12px] text-muted">{plural(gens.filter((g) => g.status === 'error').length, 'échec')} sur {plural(gens.length, 'demande')}.</p>}
          {lastG && <p className="mt-2 border-t border-line-soft pt-2 text-[11.5px] text-faint">Dernière demande {ago(lastG.ts)} : « {excerpt(lastG.prompt, 90)} »</p>}
        </>,
      };
    });

    const sizeLabel = (k: string) => SIZES.find((s) => s.key === k)?.label ?? k;
    const sizeSum = sizeRows.reduce((a, [, n]) => a + n, 0);
    const errors = [...failed].reverse();
    const right: Tag[] = [
      {
        key: 'sizes', side: 'right', label: 'Tailles', icon: Crop, color: 'var(--hud)', tone: sizeRows.length ? 'ok' : 'none',
        value: sizeRows.length ? sizeLabel(sizeRows[0][0]) : '—', sub: sizeRows.length ? `${pct(sizeRows[0][1], sizeSum)} % des images` : 'aucune image',
        match: (g) => g.kind !== 'text',
        body: <>
          {!sizeRows.length && <p className="text-[12px] text-muted">Aucune image ces 30 derniers jours.</p>}
          <Split title="Taille" rows={sizeRows.map(([k, n]) => [sizeLabel(k), n])} />
          <Split title="Qualité" rows={countBy(imgDone, (g) => g.params.quality ?? 'auto', (g) => g.images.length)} />
          <Split title="Format" rows={countBy(imgDone, (g) => g.params.format ?? 'png', (g) => g.images.length)} />
        </>,
      },
      {
        key: 'ok', side: 'right', label: 'Réussite', icon: AlertTriangle, color: 'var(--hud)', tone: successTone(success),
        value: success === null ? '—' : `${Math.round(success * 100)} %`, sub: plural(failed.length, 'échec') + ' · 30 j',
        match: (g) => g.status === 'error',
        body: <>
          <div className="grid grid-cols-3 gap-2">
            <HudStat label="Réussies" value={done.length} color="var(--good)" />
            <HudStat label="Échecs" value={failed.length} color={failed.length ? 'var(--bad)' : undefined} />
            <HudStat label="Taux" value={success === null ? '—' : `${Math.round(success * 100)} %`} />
          </div>
          {errors.length > 0 ? (
            <ol className="mt-2.5 space-y-1.5 border-t border-line-soft pt-2 text-[11.5px]">
              {errors.slice(0, 3).map((g) => <li key={g.id} className="text-muted"><span className="num text-faint">{short(g.ts)}</span> · <span className="text-bad">{excerpt(g.error ?? '', 110)}</span></li>)}
            </ol>
          ) : <p className="mt-2 text-[12px] text-muted">{recent.length ? 'Aucun échec ces 30 derniers jours.' : 'Aucune demande ces 30 derniers jours.'}</p>}
        </>,
      },
      {
        key: 'cost', side: 'right', label: 'Dépenses', icon: CircleDollarSign, color: 'var(--hud)',
        tone: costs?.available && costs.error ? 'bad' : month !== null || sum.cost30 > 0 ? 'ok' : 'none',
        value: month !== null ? money(month) : money(sum.cost30), sub: month !== null ? 'ce mois · API OpenAI' : 'estimé · 30 j',
        match: (g) => (g.cost ?? 0) > 0,
        body: <>
          <div className="grid grid-cols-3 gap-2">
            <HudStat label="Mois (API)" value={month !== null ? money(month) : '—'} color="var(--hud)" />
            <HudStat label="30 j (estimé)" value={money(sum.cost30)} />
            <HudStat label="Par image" value={sum.perImage === null ? '—' : money(sum.perImage)} />
          </div>
          <p className="mt-2 text-[12px] text-muted">
            {!costs?.available ? 'Dépenses réelles : définis OPENAI_ADMIN_KEY sur le serveur.' : costs.error ? <span className="text-bad">API Costs : {costs.error}</span> : 'Dépenses réelles du mois, toutes apps de l’organisation OpenAI.'}
            {' '}Estimations locales : tokens × tarif, {money(sum.costAll)} depuis le début.
          </p>
          <a href={BILLING} target="_blank" rel="noopener" className="label mt-3 inline-block hover:text-hud" style={{ color: 'var(--hud)' }}>facturation OpenAI →</a>
        </>,
      },
      {
        key: 'last', side: 'right', label: 'Dernière', icon: Clock3, color: 'var(--hud)', tone: last ? 'ok' : 'none',
        value: last ? short(last.doneAt ?? last.ts) : '—', sub: last ? excerpt(last.prompt, 28) : 'rien encore',
        match: (g) => !!last && g.id === last.id,
        body: last ? <>
          {lastImage && <button type="button" onClick={() => onZoom(lastImage.images[0])} className="checker mb-2 block w-full overflow-hidden rounded-md border border-line">
            <img src={lastImage.images[0]} alt="" className="mx-auto max-h-40 object-contain" />
          </button>}
          {last.kind === 'text' && <p className="mb-2 line-clamp-4 whitespace-pre-wrap rounded-md border border-line bg-panel-2 p-2 text-[12px]">{last.text}</p>}
          <p className="text-[12.5px] text-text/90">« {excerpt(last.prompt, 160)} »</p>
          <p className="mt-1 text-[11.5px] text-faint">{last.session.name} · {last.params.model} · {ago(last.doneAt ?? last.ts)}</p>
          <button type="button" className="label mt-3 inline-block hover:text-hud" style={{ color: 'var(--hud)' }} onClick={() => { selectSession(last.session.id); navigate('/studio'); }}>ouvrir la session →</button>
        </> : <p className="text-[12px] text-muted">Aucune génération réussie pour l’instant.</p>,
      },
    ];
    return [...left, ...right];
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sum, costs, size.w]);

  // survol, sélection au clic, et ouverture depuis l'extérieur (« En bref »)
  const [hover, setHover] = useState<string | null>(null);
  const [pinned, setPinned] = useState<string | null>(null);
  const frame = useDismiss<HTMLDivElement>(pinned !== null, () => setPinned(null));
  useEffect(() => { setPinned(pin ? pin.key : null); }, [pin]);
  useEffect(() => { onPin?.(pinned); }, [pinned, onPin]);
  const activeKey = pinned ?? focus ?? null;
  const active = tags.find((t) => t.key === activeKey) ?? null;
  const lit = active ?? tags.find((t) => t.key === hover) ?? null;

  // traits : de l'étiquette vers le centre ; ils passent sous l'objectif, le point marque leur entrée sur la bague
  const tagEls = useRef<Record<string, HTMLButtonElement | null>>({});
  const [lines, setLines] = useState<Record<string, { points: string; dot: [number, number] }>>({});
  useLayoutEffect(() => {
    if (mobile || !W) { setLines({}); return; }
    const out: Record<string, { points: string; dot: [number, number] }> = {};
    for (const t of tags) {
      const el = tagEls.current[t.key];
      if (!el) continue;
      const x0 = t.side === 'left' ? el.offsetLeft + el.offsetWidth : el.offsetLeft, y0 = el.offsetTop + el.offsetHeight / 2;
      const ex = x0 + (t.side === 'left' ? 18 : -18);
      const a = Math.atan2(y0 - cyp, ex - cxp);
      out[t.key] = { points: `${x0},${y0} ${ex},${y0} ${cxp},${cyp}`, dot: pt(a, R + 4) };
    }
    setLines(out);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tags, mobile, W, H]);

  // diaphragme : hexagone ouvert selon le taux de réussite, lames prolongées jusqu'au bord du verre
  const open = success === null ? 0.5 : success;
  const rAp = rG * (0.3 + 0.6 * open);
  const hex = Array.from({ length: 6 }, (_, i) => pt((i * Math.PI) / 3 + 0.3, rAp));
  const blades = hex.map((v, i) => {
    const w = hex[(i + 1) % 6];
    const dx = w[0] - v[0], dy = w[1] - v[1], l = Math.hypot(dx, dy), ux = dx / l, uy = dy / l;
    const px = w[0] - cxp, py = w[1] - cyp, b = px * ux + py * uy, c = px * px + py * py - rG * rG;
    const t = -b + Math.sqrt(Math.max(0, b * b - c));
    return `M${v[0]},${v[1]} L${w[0] + t * ux},${w[1] + t * uy}`;
  });

  const tickOpacity = (g: Gen) => (lit ? (lit.match(g) ? 1 : 0.12) : g.status === 'error' ? 0.9 : 0.8);
  const POP_W = 300;
  const popStyle = (t: Tag): CSSProperties => {
    const el = tagEls.current[t.key];
    if (mobile || !el) return {};
    const below = el.offsetTop > H / 2;
    return { ...(t.side === 'left' ? { left: 12 } : { right: 12 }), width: POP_W,
      ...(below ? { bottom: Math.max(8, H - el.offsetTop - el.offsetHeight) } : { top: Math.max(8, el.offsetTop) }) };
  };

  const tagButton = (t: Tag, i: number) => {
    const on = lit?.key === t.key;
    return (
      <button key={t.key} ref={(el) => { tagEls.current[t.key] = el; }} type="button" aria-expanded={activeKey === t.key}
        onMouseEnter={() => setHover(t.key)} onMouseLeave={() => setHover(null)} onFocus={() => setHover(t.key)} onBlur={() => setHover(null)}
        onClick={() => setPinned((k) => (k === t.key ? null : t.key))}
        className={cx('hud-tag rounded-md px-2.5 py-1.5 transition-opacity duration-300', active && active.key !== t.key && 'opacity-25',
          mobile ? 'w-full min-w-0 text-left' : cx('absolute z-10 w-[140px]', t.side === 'left' ? 'left-3 text-left' : 'right-3 text-right'))}
        style={{ ...(mobile ? {} : { top: `${7 + i * 17.5}%` }), ['--c' as string]: t.color }} data-on={on}>
        <div className={cx('flex items-center gap-1.5', !mobile && t.side === 'right' && 'flex-row-reverse')}>
          <t.icon size={12} style={{ color: t.color }} className="shrink-0" />
          <span className="label truncate !text-[9px] !tracking-[0.12em]" style={{ color: t.color }}>{t.label}</span>
          <span className={!mobile && t.side === 'right' ? 'mr-auto' : 'ml-auto'}><StatusDot tone={t.tone} size={6} /></span>
        </div>
        <div className="num truncate text-[16px] font-semibold leading-tight">{t.value}</div>
        {t.sub && <div className="truncate text-[10.5px] text-muted">{t.sub}</div>}
      </button>
    );
  };
  const leftTags = tags.filter((t) => t.side === 'left'), rightTags = tags.filter((t) => t.side === 'right');

  // pellicule : les dernières images (une par demande), de la plus ancienne à la plus récente
  // autant de vues que la largeur le permet (82 px + 8 px d'écart), sans vue coupée
  const fit = mobile ? 12 : Math.max(1, Math.floor((W - 24 - 16 + 8) / 90));
  const shots = useMemo(() => imgDone.slice(-fit).map((g) => ({ g, src: g.images[0] })), [imgDone, fit]);
  const film = (
    <div className={cx('flex gap-2 overflow-hidden rounded-md border border-line bg-overlay/80 px-2 py-3',
      '[background-image:repeating-linear-gradient(90deg,var(--line)_0_6px,transparent_6px_14px),repeating-linear-gradient(90deg,var(--line)_0_6px,transparent_6px_14px)] [background-position:0_3px,0_calc(100%-3px)] [background-repeat:repeat-x] [background-size:auto_4px]',
      mobile ? 'overflow-x-auto' : 'justify-end')} aria-label="Pellicule : dernières images">
      {shots.length ? shots.map(({ g, src }) => (
        <button key={g.id} type="button" onClick={() => onZoom(src)} title={`${g.prompt}\n${g.params.model} · ${g.params.size} · ${ago(g.ts)}`}
          className={cx('checker relative h-[62px] w-[82px] shrink-0 overflow-hidden rounded-sm border transition', lit?.match(g) ? 'border-hud' : 'border-line', lit && !lit.match(g) && 'opacity-30')}>
          <img src={src} alt="" className="h-full w-full object-cover" />
          <span className="num absolute bottom-0 left-0 bg-black/65 px-1 text-[8.5px] text-white" style={{ boxShadow: `inset 2px 0 0 ${colorOf(g)}` }}>{short(g.ts)}</span>
        </button>
      )) : <span className="label px-2 py-5 !text-[9.5px]">Pellicule vide : les images apparaîtront ici</span>}
    </div>
  );

  return (
    <div ref={frame} className="relative h-full">
      <div ref={box} className={cx('relative select-none', mobile ? 'h-auto' : 'h-[640px] lg:h-full lg:min-h-[700px]')} style={mobile ? { height: H } : undefined}>
        <ScanBackdrop label={`Objectif · ${WINDOW} jours`} />

        {W > 0 && (
          <svg className="absolute inset-0 h-full w-full overflow-visible" role="img" aria-label={`${plural(sum.images, 'image')} en ${WINDOW} jours, réussite ${success === null ? 'inconnue' : Math.round(success * 100) + ' %'}`}>
            <defs>
              <radialGradient id="lens-glass"><stop offset="0%" stopColor="var(--hud)" stopOpacity={0.16} /><stop offset="100%" stopColor="var(--hud)" stopOpacity={0.02} /></radialGradient>
            </defs>

            {/* viseur : équerres autour de l'objectif */}
            <g stroke="var(--hud)" strokeWidth={1.3} fill="none" opacity={0.5}>
              {!mobile && cxp - R - 40 > 160 && [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([sx, sy]) => {
                const x = cxp + sx * (R + 40), y = cyp + sy * (R + 40), l = 18;
                return <path key={`${sx}${sy}`} d={`M${x},${y - sy * l} L${x},${y} L${x - sx * l},${y}`} />;
              })}
            </g>

            {/* traits vers les étiquettes */}
            {!mobile && tags.map((t) => {
              const on = lit?.key === t.key, l = lines[t.key];
              if (!l) return null;
              return <polyline key={t.key} points={l.points} fill="none" stroke={t.color} strokeWidth={on ? 1.4 : 1} strokeDasharray={on ? '4 4' : undefined}
                className={cx('pointer-events-none', on && 'dash')} opacity={on ? 1 : lit ? 0.18 : 0.5} />;
            })}

            {/* corps de l'objectif (opaque : les traits passent dessous) */}
            <circle cx={cxp} cy={cyp} r={R + 4} fill="var(--panel)" />
            <circle cx={cxp} cy={cyp} r={R + 3} fill="none" stroke="var(--hud)" strokeWidth={1.2} opacity={0.6} style={{ filter: 'drop-shadow(0 0 6px var(--hud))' }} />
            <circle cx={cxp} cy={cyp} r={R * 0.985} fill="none" stroke="var(--hud)" strokeWidth={0.7} strokeDasharray="1 5" opacity={0.5} className="lens-spin" style={{ transformOrigin: `${cxp}px ${cyp}px` }} />

            {/* graduations des jours sur la bague */}
            {Array.from({ length: WINDOW + 1 }, (_, i) => {
              const a = ang(t0 + i * DAY), major = (WINDOW - i) % 10 === 0;
              const [x1, y1] = pt(a, R + 5), [x2, y2] = pt(a, R + (major ? 13 : 9));
              const [tx, ty] = pt(a, R + (mobile ? 21 : 25));
              const d = WINDOW - i;
              return <g key={i}>
                <line x1={x1} y1={y1} x2={x2} y2={y2} stroke="var(--hud)" strokeWidth={major ? 1.4 : 0.7} opacity={major ? 0.9 : 0.45} />
                {major && <text x={tx} y={ty} textAnchor={d === 0 ? 'end' : d === WINDOW ? 'start' : 'middle'} dominantBaseline="middle" className="num" fill="var(--muted)" fontSize={mobile ? 9 : 10}>{d === 0 ? 'auj.' : `−${d} j`}</text>}
              </g>;
            })}
            {/* aujourd'hui : repère en haut */}
            {(() => { const [x, y] = pt(-Math.PI / 2, R + 7); return <path d={`M${x - 5},${y - 9} L${x + 5},${y - 9} L${x},${y - 1} Z`} fill="var(--text)" opacity={0.75} />; })()}

            {/* bague A : une demande = un trait */}
            <circle cx={cxp} cy={cyp} r={(rA0 + rA1) / 2} fill="none" stroke="var(--line-soft)" strokeWidth={rA1 - rA0} />
            {recent.map((g) => {
              const a = ang(g.ts);
              const err = g.status === 'error';
              const len = err ? 0.3 : g.kind === 'text' ? 0.5 : 0.35 + 0.65 * Math.min(1, (g.images.length || g.params.n || 1) / 4);
              const [x1, y1] = pt(a, rA0 + 1), [x2, y2] = pt(a, rA0 + 1 + (rA1 - rA0 - 2) * len);
              const c = err ? 'var(--bad)' : g.status === 'pending' ? 'var(--muted)' : colorOf(g);
              const on = lit?.match(g);
              return <g key={g.id} opacity={tickOpacity(g)} style={{ transition: 'opacity .3s' }}>
                <line x1={x1} y1={y1} x2={x2} y2={y2} stroke={c} strokeWidth={on ? 2.6 : 2} strokeLinecap="round" style={on ? { filter: `drop-shadow(0 0 4px ${c})` } : undefined} />
                {err && <circle cx={x2} cy={y2} r={2.2} fill={c} />}
                <title>{`${g.prompt}\n${g.params.model} · ${new Date(g.ts).toLocaleString('fr-FR')}${err ? ' · échec' : ''}`}</title>
              </g>;
            })}
            {lit?.key === 'last' && last && last.ts >= t0 && (() => { const [x, y] = pt(ang(last.ts), (rA0 + rA1) / 2); return <circle cx={x} cy={y} r={6} fill="var(--hud)" className="ping" opacity={0.6} />; })()}

            {/* bague B : images par modèle */}
            {familyArcs.length ? (() => {
              const total = familyArcs.reduce((a, r) => a + r.n, 0);
              let a0 = -Math.PI / 2;
              return familyArcs.map((r) => {
                const span = (r.n / total) * 2 * Math.PI, a1 = a0 + span;
                const gap = familyArcs.length > 1 ? 0.025 : 0;
                const d = span >= 2 * Math.PI - 0.001 ? null : annulus(rB0, rB1, a0 + gap, a1 - gap);
                const on = lit?.key === `m:${r.key}`;
                const el = d ? <path key={r.key} d={d} fill={r.color} opacity={lit ? (on ? 1 : 0.2) : 0.85} style={{ transition: 'opacity .3s', filter: on ? `drop-shadow(0 0 6px ${r.color})` : undefined }}><title>{`${r.label} : ${r.n}`}</title></path>
                  : <circle key={r.key} cx={cxp} cy={cyp} r={(rB0 + rB1) / 2} fill="none" stroke={r.color} strokeWidth={rB1 - rB0} opacity={lit ? (on ? 1 : 0.2) : 0.85} />;
                a0 = a1;
                return el;
              });
            })() : <circle cx={cxp} cy={cyp} r={(rB0 + rB1) / 2} fill="none" stroke="var(--line-soft)" strokeWidth={rB1 - rB0} />}

            {/* bague C : images par taille */}
            {sizeRows.length ? (() => {
              const total = sizeRows.reduce((a, [, n]) => a + n, 0);
              let a0 = -Math.PI / 2;
              const on = lit?.key === 'sizes';
              return sizeRows.map(([k, n], i) => {
                const span = (n / total) * 2 * Math.PI, a1 = a0 + span;
                const gap = sizeRows.length > 1 ? 0.03 : 0;
                const op = [0.9, 0.6, 0.4, 0.25][i] ?? 0.2;
                const el = span >= 2 * Math.PI - 0.001
                  ? <circle key={k} cx={cxp} cy={cyp} r={(rC0 + rC1) / 2} fill="none" stroke="var(--hud)" strokeWidth={rC1 - rC0} opacity={op} />
                  : <path key={k} d={annulus(rC0, rC1, a0 + gap, a1 - gap)} fill="var(--hud)" opacity={lit && !on ? op * 0.3 : op} style={{ transition: 'opacity .3s', filter: on ? 'drop-shadow(0 0 5px var(--hud))' : undefined }}><title>{`${SIZES.find((s) => s.key === k)?.label ?? k} : ${n}`}</title></path>;
                a0 = a1;
                return el;
              });
            })() : <circle cx={cxp} cy={cyp} r={(rC0 + rC1) / 2} fill="none" stroke="var(--line-soft)" strokeWidth={rC1 - rC0} />}

            {/* verre et diaphragme */}
            <circle cx={cxp} cy={cyp} r={rG} fill="var(--bg)" stroke="var(--hud)" strokeWidth={1} opacity={0.95} />
            <path d={`M${cxp - rG},${cyp} a${rG},${rG} 0 1,0 ${2 * rG},0 a${rG},${rG} 0 1,0 ${-2 * rG},0 Z M${hex.map((p) => p.join(',')).join(' L')} Z`} fillRule="evenodd"
              fill="color-mix(in srgb, var(--hud) 9%, var(--panel))" opacity={lit?.key === 'ok' ? 1 : 0.9} />
            <g stroke="var(--hud)" strokeWidth={0.9} fill="none" opacity={lit?.key === 'ok' ? 0.95 : 0.55} style={{ transition: 'opacity .3s' }}>
              {blades.map((d, i) => <path key={i} d={d} />)}
              <polygon points={hex.map((p) => p.join(',')).join(' ')} strokeWidth={1.3} />
            </g>
            <circle cx={cxp} cy={cyp} r={rAp * 0.95} fill="url(#lens-glass)" />
            <path d={(() => { const [x0, y0] = pt(Math.PI * 1.08, rG * 0.82), [x1, y1] = pt(Math.PI * 1.38, rG * 0.82); return `M${x0},${y0} A${rG * 0.82},${rG * 0.82} 0 0 1 ${x1},${y1}`; })()}
              fill="none" stroke="white" strokeWidth={3} strokeLinecap="round" opacity={0.22} />
            <text x={cxp} y={cyp - 3} textAnchor="middle" dominantBaseline="middle" className="num glow" fill="var(--text)" fontSize={Math.max(15, rG * 0.3)} fontWeight={600}>{sum.images.toLocaleString('fr-FR')}</text>
            <text x={cxp} y={cyp + Math.max(15, rG * 0.3) * 0.75} textAnchor="middle" className="label" fill="var(--muted)" style={{ fontSize: 9 }}>{sum.images > 1 ? 'images' : 'image'} · {WINDOW} j</text>

            {/* points d'entrée des traits, sur la bague */}
            {!mobile && tags.map((t) => {
              const on = lit?.key === t.key, l = lines[t.key];
              if (!l) return null;
              return (
                <g key={t.key} style={{ color: t.color }} opacity={on ? 1 : lit ? 0.18 : 0.6} className="pointer-events-none">
                  <circle cx={l.dot[0]} cy={l.dot[1]} r={on ? 7 : 5} fill="currentColor" className="ping" opacity={0.45} />
                  <circle cx={l.dot[0]} cy={l.dot[1]} r={on ? 3.5 : 2.5} fill="currentColor" />
                </g>
              );
            })}
          </svg>
        )}

        {!mobile && <>{leftTags.map(tagButton)}{rightTags.map(tagButton)}</>}
        {!mobile && W > 0 && <div className="absolute inset-x-3 bottom-3">{film}</div>}

        {active && !mobile && (
          <HudPop key={active.key} title={active.label} color={active.color} tone={active.tone} icon={active.icon} onClose={pinned ? () => setPinned(null) : undefined}
            className="absolute" style={popStyle(active)}>
            {active.body}
          </HudPop>
        )}
      </div>

      {mobile && (
        <div className="space-y-2 p-3 pt-0">
          <div className="grid grid-cols-2 gap-2">{tags.map(tagButton)}</div>
          {active && (
            <HudPop key={active.key} title={active.label} color={active.color} tone={active.tone} icon={active.icon} onClose={() => setPinned(null)} className="relative w-full">
              {active.body}
            </HudPop>
          )}
          {film}
        </div>
      )}
    </div>
  );
}

