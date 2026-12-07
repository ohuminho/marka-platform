"use client";

import { useCallback, useEffect, useState } from "react";
import DynamicBackground from "@/design-system/backgrounds/DynamicBackground";
import AppShell from "@/frontend/shell/AppShell";
import RoleContextSummary from "@/frontend/features/auth/components/RoleContextSummary";
import { useAuth } from "@/frontend/providers/auth/AuthProvider";
import type { PermissionAction } from "@/core/authorization/permissions.catalog";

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

type Overview = { generatedAt: string; accessLevel: "OWNER"; metrics: Metrics };

const modules: Array<{
  title: string;
  description: string;
  href: string;
  group: string;
  symbol: string;
  permissions: PermissionAction[];
}> = [
  { title: "Utilizadores", description: "Contas, actividade e estado da comunidade.", href: "/app/admin/users", group: "Plataforma", symbol: "◎", permissions: ["ADMIN_USERS_READ"] },
  { title: "Lojas e vendedores", description: "Aprovações, reivindicações e qualidade do marketplace.", href: "/app/admin/vendors", group: "Marketplace", symbol: "▦", permissions: ["ADMIN_VENDORS_REVIEW"] },
  { title: "Controlo financeiro", description: "Liquidações, reconciliações, divergências e alertas financeiros.", href: "/app/admin/finance", group: "Finanças", symbol: "◈", permissions: ["ADMIN_FINANCE_READ"] },
  { title: "Profissionais", description: "Verificação de perfis profissionais e credenciais.", href: "/app/admin/private-professionals", group: "Marketplace", symbol: "◇", permissions: ["ADMIN_PRIVATE_PROFESSIONALS_REVIEW"] },
  { title: "Mobilidade", description: "Motoristas, viagens e operação de transporte.", href: "/app/mobility/admin", group: "Operações", symbol: "⌁", permissions: ["ADMIN_MOBILITY_READ", "ADMIN_FREIGHT_READ"] },
  { title: "Revisão de motoristas", description: "Identidade, licenças e documentos de viaturas.", href: "/app/admin/mobility/drivers", group: "Operações", symbol: "↗", permissions: ["ADMIN_MOBILITY_REVIEW"] },
  { title: "Agentes de entrega", description: "Gestão de agentes e capacidade de entrega.", href: "/app/admin/delivery-agents", group: "Operações", symbol: "⇢", permissions: ["DELIVERY_AGENT_MANAGE"] },
  { title: "Conformidade", description: "Revisão documental, controlos e conformidade.", href: "/app/admin/compliance", group: "Risco e confiança", symbol: "⬡", permissions: ["ADMIN_COMPLIANCE_READ"] },
  { title: "Suporte", description: "Pedidos, acompanhamento e resolução de ocorrências.", href: "/app/support", group: "Risco e confiança", symbol: "◌", permissions: ["ADMIN_SUPPORT_READ"] },
  { title: "Crescimento", description: "Aquisição, actividade e evolução da plataforma.", href: "/app/admin/growth", group: "Inteligência", symbol: "↗", permissions: ["ADMIN_GROWTH_READ"] },
  { title: "Relatórios", description: "Visão de desempenho e informação administrativa.", href: "/app/admin/reports", group: "Inteligência", symbol: "▤", permissions: ["ADMIN_REPORTS_READ"] },
  { title: "Equipa e permissões", description: "Perfis operacionais, atribuições e governação de acessos.", href: "/app/admin/owner/access", group: "Governação", symbol: "♙", permissions: [] },
  { title: "Confiança e segurança", description: "Ocorrências, moderação e decisões de segurança.", href: "/app/super-admin/trust", group: "Governação", symbol: "⬡", permissions: ["SYSTEM_ADMIN"] },
  { title: "Campanhas e publicidade", description: "Gestão de campanhas comerciais da plataforma.", href: "/app/super-admin/advertising", group: "Comercial", symbol: "✳", permissions: ["ADMIN_ADS_READ"] },
  { title: "Oportunidades comerciais", description: "Parceiros, anunciantes e pedidos comerciais.", href: "/app/admin/commercial-leads", group: "Comercial", symbol: "✳", permissions: ["ADMIN_LEADS_READ"] },
];

const metricCards: Array<{ label: string; key: keyof Metrics; note: string; symbol: string }> = [
  { label: "Utilizadores", key: "users", note: "Contas registadas", symbol: "◎" },
  { label: "Lojas e vendedores", key: "vendors", note: "Entidades comerciais", symbol: "▦" },
  { label: "Produtos", key: "products", note: "Catálogo publicado", symbol: "◇" },
  { label: "Encomendas", key: "orders", note: "Pedidos registados", symbol: "▤" },
  { label: "Viagens", key: "mobilityRides", note: "Actividade de mobilidade", symbol: "⌁" },
  { label: "Transacções", key: "transactions", note: "Registos financeiros", symbol: "◈" },
  { label: "Sessões activas", key: "activeSessions", note: "Sessões não expiradas", symbol: "⌘" },
  { label: "Alertas críticos", key: "criticalSecurityEvents", note: "Eventos de segurança", symbol: "!" },
];

