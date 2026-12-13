// Sessions et générations : gardées dans le navigateur (IndexedDB « imgstudio », la même base que l'ancienne interface),
// relayées vers OpenAI par le serveur (/api/…), qui ajoute la clé.
import { useSyncExternalStore } from 'react';
import { toast } from 'sonner';

export type Out = 'image' | 'text';
export interface ImageParams { model: string; size: string; quality: string; n: number; format: string; bg: string }
export interface TextParams { model: string; ctx: boolean; ctxN: number }
export interface Item {
  id: string;
  kind?: 'text';
  prompt: string;
  params: ImageParams & Partial<TextParams> | TextParams & Partial<ImageParams>;
  refs: string[];
  images: string[];
  status: 'pending' | 'done' | 'error';
  /** début de la demande (ms) */
  ts: number;
  /** fin de la demande (ms) ; absent sur les générations faites avant la nouvelle interface */
  doneAt?: number;
  cost?: number;
  mem?: boolean;
  autoRef?: boolean;
  error?: string;
  text?: string;
  tokens?: number;
  hist?: number;
}
export interface Session { id: string; name: string; created: number; items: Item[] }

export const IMAGE_MODELS = ['gpt-image-1.5', 'gpt-image-1', 'gpt-image-1-mini'] as const;
export const TEXT_MODELS = ['gpt-5.1', 'gpt-5', 'gpt-5-mini', 'gpt-4.1'] as const;
// $ par million de tokens : [texte in, image in, image out] — ESTIMATION, vérifie sur openai.com/api/pricing
export const PRICE: Record<string, [number, number, number]> = { 'gpt-image-1.5': [5, 8, 32], 'gpt-image-1': [5, 10, 40], 'gpt-image-1-mini': [2, 2.5, 8] };

export const uid = () => Math.random().toString(36).slice(2, 10);
export const money = (v: number) => '$' + v.toFixed(v < 1 ? 3 : 2);
export const sumCost = (s: Session) => s.items.reduce((a, i) => a + (i.cost || 0), 0);

/* ---------- IndexedDB ---------- */
let db: IDBDatabase | null = null;
const idb = () => new Promise<IDBDatabase>((res, rej) => {
  const r = indexedDB.open('imgstudio', 1);
  r.onupgradeneeded = () => r.result.createObjectStore('sessions', { keyPath: 'id' });
  r.onsuccess = () => res(r.result);
  r.onerror = () => rej(r.error);
});
const tx = <T,>(mode: IDBTransactionMode, fn: (st: IDBObjectStore) => IDBRequest<T>) => new Promise<T>((res, rej) => {
  const t = db!.transaction('sessions', mode);
  const out = fn(t.objectStore('sessions'));
  t.oncomplete = () => res(out.result);
  t.onerror = () => rej(t.error);
});
const save = (s: Session) => tx('readwrite', (st) => st.put(s)).catch((e) => toast.error('Enregistrement impossible : ' + (e as Error).message));
const remove = (id: string) => tx('readwrite', (st) => st.delete(id));
const all = () => tx<Session[]>('readonly', (st) => st.getAll());

/* ---------- état partagé ---------- */
interface State {
  ready: boolean;
  /** de la plus récente à la plus ancienne */
  sessions: Session[];
  cur: string | null;
  /** images jointes à la prochaine demande (data URL) */
  atts: string[];
  /** brouillon du prompt */
  draft: string;
  /** dernière génération ajoutée (le fil défile jusqu'à elle) */
  added: number;
}
let state: State = { ready: false, sessions: [], cur: null, atts: [], draft: '', added: 0 };
const listeners = new Set<() => void>();
const set = (patch: Partial<State>) => { state = { ...state, ...patch }; listeners.forEach((l) => l()); };
const subscribe = (l: () => void) => { listeners.add(l); return () => { listeners.delete(l); }; };
export function useStore<T>(sel: (s: State) => T): T { return useSyncExternalStore(subscribe, () => sel(state)); }
export const getState = () => state;

const sorted = (xs: Session[]) => [...xs].sort((a, b) => b.created - a.created);
const newSession = (): Session => ({ id: uid(), name: 'Session ' + (state.sessions.length + 1), created: Date.now(), items: [] });

/** Remplace une session (par son id) et l'enregistre. */
function mutate(id: string, fn: (s: Session) => Session) {
  const s = state.sessions.find((x) => x.id === id);
  if (!s) return;
  const next = fn(s);
  set({ sessions: state.sessions.map((x) => (x.id === id ? next : x)) });
  return save(next);
}
const patchItem = (sid: string, iid: string, patch: Partial<Item>) => mutate(sid, (s) => ({ ...s, items: s.items.map((i) => (i.id === iid ? { ...i, ...patch } : i)) }));

