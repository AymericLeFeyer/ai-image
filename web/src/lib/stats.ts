// Chiffres du centre de contrôle, calculés sur les générations gardées dans le navigateur.
import { IMAGE_MODELS, type Item, type Session } from './store';

export const DAY = 86_400_000;
export const WINDOW = 30;

export interface Gen extends Item { session: Session }

/** Une famille de modèles = une couleur. */
export const MODELS: { key: string; label: string; color: string }[] = [
  { key: 'gpt-image-1.5', label: 'gpt-image-1.5', color: 'var(--m-15)' },
  { key: 'gpt-image-1', label: 'gpt-image-1', color: 'var(--m-1)' },
  { key: 'gpt-image-1-mini', label: 'gpt-image-1-mini', color: 'var(--m-mini)' },
  { key: 'texte', label: 'Texte', color: 'var(--m-text)' },
];
/** Clé de famille d'une génération : son modèle d'image, ou « texte ». */
export const familyOf = (g: Item) => (g.kind === 'text' ? 'texte' : (IMAGE_MODELS as readonly string[]).includes(g.params.model) ? g.params.model : 'autre');
export const colorOf = (g: Item) => MODELS.find((m) => m.key === familyOf(g))?.color ?? 'var(--m-other)';

export const SIZES: { key: string; label: string }[] = [
  { key: '1024x1024', label: 'Carré' }, { key: '1536x1024', label: 'Paysage' }, { key: '1024x1536', label: 'Portrait' }, { key: 'auto', label: 'Auto' },
];

export const median = (xs: number[]) => { if (!xs.length) return null; const s = [...xs].sort((a, b) => a - b); const m = Math.floor(s.length / 2); return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };
export const clamp = (v: number) => Math.max(0, Math.min(100, v));
export const countBy = <T,>(xs: T[], key: (x: T) => string, weight: (x: T) => number = () => 1) => {
  const m = new Map<string, number>();
  for (const x of xs) m.set(key(x), (m.get(key(x)) ?? 0) + weight(x));
  return [...m].sort((a, b) => b[1] - a[1]);
};
export const plural = (n: number, one: string, many = one + 's') => `${n.toLocaleString('fr-FR')} ${n > 1 ? many : one}`;
export const seconds = (ms: number | null) => (ms === null ? '—' : ms < 60_000 ? `${Math.round(ms / 1000)} s` : `${Math.floor(ms / 60_000)} min ${String(Math.round((ms % 60_000) / 1000)).padStart(2, '0')}`);
export const excerpt = (s: string, n = 70) => (s.length > n ? s.slice(0, n - 1).trimEnd() + '…' : s);

/** Toutes les générations, de la plus ancienne à la plus récente. */
export function flatten(sessions: Session[]): Gen[] {
  return sessions.flatMap((s) => s.items.map((i) => ({ ...i, session: s }))).sort((a, b) => a.ts - b.ts);
}

export interface Summary {
  all: Gen[];
  /** les 30 derniers jours */
  recent: Gen[];
  done: Gen[];
  failed: Gen[];
  images: number;
  /** images (et réponses texte) par famille de modèle, sur 30 jours */
  byFamily: Map<string, { gens: Gen[]; images: number; cost: number }>;
  /** taux de réussite sur 30 jours (null sans demande terminée) */
  success: number | null;
  /** durée médiane d'une génération d'image réussie (ms) */
  speed: number | null;
  speedN: number;
  /** coût moyen estimé d'une image (30 j) */
  perImage: number | null;
  cost30: number;
  costAll: number;
  last: Gen | null;
  lastImage: Gen | null;
}

export function summarize(sessions: Session[], now = Date.now()): Summary {
  const all = flatten(sessions);
  const recent = all.filter((g) => g.ts >= now - WINDOW * DAY);
  const settled = recent.filter((g) => g.status !== 'pending');
  const done = settled.filter((g) => g.status === 'done');
  const failed = settled.filter((g) => g.status === 'error');
  const imgDone = done.filter((g) => g.kind !== 'text');
  const images = imgDone.reduce((n, g) => n + g.images.length, 0);
  const byFamily = new Map<string, { gens: Gen[]; images: number; cost: number }>();
  for (const g of recent) {
    const f = familyOf(g);
    const e = byFamily.get(f) ?? { gens: [], images: 0, cost: 0 };
    e.gens.push(g);
    if (g.status === 'done') e.images += g.kind === 'text' ? 1 : g.images.length;
    e.cost += g.cost || 0;
    byFamily.set(f, e);
  }
  const timed = imgDone.filter((g) => g.doneAt).map((g) => g.doneAt! - g.ts);
  const priced = imgDone.filter((g) => (g.cost || 0) > 0);
  const pricedImages = priced.reduce((n, g) => n + g.images.length, 0);
  return {
    all, recent, done, failed, images, byFamily,
    success: settled.length ? done.length / settled.length : null,
    speed: median(timed), speedN: timed.length,
    perImage: pricedImages ? priced.reduce((a, g) => a + (g.cost || 0), 0) / pricedImages : null,
    cost30: recent.reduce((a, g) => a + (g.cost || 0), 0),
    costAll: all.reduce((a, g) => a + (g.cost || 0), 0),
    last: [...all].reverse().find((g) => g.status === 'done') ?? null,
    lastImage: [...all].reverse().find((g) => g.status === 'done' && g.kind !== 'text' && g.images.length) ?? null,
  };
}

/** Valeur par jour sur les n derniers jours (du plus ancien à aujourd'hui), jours locaux. */
export function perDay(gens: Gen[], n: number, value: (g: Gen) => number, now = Date.now()) {
  const today = new Date(now); today.setHours(0, 0, 0, 0);
  const t0 = today.getTime() - (n - 1) * DAY;
  const out = Array.from({ length: n }, () => 0);
  for (const g of gens) {
    const i = Math.floor((g.ts - t0) / DAY);
    if (i >= 0 && i < n) out[i] += value(g);
  }
  return out;
}