const groupOrder = ["Plataforma", "Marketplace", "Operações", "Finanças", "Risco e confiança", "Inteligência", "Comercial", "Governação"];

function formatNumber(value: number) {
  return new Intl.NumberFormat("pt-PT").format(value);
}

function MetricCard({ label, value, note, symbol, critical }: {
  label: string; value: number | null; note: string; symbol: string; critical?: boolean;
}) {
  return (
    <article className={`group relative overflow-hidden rounded-2xl border p-4 transition duration-300 hover:-translate-y-0.5 ${critical ? "border-rose-400/20 bg-rose-500/[0.045]" : "border-white/[0.075] bg-[#111115]/80 hover:border-[#D7B45A]/30"}`}>
      <div className="absolute -right-7 -top-8 h-24 w-24 rounded-full bg-[#D7B45A]/[0.055] blur-2xl transition group-hover:bg-[#D7B45A]/[0.12]" />
      <div className="relative flex items-start justify-between gap-3">
        <div>
          <p className="text-[11px] font-medium tracking-wide text-white/48">{label}</p>
          <p className="mt-3 text-[27px] font-semibold tracking-tight text-white tabular-nums">{value === null ? "—" : formatNumber(value)}</p>
          <p className="mt-1 text-[10px] text-white/30">{note}</p>
        </div>
        <span className={`flex h-9 w-9 items-center justify-center rounded-xl border text-sm ${critical ? "border-rose-400/20 bg-rose-400/10 text-rose-300" : "border-[#D7B45A]/15 bg-[#D7B45A]/[0.07] text-[#D7B45A]"}`}>{symbol}</span>
      </div>
    </article>
  );
}

