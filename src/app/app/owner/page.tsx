"use client";

import { useCallback, useEffect, useState } from "react";
import DynamicBackground from "@/design-system/backgrounds/DynamicBackground";
import AppShell from "@/frontend/shell/AppShell";

type Metrics = {
  users: number; activeUsers: number; suspendedUsers: number; organizations: number;
  vendors: number; products: number; orders: number; pendingOrders: number;
  completedOrders: number; pendingOrderValue: number; completedSalesValue: number;
  activeSessions: number; mobilityRides: number; transactions: number;
  auditEvents: number; criticalSecurityEvents: number;
};
type Payload = { generatedAt: string; currency: string; metrics: Metrics };
const count = (v: number) => new Intl.NumberFormat("pt-PT").format(v);
const money = (v: number) => new Intl.NumberFormat("pt-AO", { style: "currency", currency: "AOA", maximumFractionDigits: 0 }).format(v);

function Metric({ label, value, detail, href }: { label: string; value: string; detail: string; href?: string }) {
  const content = <div className="h-full rounded-2xl border border-white/[0.08] bg-[#131317] p-5 transition hover:border-[#E5B84B]/30">
    <p className="text-[11px] uppercase tracking-[0.14em] text-white/45">{label}</p>
    <p className="mt-3 text-3xl font-semibold tracking-tight text-white tabular-nums">{value}</p>
    <p className="mt-2 text-xs text-white/35">{detail}</p>
  </div>;
  return href ? <a href={href} className="block">{content}</a> : content;
}

export default function OwnerControlCenterPage() {
  const [data, setData] = useState<Payload | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const load = useCallback(async () => {
    setLoading(true); setError("");
    try {
      const response = await fetch("/api/admin/owner/overview", { credentials: "include", cache: "no-store" });
      const payload = await response.json();
      if (!response.ok) throw new Error(payload.message || "Não foi possível carregar os indicadores.");
      setData(payload as Payload);
    } catch (e) { setError(e instanceof Error ? e.message : "Falha ao consultar a MARKA."); }
    finally { setLoading(false); }
  }, []);
  useEffect(() => { const timer = window.setTimeout(() => void load(), 0); return () => window.clearTimeout(timer); }, [load]);
  const m = data?.metrics;
  return <DynamicBackground><AppShell>
    <main className="mx-auto w-full max-w-[1500px] space-y-7 pb-12">
      <header className="relative overflow-hidden rounded-[28px] border border-[#E5B84B]/20 bg-[#09090B] p-7 md:p-9">
        <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_85%_0%,rgba(229,184,75,0.16),transparent_42%)]"/>
        <div className="relative flex flex-wrap items-end justify-between gap-5">
          <div><p className="text-[10px] font-semibold uppercase tracking-[0.3em] text-[#E5B84B]/75">MAG ESTADE PURA DIGITAL · MARKA</p>
            <h1 className="mt-3 text-3xl font-semibold tracking-tight text-white md:text-4xl">Centro de Controlo do Proprietário</h1>
            <p className="mt-3 max-w-2xl text-sm leading-6 text-white/50">Acompanha o negócio, consulta cada conta e controla as operações a partir de uma única área privada.</p>
          </div>
          <button onClick={() => void load()} disabled={loading} className="rounded-xl border border-[#E5B84B]/30 bg-[#E5B84B]/10 px-4 py-3 text-xs font-semibold text-[#F0D58C] disabled:opacity-40">{loading ? "A actualizar…" : "Actualizar dados"}</button>
        </div>
      </header>
      {error && <div role="alert" className="rounded-xl border border-rose-400/20 bg-rose-500/10 p-4 text-sm text-rose-200">{error}</div>}
      {loading && !data ? <div className="rounded-2xl border border-white/10 bg-[#131317] p-8 text-sm text-white/50">A consultar os dados reais da MARKA…</div> : null}
      {m && <>
        <section className="space-y-3"><div className="flex items-end justify-between"><div><h2 className="text-lg font-semibold text-white">Visão geral do negócio</h2><p className="mt-1 text-xs text-white/40">Indicadores calculados directamente a partir dos registos da plataforma</p></div><span className="text-[10px] text-white/30">AOA · Kwanza</span></div>
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            <Metric label="Utilizadores" value={count(m.users)} detail={count(m.activeUsers)+" activos · "+count(m.suspendedUsers)+" suspensos"} href="/app/owner/users"/>
            <Metric label="Empresas / vendedores" value={count(m.vendors)} detail="Entidades comerciais registadas" href="/app/owner/companies"/>
            <Metric label="Vendas concluídas" value={count(m.completedOrders)} detail={money(m.completedSalesValue)} href="/app/admin/reports"/>
            <Metric label="Encomendas pendentes" value={count(m.pendingOrders)} detail={money(m.pendingOrderValue)+" em valor de encomendas"} href="/app/admin/reports"/>
          </div>
        </section>
        <section className="space-y-3"><h2 className="text-lg font-semibold text-white">Operação MARKA</h2>
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            <Metric label="Total de encomendas" value={count(m.orders)} detail="Todos os estados"/>
            <Metric label="Produtos" value={count(m.products)} detail="Catálogo da plataforma"/>
            <Metric label="Viagens Mobility" value={count(m.mobilityRides)} detail="Pedidos de mobilidade"/>
            <Metric label="Transacções" value={count(m.transactions)} detail="Registos financeiros"/>
          </div>
        </section>
        <section className="space-y-3"><h2 className="text-lg font-semibold text-white">Acesso rápido à gestão</h2>
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {[
              ["Utilizadores","Consultar perfis, actividade, suspender e reactivar contas","/app/owner/users"],
              ["Empresas e vendedores","Consultar lojas, vendedores e respectivos estados","/app/admin/vendors"],
              ["Finanças","Consultar liquidações, reconciliações e ocorrências","/app/owner/finance"],
              ["Mobility","Acompanhar motoristas e operações de mobilidade","/app/owner/mobility"],
              ["Equipa e permissões","Atribuir funções e controlar acessos administrativos","/app/admin/owner/access"],
              ["Confiança e segurança","Analisar ocorrências, recursos e decisões de moderação","/app/super-admin/trust"],
              ["Suporte","Consultar pedidos, responder a clientes e acompanhar processos","/app/support"],
              ["Relatórios","Consultar desempenho e actividade comercial","/app/admin/reports"],
            ].map(([title, description, href]) => <a key={href} href={href} className="rounded-2xl border border-white/[0.08] bg-[#131317] p-5 transition hover:border-[#E5B84B]/30"><p className="font-semibold text-white">{title}</p><p className="mt-2 text-xs leading-5 text-white/40">{description}</p><p className="mt-4 text-xs font-medium text-[#E5B84B]">Abrir gestão →</p></a>)}
          </div>
        </section>
        <p className="border-t border-white/10 pt-4 text-[10px] text-white/30">Última actualização: {new Intl.DateTimeFormat("pt-PT",{dateStyle:"medium",timeStyle:"short"}).format(new Date(data.generatedAt))}. Valores pendentes representam o total das encomendas ainda não entregues; não representam fundos detidos pela MARKA.</p>
      </>}
      <footer className="text-[10px] text-white/25">MARKA · Owner Control Center · Powered By Magestade Pura Digital</footer>
    </main>
  </AppShell></DynamicBackground>;
}