export async function initStore() {
  try {
    db = await idb();
    let sessions = await all();
    // les générations restées « en cours » (page fermée) sont marquées interrompues
    for (const s of sessions) {
      if (s.items.some((i) => i.status === 'pending')) {
        s.items = s.items.map((i) => (i.status === 'pending' ? { ...i, status: 'error', error: 'Interrompu (page fermée pendant la génération).' } : i));
        await save(s);
      }
    }
    if (!sessions.length) { const s = { id: uid(), name: 'Session 1', created: Date.now(), items: [] }; await save(s); sessions = [s]; }
    sessions = sorted(sessions);
    set({ ready: true, sessions, cur: sessions[0].id });
  } catch (e) {
    toast.error('Stockage du navigateur indisponible : ' + (e as Error).message);
    set({ ready: true });
  }
}

/* ---------- sessions ---------- */
export const selectSession = (id: string) => set({ cur: id });
export async function createSession() {
  const s = newSession();
  set({ sessions: sorted([...state.sessions, s]), cur: s.id });
  await save(s);
}
export const renameSession = (id: string, name: string) => mutate(id, (s) => ({ ...s, name }));
export const clearSession = (id: string) => mutate(id, (s) => ({ ...s, items: [] }));
export async function deleteSession(id: string) {
  await remove(id);
  let sessions = state.sessions.filter((s) => s.id !== id);
  if (!sessions.length) { const s = newSession(); sessions = [s]; await save(s); }
  set({ sessions, cur: state.cur === id ? sessions[0].id : state.cur });
}
export const removeItem = (sid: string, iid: string) => mutate(sid, (s) => ({ ...s, items: s.items.filter((i) => i.id !== iid) }));

/* ---------- composeur ---------- */
export const setDraft = (draft: string) => set({ draft });
export const setAtts = (atts: string[]) => set({ atts });
export const addAtt = (src: string) => set({ atts: [...state.atts, src] });
export const removeAtt = (i: number) => set({ atts: state.atts.filter((_, k) => k !== i) });
const readFile = (f: File) => new Promise<string>((r) => { const fr = new FileReader(); fr.onload = () => r(fr.result as string); fr.readAsDataURL(f); });
export async function addFiles(files: Iterable<File>) {
  const out: string[] = [];
  for (const f of files) if (f.type.startsWith('image/')) out.push(await readFile(f));
  if (out.length) set({ atts: [...state.atts, ...out] });
}
/** « Reprendre le prompt » : le prompt et ses images de référence reviennent dans le composeur. */
export const reuseItem = (it: Item) => set({ draft: it.prompt, atts: [...it.refs] });

/* ---------- options (gardées sur l'appareil, mêmes clés que l'ancienne interface) ---------- */
export interface Options { out: Out; model: string; size: string; quality: string; n: number; format: string; bg: string; tmodel: string; mem: boolean; ctx: boolean }
const DEFAULTS: Options = { out: 'image', model: 'gpt-image-1.5', size: 'auto', quality: 'auto', n: 1, format: 'png', bg: 'auto', tmodel: 'gpt-5.1', mem: true, ctx: true };
const KEPT = ['out', 'tmodel', 'model', 'size', 'quality', 'n', 'format', 'bg'] as const;
export function loadOptions(): Options {
  const o = { ...DEFAULTS };
  for (const k of KEPT) {
    const v = localStorage.getItem('opt_' + k);
    if (v === null) continue;
    if (k === 'n') o.n = +v || 1; else (o as unknown as Record<string, string>)[k] = v;
  }
  return o;
}
export function keepOption(k: keyof Options, v: string | number | boolean) {
  if ((KEPT as readonly string[]).includes(k)) localStorage.setItem('opt_' + k, String(v));
}

/* ---------- génération ---------- */
const toBlob = async (u: string) => (await fetch(u)).blob();
export function download(src: string, name: string) { const a = document.createElement('a'); a.href = src; a.download = name; a.click(); }

/** Lance la demande du composeur dans la session courante ; renvoie false si elle n'est pas partie. */
export function generate(o: Options, hasKey: boolean): boolean {
  const prompt = state.draft.trim();
  const atts = state.atts;
  if (!prompt && !atts.length) return false;
  if (!hasKey) { toast.error("OPENAI_API_KEY n'est pas définie sur le serveur : ajoute-la dans les variables d'environnement de la stack, puis redéploie."); return false; }
  if (!prompt) { toast.error('Ajoute un prompt pour décrire ce que tu veux faire des images.'); return false; }
  const sess = state.sessions.find((s) => s.id === state.cur);
  if (!sess) return false;
  void (o.out === 'text' ? generateText(sess, prompt, atts, o) : generateImage(sess, prompt, atts, o));
  return true;
}

async function start(sess: Session, item: Item) {
  set({ draft: '', atts: [], added: Date.now() });
  await mutate(sess.id, (s) => ({ ...s, items: [...s.items, item] }));
}