export default function AdminPage() {
  const { user, loading, hasAnyPermission } = useAuth();
  const isFounder = Boolean(user?.isFounder);
  const visibleModules = modules.filter((item) => isFounder || hasAnyPermission(item.permissions));
  const [overview, setOverview] = useState<Overview | null>(null);
  const [overviewError, setOverviewError] = useState<string | null>(null);
  const [overviewLoading, setOverviewLoading] = useState(true);

  const loadOverview = useCallback(async () => {
    if (!isFounder) return;
    try {
      const response = await fetch("/api/admin/owner/overview", {
        method: "GET",
        credentials: "include",
        cache: "no-store",
      });
      const payload = await response.json();
      if (!response.ok) throw new Error(payload.message || "Não foi possível obter os indicadores.");
      setOverviewError(null);
      setOverview(payload as Overview);
    } catch (error) {
      setOverviewError(error instanceof Error ? error.message : "Falha ao carregar indicadores.");
    } finally {
      setOverviewLoading(false);
    }
  }, [isFounder]);

  useEffect(() => {
    if (!isFounder) return;
    const timer = window.setTimeout(() => void loadOverview(), 0);
    return () => window.clearTimeout(timer);
  }, [isFounder, loadOverview]);

  const groupedModules = groupOrder.map((group) => ({
    group,
    items: visibleModules.filter((item) => item.group === group),
  })).filter((section) => section.items.length > 0);

  return (
    <DynamicBackground>
      <AppShell>
        <main className="mx-auto w-full max-w-[1500px] space-y-7 pb-12">
          <RoleContextSummary />

          <section className="relative overflow-hidden rounded-[28px] border border-[#D7B45A]/20 bg-[#0D0D10] px-5 py-6 shadow-[0_24px_90px_rgba(0,0,0,0.24)] sm:px-8 sm:py-8">
            <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_85%_10%,rgba(215,180,90,0.16),transparent_36%),radial-gradient(ellipse_at_5%_100%,rgba(77,91,130,0.12),transparent_42%)]" />
            <div className="pointer-events-none absolute right-[-55px] top-[-100px] h-72 w-72 rounded-full border border-[#D7B45A]/10" />
            <div className="pointer-events-none absolute right-[-15px] top-[-60px] h-52 w-52 rounded-full border border-[#D7B45A]/[0.08]" />
            <div className="relative flex flex-wrap items-end justify-between gap-6">
              <div className="max-w-2xl">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="inline-flex items-center gap-2 rounded-full border border-emerald-400/20 bg-emerald-400/[0.07] px-3 py-1 text-[9px] font-semibold uppercase tracking-[0.2em] text-emerald-300">
                    <span className="h-1.5 w-1.5 rounded-full bg-emerald-400 shadow-[0_0_10px_rgba(52,211,153,0.8)]" />
                    Control plane
                  </span>
                  {isFounder && <span className="rounded-full border border-[#D7B45A]/25 bg-[#D7B45A]/[0.07] px-3 py-1 text-[9px] font-semibold uppercase tracking-[0.18em] text-[#D7B45A]">Founder access</span>}
                </div>
                <p className="mt-5 text-[10px] uppercase tracking-[0.32em] text-[#D7B45A]/70">MARKA / OPERATIONS INTELLIGENCE</p>
                <h1 className="mt-2 text-3xl font-semibold tracking-[-0.04em] text-white sm:text-[42px]">{isFounder ? "Owner Control Center" : "Command Center"}<span className="text-[#D7B45A]">.</span></h1>
                <p className="mt-3 max-w-xl text-sm leading-6 text-white/48">
                  {isFounder ? "Centro único de controlo da MARKA. Supervisiona finanças, Marketplace, Mobility, utilizadores, segurança e crescimento a partir de um único ambiente." : "Centro de comando da plataforma. Acompanha a actividade, supervisiona operações e acede às ferramentas autorizadas a partir de um único ambiente."}
                </p>
              </div>
              <div className="min-w-[190px] rounded-2xl border border-white/[0.08] bg-white/[0.035] p-4 backdrop-blur-xl">
                <p className="text-[9px] uppercase tracking-[0.2em] text-white/35">Sessão de trabalho</p>
                <p className="mt-2 text-sm font-semibold text-white">{user?.name || "Utilizador MARKA"}</p>
                <p className="mt-1 text-[10px] text-white/40">{isFounder ? "Proprietário da plataforma" : "Acesso operacional delegado"}</p>
                <div className="mt-4 flex items-center justify-between border-t border-white/[0.07] pt-3">
                  <span className="text-[9px] text-white/30">Áreas autorizadas</span>
                  <span className="text-xs font-semibold text-[#D7B45A] tabular-nums">{loading ? "…" : visibleModules.length.toString().padStart(2, "0")}</span>
                </div>
              </div>
            </div>
          </section>

          {isFounder && (
            <section className="space-y-3">
              <div className="flex flex-wrap items-end justify-between gap-3">
                <div>
                  <p className="text-[9px] uppercase tracking-[0.25em] text-[#D7B45A]/65">Live platform intelligence</p>
                  <h2 className="mt-1 text-lg font-semibold tracking-tight text-[var(--theme-text)]">Visão executiva</h2>
                  <p className="mt-1 text-xs text-[var(--theme-text)]/40">Indicadores agregados consultados directamente na base de dados.</p>
                </div>
                <button type="button" onClick={() => { setOverviewLoading(true); void loadOverview(); }} disabled={overviewLoading} className="rounded-full border border-[#D7B45A]/25 px-3.5 py-2 text-[10px] font-medium text-[#D7B45A] transition hover:bg-[#D7B45A]/[0.08] disabled:opacity-40">
                  {overviewLoading ? "A actualizar…" : "↻ Actualizar dados"}
                </button>
              </div>
              {overviewError && (
                <div role="alert" className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-rose-400/20 bg-rose-400/[0.05] px-4 py-3">
                  <p className="text-xs text-rose-200">{overviewError}</p>
                  <button type="button" onClick={() => { setOverviewLoading(true); void loadOverview(); }} className="text-[10px] font-semibold text-[#D7B45A] underline">Tentar novamente</button>
                </div>
              )}
              <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
                {metricCards.map((item) => (
                  <MetricCard key={item.key} label={item.label} value={overview ? overview.metrics[item.key] : null} note={item.note} symbol={item.symbol} critical={item.key === "criticalSecurityEvents"} />
                ))}
              </div>
              {overview && <p className="text-right text-[9px] text-[var(--theme-text)]/30">Dados actualizados: {new Date(overview.generatedAt).toLocaleString("pt-PT")}</p>}
            </section>
          )}

          <section className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_300px]">
            <div className="space-y-5">
              <div className="flex items-end justify-between gap-3">
                <div>
                  <p className="text-[9px] uppercase tracking-[0.25em] text-[#D7B45A]/65">Operational workspaces</p>
                  <h2 className="mt-1 text-lg font-semibold text-[var(--theme-text)]">Áreas de gestão</h2>
                </div>
                <span className="text-[10px] text-[var(--theme-text)]/35">{visibleModules.length} módulos disponíveis</span>
              </div>
              {loading ? (
                <div className="rounded-2xl border border-[var(--theme-border)] p-8 text-sm text-[var(--theme-text)]/45">A validar permissões e áreas de trabalho…</div>
              ) : groupedModules.length ? (
                <div className="space-y-5">
                  {groupedModules.map((section) => (
                    <div key={section.group} className="space-y-2.5">
                      <p className="px-1 text-[9px] font-semibold uppercase tracking-[0.22em] text-[var(--theme-text)]/35">{section.group}</p>
                      <div className="grid gap-2.5 sm:grid-cols-2">
                        {section.items.map((item) => (
                          <a key={item.href} href={item.href} className="group flex min-h-[100px] items-center gap-4 rounded-2xl border border-[var(--theme-border)] bg-[var(--theme-surface-strong)]/[0.035] p-4 transition duration-200 hover:-translate-y-0.5 hover:border-[#D7B45A]/35 hover:bg-[#D7B45A]/[0.035]">
                            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-[#D7B45A]/15 bg-[#D7B45A]/[0.06] text-lg text-[#D7B45A] transition group-hover:border-[#D7B45A]/35 group-hover:bg-[#D7B45A]/[0.12]">{item.symbol}</span>
                            <span className="min-w-0 flex-1">
                              <span className="block text-sm font-semibold text-[var(--theme-text)]">{item.title}</span>
                              <span className="mt-1 block text-[11px] leading-5 text-[var(--theme-text)]/40">{item.description}</span>
                            </span>
                            <span className="text-sm text-[var(--theme-text)]/25 transition group-hover:translate-x-0.5 group-hover:text-[#D7B45A]">↗</span>
                          </a>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="rounded-2xl border border-[var(--theme-border)] p-8 text-center">
                  <h3 className="text-sm font-semibold text-[var(--theme-text)]">Nenhuma área administrativa atribuída</h3>
                  <p className="mx-auto mt-2 max-w-md text-xs leading-5 text-[var(--theme-text)]/45">O proprietário da MARKA pode atribuir um perfil operacional à tua conta. Não precisas de partilhar credenciais de fundador.</p>
                </div>
              )}
            </div>

            <aside className="space-y-3">
              <div className="rounded-2xl border border-[#D7B45A]/20 bg-[#111115]/80 p-5">
                <p className="text-[9px] uppercase tracking-[0.22em] text-[#D7B45A]/70">Founder workspace</p>
                <h3 className="mt-2 text-base font-semibold text-white">Governação MARKA</h3>
                <p className="mt-2 text-xs leading-5 text-white/40">Controlo central, estrutura da equipa e políticas de acesso da plataforma.</p>
                {isFounder ? (
                  <div className="mt-5 space-y-2">
                    <a href="/app/admin" className="flex items-center justify-between rounded-xl border border-[#D7B45A]/25 bg-[#D7B45A]/[0.07] px-3.5 py-3 text-xs font-semibold text-[#E5C675] transition hover:bg-[#D7B45A]/[0.12]">
                      <span>Owner Control Center</span><span>↗</span>
                    </a>
                    <a href="/app/admin/owner/access" className="flex items-center justify-between rounded-xl border border-white/[0.08] px-3.5 py-3 text-xs text-white/70 transition hover:border-[#D7B45A]/30 hover:text-[#E5C675]">
                      <span>Equipa e permissões</span><span>↗</span>
                    </a>
                  </div>
                ) : (
                  <p className="mt-5 rounded-xl border border-white/[0.07] px-3.5 py-3 text-[10px] leading-5 text-white/35">Área reservada ao proprietário da plataforma.</p>
                )}
              </div>
              <div className="rounded-2xl border border-[var(--theme-border)] bg-[var(--theme-surface-strong)]/[0.035] p-5">
                <p className="text-[9px] uppercase tracking-[0.22em] text-[var(--theme-text)]/35">Princípios de controlo</p>
                <ul className="mt-3 space-y-3 text-[11px] leading-5 text-[var(--theme-text)]/50">
                  <li className="flex gap-2"><span className="text-[#D7B45A]">◆</span><span>Acesso baseado em função e privilégio mínimo.</span></li>
                  <li className="flex gap-2"><span className="text-[#D7B45A]">◆</span><span>Dados operacionais separados por organização.</span></li>
                  <li className="flex gap-2"><span className="text-[#D7B45A]">◆</span><span>Acções administrativas sujeitas a autorização no servidor.</span></li>
                  <li className="flex gap-2"><span className="text-[#D7B45A]">◆</span><span>Auditoria das operações críticas.</span></li>
                </ul>
              </div>
            </aside>
          </section>

          <footer className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--theme-border)] pt-4">
            <p className="text-[9px] uppercase tracking-[0.2em] text-[var(--theme-text)]/25">MARKA · Founder-led digital commerce infrastructure</p>
            <p className="text-[9px] text-[var(--theme-text)]/25">Powered By Magestade Pura Digital</p>
          </footer>
        </main>
      </AppShell>
    </DynamicBackground>
  );
}
