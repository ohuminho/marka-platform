"use client";

import { useCallback, useEffect, useState } from "react";
import DynamicBackground from "@/design-system/backgrounds/DynamicBackground";
import AppShell from "@/frontend/shell/AppShell";

type Metrics = {
  users: number;
  activeUsers: number;
  suspendedUsers: number;
  organizations: number;
  activeRoles: number;
  permissions: number;
  activeSessions: number;
  vendors: number;
  products: number;
  orders: number;
  mobilityRides: number;
  transactions: number;
  auditEvents: number;
  criticalSecurityEvents: number;
};

type Overview = {
  generatedAt: string;
  accessLevel: "OWNER";
  metrics: Metrics;
};

const groups: Array<{
  title: string;
  description: string;
  items: Array<{ label: string; key: keyof Metrics }>;
}> = [
  {
    title: "Identidade e acesso",
    description: "Contas, estrutura organizacional e sessões activas.",
    items: [
      { label: "Utilizadores", key: "users" },
      { label: "Utilizadores activos", key: "activeUsers" },
      { label: "Contas suspensas", key: "suspendedUsers" },
      { label: "Organizações", key: "organizations" },
      { label: "Funções activas", key: "activeRoles" },
      { label: "Permissões registadas", key: "permissions" },
      { label: "Sessões activas", key: "activeSessions" },
    ],
  },
  {
    title: "Operações da plataforma",
    description: "Indicadores agregados dos principais domínios MARKA.",
    items: [
      { label: "Vendedores", key: "vendors" },
      { label: "Produtos", key: "products" },
      { label: "Encomendas", key: "orders" },
      { label: "Viagens", key: "mobilityRides" },
      { label: "Transacções", key: "transactions" },
    ],
  },
  {
    title: "Segurança e auditoria",
    description: "Visibilidade sobre registos de controlo e eventos críticos.",
    items: [
      { label: "Eventos de auditoria", key: "auditEvents" },
      { label: "Eventos críticos de segurança", key: "criticalSecurityEvents" },
    ],
  },
];

function MetricCard({ label, value }: { label: string; value: number }) {
  return (
    <div className="rounded-xl border border-[var(--theme-border)] bg-[var(--theme-surface-strong)]/[0.045] p-4">
      <p className="text-xs text-[var(--theme-text)]/45">{label}</p>
      <p className="mt-3 text-2xl font-semibold tabular-nums text-[var(--theme-text)]">
        {value.toLocaleString("pt-PT")}
      </p>
    </div>
  );
}