async function generateImage(sess: Session, prompt: string, atts: string[], o: Options) {
  const params: ImageParams = { model: o.model, size: o.size, quality: o.quality, n: o.n, format: o.format, bg: o.bg };
  const done = sess.items.filter((i) => i.status === 'done');
  const useMem = o.mem && done.length > 0;
  let sendPrompt = prompt, sendRefs = [...atts], autoRef = false;
  if (useMem) {
    const recap = done.slice(-12).map((i) => `- ${i.prompt}${i.kind === 'text' ? ' (réponse texte)' : ''}`).join('\n');
    sendPrompt = `Contexte de la session (demandes précédentes, de la plus ancienne à la plus récente) :\n${recap}\n\nNouvelle demande, à réaliser en tenant compte de ce contexte : ${prompt}`;
    const lastImg = [...done].reverse().find((i) => i.kind !== 'text' && i.images.length);
    if (!sendRefs.length && lastImg) { sendRefs = [lastImg.images[0]]; autoRef = true; }
  }
  const item: Item = { id: uid(), prompt, params, refs: [...atts], images: [], status: 'pending', ts: Date.now(), cost: 0, mem: useMem, autoRef };
  await start(sess, item);
  try {
    let res: Response;
    const common: Record<string, string | number> = { model: params.model, prompt: sendPrompt, size: params.size, quality: params.quality, n: params.n, output_format: params.format };
    if (params.bg !== 'auto' && params.format !== 'jpeg') common.background = params.bg;
    if (sendRefs.length) {
      const fd = new FormData();
      Object.entries(common).forEach(([k, v]) => fd.append(k, String(v)));
      for (let i = 0; i < sendRefs.length; i++) { const b = await toBlob(sendRefs[i]); fd.append('image[]', b, `ref${i}.${b.type.split('/')[1] || 'png'}`); }
      res = await fetch('/api/images/edits', { method: 'POST', body: fd });
    } else {
      res = await fetch('/api/images/generations', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(common) });
    }
    const j = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(j.error?.message || 'Erreur HTTP ' + res.status);
    const images = (j.data as { b64_json: string }[]).map((d) => `data:image/${params.format};base64,${d.b64_json}`);
    const u = j.usage, pr = PRICE[params.model];
    let cost = 0;
    if (u && pr) { const d = u.input_tokens_details || {}; cost = ((d.text_tokens || 0) * pr[0] + (d.image_tokens || 0) * pr[1] + (u.output_tokens || 0) * pr[2]) / 1e6; }
    await patchItem(sess.id, item.id, { images, cost, status: 'done', doneAt: Date.now() });
  } catch (e) {
    await patchItem(sess.id, item.id, { status: 'error', error: String((e as Error).message || e), doneAt: Date.now() });
  }
}

async function generateText(sess: Session, prompt: string, atts: string[], o: Options) {
  const model = o.tmodel, useCtx = o.ctx;
  // historique complet de la session, en messages ; seules les 8 images les plus récentes sont réellement envoyées
  const done = sess.items.filter((i) => i.status === 'done');
  const srcs = done.flatMap((i) => [...i.refs, ...(i.kind === 'text' || !useCtx ? [] : i.images)]);
  const allowed = new Set(srcs.slice(-8));
  const imgPart = (u: string) => ({ type: 'input_image', image_url: u });
  const input: unknown[] = [];
  for (const i of done) {
    const keep = (u: string) => allowed.has(u);
    input.push({ role: 'user', content: [{ type: 'input_text', text: i.prompt }, ...i.refs.filter(keep).map(imgPart)] });
    if (i.kind === 'text') input.push({ role: 'assistant', content: [{ type: 'output_text', text: i.text }] });
    else {
      input.push({ role: 'assistant', content: [{ type: 'output_text', text: `[J'ai généré ${i.images.length} image(s) pour cette demande.]` }] });
      const gi = useCtx ? i.images.filter(keep) : [];
      if (gi.length) input.push({ role: 'user', content: [{ type: 'input_text', text: 'Voici les images que tu as générées pour la demande précédente :' }, ...gi.map(imgPart)] });
    }
  }
  const item: Item = { id: uid(), kind: 'text', prompt, params: { model, ctx: useCtx, ctxN: Math.min(8, srcs.length) + atts.length }, refs: [...atts], images: [], text: '', status: 'pending', ts: Date.now(), hist: done.length };
  await start(sess, item);
  try {
    input.push({ role: 'user', content: [{ type: 'input_text', text: prompt }, ...item.refs.map(imgPart)] });
    const res = await fetch('/api/responses', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ model, input }) });
    const j = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(j.error?.message || 'Erreur HTTP ' + res.status);
    const text: string = j.output_text || ((j.output || []) as { content?: { type: string; text: string }[] }[]).flatMap((x) => x.content || []).filter((c) => c.type === 'output_text').map((c) => c.text).join('\n');
    if (!text) throw new Error('Réponse vide.');
    await patchItem(sess.id, item.id, { text, tokens: j.usage?.total_tokens || 0, status: 'done', doneAt: Date.now() });
  } catch (e) {
    await patchItem(sess.id, item.id, { status: 'error', error: String((e as Error).message || e), doneAt: Date.now() });
  }
}
