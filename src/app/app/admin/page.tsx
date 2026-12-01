"use client";

import DynamicBackground from "@/design-system/backgrounds/DynamicBackground";
import AppShell from "@/frontend/shell/AppShell";
import RoleContextSummary from "@/frontend/features/auth/components/RoleContextSummary";
import { useAuth } from "@/frontend/providers/auth/AuthProvider";
import type { PermissionAction } from "@/core/authorization/permissions.catalog";

const modules: Array<{
  title: string;
  description: string;
  href: string;
  permissions: PermissionAction[];
}> = [
  { title: "Users", description: "Consultar contas e actividade da comunidade.", href: "/app/admin/users", permissions: ["ADMIN_USERS_READ"] },
  { title: "Driver Reviews", description: "Rever identidade, licenças e documentos de viaturas.", href: "/app/admin/mobility/drivers", permissions: ["ADMIN_MOBILITY_REVIEW"] },
  { title: "Compliance", description: "Rever identidade e conformidade documental.", href: "/app/admin/compliance", permissions: ["ADMIN_COMPLIANCE_READ"] },
  { title: "Store Approvals", description: "Moderar vendedores, lojas e reivindicações.", href: "/app/admin/vendors", permissions: ["ADMIN_VENDORS_REVIEW"] },
  { title: "Delivery Agents", description: "Gerir agentes e operações de entrega.", href: "/app/admin/delivery-agents", permissions: ["DELIVERY_AGENT_MANAGE"] },
  { title: "Reports", description: "Consultar relatórios e indicadores da plataforma.", href: "/app/admin/reports", permissions: ["ADMIN_REPORTS_READ"] },
  { title: "Growth Analytics", description: "Analisar aquisição e actividade da MARKA.", href: "/app/admin/growth", permissions: ["ADMIN_GROWTH_READ"] },
  { title: "Commercial Leads", description: "Acompanhar pedidos de parceiros e anunciantes.", href: "/app/admin/commercial-leads", permissions: ["ADMIN_LEADS_READ"] },
  { title: "Private Professionals", description: "Verificar perfis profissionais confidenciais.", href: "/app/admin/private-professionals", permissions: ["ADMIN_PRIVATE_PROFESSIONALS_REVIEW"] },
  { title: "Trust & Safety", description: "Analisar ocorrências e decisões de segurança.", href: "/app/admin/trust", permissions: ["ADMIN_TRUST_READ"] },
  { title: "Advertising", description: "Consultar campanhas e espaços publicitários.", href: "/app/admin/advertising", permissions: ["ADMIN_ADS_READ"] },
  { title: "Mobility Operations", description: "Consultar a operação de mobilidade.", href: "/app/mobility/admin", permissions: ["ADMIN_MOBILITY_READ", "ADMIN_FREIGHT_READ"] },
  { title: "Support", description: "Responder e acompanhar pedidos de suporte.", href: "/app/support", permissions: ["ADMIN_SUPPORT_READ"] },
  { title: "Finance Controls", description: "Consultar controlos financeiros e liquidações.", href: "/app/admin/finance", permissions: ["ADMIN_FINANCE_READ"] },
];

export default function AdminPage() {
  const { user, loading, hasAnyPermission } = useAuth();
  const visibleModules = modules.filter((item) => hasAnyPermission(item.permissions));

  return (
    <DynamicBackground>
      <AppShell>
        <main className="mx-auto w-full max-w-7xl space-y-8 pb-10">
          <RoleContextSummary />
          <header className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <p className="text-[10px] uppercase tracking-[0.28em] text-[#E5B84B]/70">MARKA · Operations</p>
              <h1 className="mt-2 text-3xl font-semibold tracking-tight text-[var(--theme-text)]">Admin Center</h1>
              <p className="mt-2 max-w-2xl text-sm leading-6 text-[var(--theme-text)]/50">
                Workspace operacional com acesso limitado às responsabilidades atribuídas à tua função.
              </p>
            </div>
            <span className="rounded-full border border-[var(--theme-border)] px-3 py-1.5 text-[10px] text-[var(--theme-text)]/50">
              {visibleModules.length} áreas disponíveis
            </span>
          </header>

          {user?.isFounder && (
            <section className="rounded-2xl border border-[#E5B84B]/25 bg-[#E5B84B]/[0.045] p-5 sm:p-6">
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div>
                  <p className="text-[10px] uppercase tracking-[0.22em] text-[#E5B84B]/75">Founder control</p>
                  <h2 className="mt-2 text-lg font-semibold text-[var(--theme-text)]">Owner Console</h2>
                  <p className="mt-1 text-sm text-[var(--theme-text)]/45">Visão global, governação e gestão de acessos da MARKA.</p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <a href="/app/admin/owner" className="rounded-full border border-[#E5B84B]/35 px-4 py-2 text-xs text-[#E5B84B] transition hover:bg-[#E5B84B]/10">Abrir Owner Console</a>
                  <a href="/app/admin/owner/access" className="rounded-full bg-[#E5B84B] px-4 py-2 text-xs font-semibold text-[#17130A] transition hover:bg-[#f0c65b]">Gerir equipa e acessos</a>
                </div>
              </div>
            </section>
          )}

          {loading ? (
            <div className="rounded-2xl border border-[var(--theme-border)] p-8 text-sm text-[var(--theme-text)]/45">A carregar permissões…</div>
          ) : visibleModules.length ? (
            <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
              {visibleModules.map((item) => (
                <a key={item.href} href={item.href} className="group rounded-2xl border border-[var(--theme-border)] bg-[var(--theme-surface-strong)]/[0.035] p-5 transition duration-200 hover:-translate-y-0.5 hover:border-[#E5B84B]/35 hover:bg-[var(--theme-surface-strong)]/[0.07]">
                  <div className="flex items-start justify-between gap-3">
                    <h2 className="text-sm font-semibold text-[var(--theme-text)]">{item.title}</h2>
                    <span className="text-xs text-[var(--theme-text)]/30 transition group-hover:text-[#E5B84B]">↗</span>
                  </div>
                  <p className="mt-2 text-xs leading-5 text-[var(--theme-text)]/45">{item.description}</p>
                </a>
              ))}
            </section>
          ) : (
            <section className="rounded-2xl border border-[var(--theme-border)] bg-[var(--theme-surface-strong)]/[0.035] p-8 text-center">
              <h2 className="text-sm font-semibold text-[var(--theme-text)]">Ainda não tens áreas administrativas atribuídas</h2>
              <p className="mx-auto mt-2 max-w-lg text-xs leading-5 text-[var(--theme-text)]/45">O proprietário da MARKA pode atribuir-te um perfil operacional. A tua conta pessoal e os teus dados permanecem separados dos acessos administrativos.</p>
            </section>
          )}
        </main>
      </AppShell>
    </DynamicBackground>
  );
}