export default function MarkaOwnerConsolePage() {
  const [overview, setOverview] = useState<Overview | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadOverview = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const response = await fetch("/api/admin/owner/overview", {
        method: "GET",
        credentials: "include",
        cache: "no-store",
      });
      const data = await response.json();
      if (!response.ok) {
        throw new Error(
          response.status === 403
            ? "Esta área está reservada à conta proprietária da MARKA."
            : data.message || "Não foi possível carregar os dados.",
        );
      }
      setOverview(data as Overview);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Ocorreu um erro inesperado.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const timer = window.setTimeout(() => { void loadOverview(); }, 0);
    return () => window.clearTimeout(timer);
  }, [loadOverview]);

  return (
    <DynamicBackground>
      <AppShell>
        <main className="mx-auto w-full max-w-7xl space-y-8">
          <header className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <p className="text-[10px] uppercase tracking-[0.28em] text-[#E5B84B]/70">
                MARKA · Owner Console
              </p>
              <h1 className="mt-2 text-3xl font-semibold text-[var(--theme-text)]">
                Centro de controlo do proprietário
              </h1>
              <p className="mt-2 max-w-2xl text-sm text-[var(--theme-text)]/50">
                Visão consolidada da plataforma. Este painel é exclusivo da conta
                proprietária e não substitui os acessos técnicos directos.
              </p>
            </div>
            <button
              type="button"
              onClick={() => void loadOverview()}
              disabled={loading}
              className="rounded-full border border-[var(--theme-border)] px-4 py-2 text-xs text-[var(--theme-text)] transition hover:border-[#E5B84B]/50 disabled:opacity-50"
            >
              {loading ? "A actualizar…" : "Actualizar dados"}
            </button>
          </header>

          {error ? (
            <section role="alert" className="rounded-2xl border border-red-400/30 bg-red-500/5 p-5">
              <p className="text-sm text-[var(--theme-text)]">{error}</p>
              <button
                type="button"
                onClick={() => void loadOverview()}
                className="mt-3 text-xs text-[#E5B84B] underline"
              >
                Tentar novamente
              </button>
            </section>
          ) : null}

          {loading && !overview ? (
            <div className="rounded-2xl border border-[var(--theme-border)] p-6 text-sm text-[var(--theme-text)]/50">
              A carregar indicadores reais da MARKA…
            </div>
          ) : null}

          {overview ? (
            <>
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--theme-border)] bg-[var(--theme-surface-strong)]/[0.035] px-4 py-3">
                <p className="text-xs text-[var(--theme-text)]/60">
                  Nível de acesso: <span className="font-semibold text-[#E5B84B]">OWNER</span>
                </p>
                <p className="text-[10px] text-[var(--theme-text)]/35">
                  Dados actualizados em {new Date(overview.generatedAt).toLocaleString("pt-PT")}
                </p>
              </div>
              {groups.map((group) => (
                <section key={group.title} className="space-y-3">
                  <div>
                    <h2 className="text-lg font-semibold text-[var(--theme-text)]">{group.title}</h2>
                    <p className="mt-1 text-xs text-[var(--theme-text)]/40">{group.description}</p>
                  </div>
                  <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                    {group.items.map((item) => (
                      <MetricCard key={item.key} label={item.label} value={overview.metrics[item.key]} />
                    ))}
                  </div>
                </section>
              ))}
            </>
          ) : null}

          <section className="rounded-2xl border border-[#E5B84B]/20 bg-[#E5B84B]/[0.035] p-5 sm:p-6">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div>
                <p className="text-[10px] uppercase tracking-[0.22em] text-[#E5B84B]/75">Governance</p>
                <h2 className="mt-2 text-lg font-semibold text-[var(--theme-text)]">Acessos e equipa</h2>
                <p className="mt-1 text-sm text-[var(--theme-text)]/45">Atribua funções operacionais com permissões específicas e mantenha o controlo centralizado.</p>
              </div>
              <div className="flex flex-wrap gap-2">
                <a href="/app/admin/owner/access" className="rounded-full border border-[#E5B84B]/40 px-4 py-2 text-xs font-medium text-[#E5B84B] transition hover:bg-[#E5B84B]/10">Gerir acessos →</a>
                <a href="/app/admin/finance" className="rounded-full border border-[#E5B84B]/40 px-4 py-2 text-xs font-medium text-[#E5B84B] transition hover:bg-[#E5B84B]/10">Controlo financeiro →</a>
              </div>
            </div>
          </section>

          <section className="space-y-3">
            <div>
              <h2 className="text-lg font-semibold text-[var(--theme-text)]">Acessos directos de gestão</h2>
              <p className="mt-1 text-xs text-[var(--theme-text)]/40">
                As ferramentas de código, alojamento e dados continuam sob controlo das respectivas contas proprietárias.
              </p>
            </div>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              <a href="https://github.com/ohuminho/marka-platform" target="_blank" rel="noreferrer" className="rounded-xl border border-[var(--theme-border)] p-4 transition hover:border-[#E5B84B]/50">
                <p className="text-sm font-medium text-[var(--theme-text)]">Código-fonte · GitHub</p>
                <p className="mt-1 text-xs text-[var(--theme-text)]/40">Repositório e histórico de alterações</p>
              </a>
              <a href="https://vercel.com" target="_blank" rel="noreferrer" className="rounded-xl border border-[var(--theme-border)] p-4 transition hover:border-[#E5B84B]/50">
                <p className="text-sm font-medium text-[var(--theme-text)]">Hosting · Vercel</p>
                <p className="mt-1 text-xs text-[var(--theme-text)]/40">Deployments, logs e variáveis de ambiente</p>
              </a>
              <a href="https://supabase.com/dashboard/project/rykjdbpqlmuhctxgntws" target="_blank" rel="noreferrer" className="rounded-xl border border-[var(--theme-border)] p-4 transition hover:border-[#E5B84B]/50">
                <p className="text-sm font-medium text-[var(--theme-text)]">Dados · Supabase</p>
                <p className="mt-1 text-xs text-[var(--theme-text)]/40">Base de dados, autenticação e storage</p>
              </a>
            </div>
          </section>
        </main>
      </AppShell>
    </DynamicBackground>
  );
}
