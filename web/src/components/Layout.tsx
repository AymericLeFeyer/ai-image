// Cadre de l'app : celui de Vibe Design, avec la navigation et l'état du fournisseur d'IA (OpenAI) et des dépenses.
import { useMemo } from 'react';
import { ExternalLink, Gauge, Images, Sparkles } from 'lucide-react';
import { AppShell, SidebarSection, SourceRow, StatusRow, type NavItem } from 'vibe-design';
import { useConfig, useCosts } from '@/lib/api';
import { money, sumCost, useStore } from '@/lib/store';

export const NAV: NavItem[] = [
  { to: '/', label: 'Contrôle', icon: Gauge, end: true },
  { to: '/studio', label: 'Studio', icon: Sparkles },
  { to: '/galerie', label: 'Galerie', icon: Images },
];

export const BILLING = 'https://platform.openai.com/settings/organization/billing/overview';

export function Layout() {
  const { data: cfg } = useConfig();
  const { data: costs } = useCosts();
  const sessions = useStore((s) => s.sessions);
  const cur = useStore((s) => s.cur);
  const session = sessions.find((s) => s.id === cur);
  const total = useMemo(() => sessions.reduce((a, s) => a + sumCost(s), 0), [sessions]);
  // dernier appel réussi : celui que le serveur a vu depuis son démarrage, ou la dernière génération gardée ici
  const localOk = useMemo(() => Math.max(0, ...sessions.flatMap((s) => s.items.filter((i) => i.status === 'done').map((i) => i.doneAt ?? i.ts))), [sessions]);
  const lastOk = Math.max(cfg?.relay.lastOk ?? 0, localOk) || null;
  const err = cfg?.relay.lastError;
  const error = err && (!lastOk || err.at > lastOk) ? err.message : null;
  const month = !costs ? '…' : !costs.available ? '—' : costs.error ? 'erreur' : money(costs.total ?? 0);

  return (
    <AppShell
      brand={{ name: 'Image Studio', tagline: 'génération d’images', icon: '/logo.svg' }}
      nav={NAV}
      sidebar={<>
        <SidebarSection title="Fournisseur">
          <StatusRow label="Clé OpenAI" value={!cfg ? '…' : cfg.hasKey ? 'présente' : 'absente'} tone={!cfg ? 'off' : cfg.hasKey ? 'good' : 'bad'}
            valueClass={cfg && !cfg.hasKey ? 'text-bad' : undefined} title={cfg && !cfg.hasKey ? 'OPENAI_API_KEY n’est pas définie sur le serveur' : 'La clé reste sur le serveur'} />
          {/* un appel par génération : « en retard » au-delà de 30 jours sans appel réussi */}
          <SourceRow label="OpenAI API" at={lastOk} error={error} configured={cfg?.hasKey ?? true} stale={30 * 86_400_000} />
          <SourceRow label="Coûts (admin)" at={cfg?.costs.at} error={costs?.available && costs.error ? costs.error : cfg?.costs.error} configured={cfg?.hasAdmin ?? false} stale={86_400_000} />
        </SidebarSection>
        <SidebarSection title="Dépenses">
          <StatusRow label="Session" value={money(session ? sumCost(session) : 0)} tone="info" title="Estimation locale (tokens × tarif)" />
          <StatusRow label="Total (local)" value={money(total)} tone="info" title="Estimation locale de toutes les sessions" />
          <StatusRow label="Ce mois (API)" value={month} tone={costs?.available ? (costs.error ? 'bad' : 'good') : 'off'}
            title={!costs?.available ? 'Définis OPENAI_ADMIN_KEY pour voir les dépenses réelles' : costs.error ?? 'Dépenses réelles du mois (API Costs)'} valueClass={costs?.available && costs.error ? 'text-bad' : undefined} />
          <a href={BILLING} target="_blank" rel="noopener" className="flex items-center gap-1.5 pt-0.5 text-hud hover:underline">Facturation OpenAI <ExternalLink size={11} /></a>
        </SidebarSection>
      </>}
      more={<div className="space-y-2 text-[12px] text-muted">
        <div className="label !text-[9.5px]">Dépenses</div>
        <StatusRow label="Session" value={money(session ? sumCost(session) : 0)} tone="info" />
        <StatusRow label="Total (local)" value={money(total)} tone="info" />
        <StatusRow label="Ce mois (API)" value={month} tone={costs?.available ? (costs.error ? 'bad' : 'good') : 'off'} title={costs?.error} />
        <a href={BILLING} target="_blank" rel="noopener" className="btn mt-1 w-full">Facturation OpenAI <ExternalLink size={13} /></a>
      </div>}
    />
  );
}
