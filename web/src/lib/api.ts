// Ce que le serveur expose : présence des clés (jamais leur valeur), état du relais, dépenses du mois (clé admin).
import { useQuery } from '@tanstack/react-query';

export interface Config {
  hasKey: boolean;
  hasAdmin: boolean;
  /** depuis le démarrage du serveur */
  relay: { since: number; calls: number; failures: number; lastOk: number | null; lastError: { message: string; status: number | null; at: number } | null };
  costs: { at: number | null; error: string | null };
}
export interface Costs { available: boolean; error?: string; total?: number; days?: { start: number; amount: number }[] }
/** Dépenses réelles du mois, null si la clé admin manque ou si l'API Costs a échoué. */
export const monthTotal = (c?: Costs) => (c?.available && !c.error && c.total != null ? c.total : null);

async function get<T>(url: string): Promise<T> {
  const r = await fetch(url);
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  return r.json() as Promise<T>;
}

export const useConfig = () => useQuery({ queryKey: ['config'], queryFn: () => get<Config>('/api/config'), refetchInterval: 60_000 });
export const useCosts = () => useQuery({ queryKey: ['costs'], queryFn: () => get<Costs>('/api/costs'), staleTime: 5 * 60_000 });
