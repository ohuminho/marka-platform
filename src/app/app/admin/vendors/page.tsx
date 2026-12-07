"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import DynamicBackground from "@/design-system/backgrounds/DynamicBackground";
import AppShell from "@/frontend/shell/AppShell";
import RoleContextSummary from "@/frontend/features/auth/components/RoleContextSummary";

type Vendor = {
  id: string; name: string; businessType: string | null; phone: string | null; country: string | null;
  status: string; verified: boolean; createdAt: string;
  owner: { id: string; name: string; email: string; phoneVerified: boolean };
  organization: { id: string; name: string };
  store: { id: string; name: string; status: string } | null;
};
type Payload = { vendors?: Vendor[]; message?: string };
type VendorDetail = {
  identity: {
    id: string; name: string; businessType: string | null; phone: string | null; country: string | null;
    status: string; verified: boolean; createdAt: string; updatedAt: string;
    owner: { id: string; name: string; email: string; status: string; role: string; emailVerifiedAt: string | null; phoneVerifiedAt: string | null; lastLoginAt: string | null; createdAt: string; profile: { displayName: string | null; phone: string | null; countryCode: string | null; locale: string | null } | null };
    organization: { id: string; name: string; slug: string; type: string; status: string };
  };
  store: { id: string; name: string; description: string | null; location: string | null; status: string; rating: number; createdAt: string; products: { id: string; name: string; sku: string; price: number; currency: string; stock: number; status: string; createdAt: string }[] } | null;
  activity: {
    orderItems: { id: string; quantity: number; unitPrice: number; subtotal: number; createdAt: string; product: { name: string }; order: { id: string; status: string; total: number; currency: string; createdAt: string } }[];
    financialInstruments: { id: string; type: string; status: string; provider: string; displayName: string | null; maskedValue: string | null; currency: string; verifiedAt: string | null; createdAt: string }[];
    settlements: { id: string; amountMinor: string; currency: string; status: string; periodStart: string; periodEnd: string; providerReference: string | null; createdAt: string }[];
    commissions: { id: string; amountMinor: string; currency: string; rateBps: number; status: string; orderId: string; createdAt: string }[];
    transactions: { id: string; reference: string; type: string; direction: string; status: string; amountMinor: string; currency: string; createdAt: string }[];
    auditHistory: { id: string; action: string; actorType: string; createdAt: string; actor: { name: string; email: string } | null }[];
    securityHistory: { id: string; type: string; severity: string; createdAt: string }[];
  };
};

export default function AdminVendorsPage() {
  const [vendors, setVendors] = useState<Vendor[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [search, setSearch] = useState("");
  const [selectedVendorId, setSelectedVendorId] = useState<string | null>(null);
  const [detail, setDetail] = useState<VendorDetail | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const response = await fetch("/api/admin/vendors", { credentials: "include", cache: "no-store" });
      const data = await response.json() as Payload;
      if (!response.ok) throw new Error(data.message || "Não foi possível carregar as candidaturas.");
      setVendors(data.vendors ?? []);
      setError("");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Não foi possível carregar as candidaturas.");
    } finally { setLoading(false); }
  }, []);

  async function openVendor(vendor: Vendor) {
    setSelectedVendorId(vendor.id);
    setDetail(null);
    setDetailLoading(true);
    setError("");
    try {
      const response = await fetch(`/api/admin/vendors/${encodeURIComponent(vendor.id)}`, { credentials: "include", cache: "no-store" });
      const data = await response.json();
      if (!response.ok) throw new Error(data.message || "Não foi possível carregar a ficha empresarial.");
      setDetail(data as VendorDetail);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Não foi possível carregar a ficha empresarial.");
    } finally { setDetailLoading(false); }
  }

  useEffect(() => { const timer = window.setTimeout(() => { void load(); }, 0); return () => window.clearTimeout(timer); }, [load]);

  async function decide(vendor: Vendor, status: "ACTIVE" | "SUSPENDED" | "CLOSED") {
    setError(""); setNotice("");
    const reason = status === "ACTIVE" ? undefined : window.prompt(status === "CLOSED" ? "Motivo obrigatório da rejeição:" : "Motivo obrigatório da suspensão:")?.trim();
    if (status !== "ACTIVE" && (reason?.length ?? 0) < 8) { setError("Indique um motivo com pelo menos 8 caracteres."); return; }
    setBusyId(vendor.id);
    try {
      const response = await fetch("/api/admin/vendors", {
        method: "PATCH", credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ vendorId: vendor.id, status, reason }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) { if (response.status === 409) await load(); throw new Error(data.message || "A decisão não foi guardada."); }
      setNotice(data.message || "Estado atualizado.");
      await load();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "A decisão não foi guardada.");
    } finally { setBusyId(null); }
  }

  const pending = vendors.filter((vendor) => vendor.status === "PENDING");
  const filteredVendors = vendors.filter((vendor) => [vendor.name, vendor.store?.name, vendor.owner.name, vendor.owner.email, vendor.phone, vendor.country, vendor.organization.name].some(value => value?.toLocaleLowerCase("pt").includes(search.toLocaleLowerCase("pt"))));
  return <DynamicBackground><AppShell><main className="space-y-7">
    <RoleContextSummary />
    <header className="flex flex-wrap items-end justify-between gap-4">
      <div><p className="text-[9px] font-semibold uppercase tracking-[0.25em] text-[var(--theme-text-muted)]">MARKA Marketplace · Trust & Safety</p><h1 className="mt-2 text-3xl font-semibold tracking-tight text-[var(--theme-text)] sm:text-4xl">Gestão de empresas e vendedores</h1><p className="mt-2 max-w-3xl text-sm leading-6 text-[var(--theme-text-muted)]">Consulte proprietários, organizações, lojas, catálogo, encomendas, instrumentos financeiros e histórico. As decisões de moderação e a verificação documental permanecem separadas.</p></div>
      <div className="flex flex-wrap gap-2"><Link href="/app/owner" className="rounded-xl border border-[var(--theme-border)] px-4 py-3 text-sm text-[var(--theme-text)]">Centro de Controlo</Link><Link href="/app/admin/store-claims" className="rounded-xl border border-[var(--theme-border)] px-4 py-3 text-sm text-[var(--theme-text)]">Reivindicações de lojas</Link><Link href="/app/admin/compliance" className="rounded-xl border border-[var(--theme-border)] px-4 py-3 text-sm text-[var(--theme-text)]">Centro de Conformidade</Link><button onClick={() => void load()} className="rounded-xl border border-[var(--theme-border)] px-4 py-3 text-sm text-[var(--theme-text)]">Atualizar</button></div>
    </header>
    <div className="grid gap-3 sm:grid-cols-3">
      <div className="rounded-2xl border border-[var(--theme-border)] bg-[var(--theme-surface)] p-4"><p className="text-xs text-[var(--theme-text-muted)]">Pendentes</p><p className="mt-2 text-2xl font-semibold text-[var(--theme-text)]">{pending.length}</p></div>
      <div className="rounded-2xl border border-[var(--theme-border)] bg-[var(--theme-surface)] p-4"><p className="text-xs text-[var(--theme-text-muted)]">Ativas</p><p className="mt-2 text-2xl font-semibold text-[var(--theme-text)]">{vendors.filter(v => v.status === "ACTIVE").length}</p></div>
      <div className="rounded-2xl border border-[var(--theme-border)] bg-[var(--theme-surface)] p-4"><p className="text-xs text-[var(--theme-text-muted)]">Suspensas / fechadas</p><p className="mt-2 text-2xl font-semibold text-[var(--theme-text)]">{vendors.filter(v => v.status === "SUSPENDED" || v.status === "CLOSED").length}</p></div>
    </div>
    {error && <p role="alert" className="rounded-xl border border-red-500/40 bg-red-500/10 p-4 text-sm text-[var(--theme-text)]">{error}</p>}
    {notice && <p role="status" className="rounded-xl border border-emerald-500/40 bg-emerald-500/10 p-4 text-sm text-[var(--theme-text)]">{notice}</p>}
    <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[var(--theme-border)] bg-[var(--theme-surface)] p-3">
      <input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Pesquisar empresa, loja, proprietário, email ou telefone…" className="min-w-[240px] flex-1 bg-transparent px-3 py-2 text-sm text-[var(--theme-text)] outline-none placeholder:text-[var(--theme-text-muted)]" />
      <span className="px-3 text-xs text-[var(--theme-text-muted)]">{filteredVendors.length} de {vendors.length} registos</span>
    </div>
    {loading && <p className="text-sm text-[var(--theme-text-muted)]">A carregar candidaturas…</p>}
    {!loading && vendors.length === 0 && <div className="rounded-2xl border border-dashed border-[var(--theme-border)] p-8 text-sm text-[var(--theme-text-muted)]">Ainda não existem empresas ou vendedores registados.</div>}
    {!loading && vendors.length > 0 && filteredVendors.length === 0 && <div className="rounded-2xl border border-dashed border-[var(--theme-border)] p-8 text-sm text-[var(--theme-text-muted)]">Nenhum registo corresponde à pesquisa.</div>}
    <section className="space-y-4">{filteredVendors.map((vendor) => <article key={vendor.id} className="space-y-4 rounded-3xl border border-[var(--theme-border)] bg-[var(--theme-surface)] p-5 sm:p-7">
      <div className="flex flex-wrap items-start justify-between gap-4"><div><p className="text-[9px] uppercase tracking-[0.2em] text-[var(--theme-text-muted)]">{vendor.organization.name} · {vendor.businessType === "COMPANY" ? "Empresa" : "Vendedor individual"}</p><h2 className="mt-2 text-xl font-semibold text-[var(--theme-text)]">{vendor.store?.name || vendor.name}</h2><p className="mt-1 text-sm text-[var(--theme-text-muted)]">{vendor.owner.name} · {vendor.owner.email}</p><p className="mt-1 text-xs text-[var(--theme-text-muted)]">{vendor.owner.phoneVerified ? "Telefone confirmado" : "Telefone por confirmar"} · {vendor.verified ? "Identidade/documentação verificada" : "Sem selo de identidade verificada"}</p><p className="mt-1 text-xs text-[var(--theme-text-muted)]">{vendor.phone || "Sem telefone"} · {vendor.country || "País não indicado"}</p><p className="mt-1 text-[10px] text-[var(--theme-text-muted)]">Submetida em {new Date(vendor.createdAt).toLocaleString("pt-PT")}</p></div><span className="rounded-full border border-[var(--theme-border)] px-3 py-1 text-xs font-semibold text-[var(--theme-text)]">{vendor.status}</span></div>
      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[var(--theme-border)] pt-4"><p className="max-w-2xl text-xs leading-5 text-[var(--theme-text-muted)]">{vendor.status === "PENDING" ? "A loja ainda está pendente por um estado legado. A ativação comercial não atribui selo Verified; use a área de Conformidade para rever documentação." : vendor.status === "ACTIVE" ? (vendor.verified ? "Loja ativa. A verificação documental é gerida separadamente." : "Loja aprovada com verificação limitada por revisão humana.") : vendor.status === "SUSPENDED" ? "Loja suspensa." : "Candidatura encerrada/rejeitada."}</p><div className="flex flex-wrap gap-2"><button onClick={() => void openVendor(vendor)} className="rounded-xl border border-[var(--theme-border)] px-4 py-3 text-sm text-[var(--theme-text)]">{selectedVendorId === vendor.id ? "Actualizar ficha" : "Ver ficha empresarial"}</button><button disabled={busyId !== null || vendor.status === "ACTIVE"} onClick={() => void decide(vendor, "ACTIVE")} className="rounded-xl bg-[var(--theme-text)] px-4 py-3 text-sm font-semibold text-[var(--theme-background)] disabled:cursor-not-allowed disabled:opacity-40">Aprovar e ativar</button><button disabled={busyId !== null || vendor.status === "SUSPENDED"} onClick={() => void decide(vendor, "SUSPENDED")} className="rounded-xl border border-amber-500/40 px-4 py-3 text-sm text-amber-500 disabled:opacity-40">Suspender</button><button disabled={busyId !== null || vendor.status === "CLOSED"} onClick={() => void decide(vendor, "CLOSED")} className="rounded-xl border border-red-500/40 px-4 py-3 text-sm text-red-400 disabled:opacity-40">Rejeitar</button></div></div>
    {selectedVendorId === vendor.id && <div className="space-y-4 border-t border-[var(--theme-border)] pt-5">
      <div className="flex items-center justify-between gap-3"><h3 className="text-sm font-semibold text-[var(--theme-text)]">Ficha empresarial completa</h3><button onClick={() => { setSelectedVendorId(null); setDetail(null); }} className="text-xs text-[var(--theme-text-muted)]">Fechar ficha</button></div>
      {detailLoading && <p className="text-xs text-[var(--theme-text-muted)]">A carregar dados empresariais, comerciais e financeiros…</p>}
      {detail && <>
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          <div className="rounded-xl border border-[var(--theme-border)] p-3"><p className="text-[10px] text-[var(--theme-text-muted)]">Conta do proprietário</p><p className="mt-1 text-sm font-medium text-[var(--theme-text)]">{detail.identity.owner.status}</p><p className="mt-1 text-[10px] text-[var(--theme-text-muted)]">{detail.identity.owner.role} · {detail.identity.owner.emailVerifiedAt ? "Email verificado" : "Email por verificar"}</p></div>
          <div className="rounded-xl border border-[var(--theme-border)] p-3"><p className="text-[10px] text-[var(--theme-text-muted)]">Organização</p><p className="mt-1 text-sm font-medium text-[var(--theme-text)]">{detail.identity.organization.name}</p><p className="mt-1 text-[10px] text-[var(--theme-text-muted)]">{detail.identity.organization.type} · {detail.identity.organization.status}</p></div>
          <div className="rounded-xl border border-[var(--theme-border)] p-3"><p className="text-[10px] text-[var(--theme-text-muted)]">Catálogo</p><p className="mt-1 text-2xl font-semibold text-[var(--theme-text)]">{detail.store?.products.length ?? 0}</p><p className="text-[10px] text-[var(--theme-text-muted)]">Produtos recentes listados</p></div>
          <div className="rounded-xl border border-[var(--theme-border)] p-3"><p className="text-[10px] text-[var(--theme-text-muted)]">Linhas de encomenda</p><p className="mt-1 text-2xl font-semibold text-[var(--theme-text)]">{detail.activity.orderItems.length}</p><p className="text-[10px] text-[var(--theme-text-muted)]">Registos recentes ligados ao vendedor</p></div>
        </div>
        <div className="grid gap-4 lg:grid-cols-2">
          <div className="rounded-xl border border-[var(--theme-border)] p-4"><h4 className="text-xs font-semibold text-[var(--theme-text)]">Proprietário e organização</h4><p className="mt-2 text-xs text-[var(--theme-text-muted)]">{detail.identity.owner.name} · {detail.identity.owner.email}</p><p className="mt-1 text-xs text-[var(--theme-text-muted)]">{detail.identity.owner.profile?.phone || detail.identity.owner.profile?.countryCode || "Sem telefone de perfil"} · {detail.identity.owner.phoneVerifiedAt ? "Telefone verificado" : "Telefone não verificado"}</p><p className="mt-1 text-xs text-[var(--theme-text-muted)]">Registo: {new Date(detail.identity.createdAt).toLocaleString("pt-PT")} · Último acesso: {detail.identity.owner.lastLoginAt ? new Date(detail.identity.owner.lastLoginAt).toLocaleString("pt-PT") : "Sem acesso registado"}</p><p className="mt-1 text-xs text-[var(--theme-text-muted)]">Organização: {detail.identity.organization.slug}</p></div>
          <div className="rounded-xl border border-[var(--theme-border)] p-4"><h4 className="text-xs font-semibold text-[var(--theme-text)]">Loja e localização</h4><p className="mt-2 text-xs text-[var(--theme-text-muted)]">{detail.store?.name || "Sem loja associada"} · {detail.store?.status || "—"}</p><p className="mt-1 text-xs text-[var(--theme-text-muted)]">{detail.store?.location || "Localização não indicada"}</p><p className="mt-1 text-xs text-[var(--theme-text-muted)]">{detail.store?.description || "Sem descrição comercial"}</p></div>
        </div>
        <div className="rounded-xl border border-[var(--theme-border)] p-4"><h4 className="text-xs font-semibold text-[var(--theme-text)]">Produtos recentes</h4>{detail.store?.products.length ? <div className="mt-2 space-y-2">{detail.store.products.slice(0,8).map(product => <div key={product.id} className="flex flex-wrap justify-between gap-2 border-t border-[var(--theme-border)] pt-2 text-xs"><span className="text-[var(--theme-text)]">{product.name} · {product.status} · stock {product.stock}</span><span className="text-[var(--theme-text-muted)]">{new Intl.NumberFormat("pt-AO",{style:"currency",currency:product.currency,maximumFractionDigits:0}).format(product.price)}</span></div>)}</div> : <p className="mt-2 text-xs text-[var(--theme-text-muted)]">Sem produtos registados nesta loja.</p>}</div>
        <div className="grid gap-4 lg:grid-cols-2">
          <div className="rounded-xl border border-[var(--theme-border)] p-4"><h4 className="text-xs font-semibold text-[var(--theme-text)]">Encomendas e vendas associadas</h4>{detail.activity.orderItems.length ? detail.activity.orderItems.slice(0,8).map(item => <p key={item.id} className="mt-2 border-t border-[var(--theme-border)] pt-2 text-xs text-[var(--theme-text-muted)]">{item.product.name} · {item.quantity} un. · {item.order.status} · {new Intl.NumberFormat("pt-AO",{style:"currency",currency:item.order.currency,maximumFractionDigits:0}).format(item.subtotal)}</p>) : <p className="mt-2 text-xs text-[var(--theme-text-muted)]">Sem linhas de encomenda associadas.</p>}</div>
          <div className="rounded-xl border border-[var(--theme-border)] p-4"><h4 className="text-xs font-semibold text-[var(--theme-text)]">Instrumentos financeiros registados</h4>{detail.activity.financialInstruments.length ? detail.activity.financialInstruments.map(item => <p key={item.id} className="mt-2 border-t border-[var(--theme-border)] pt-2 text-xs text-[var(--theme-text-muted)]">{item.type} · {item.provider} · {item.status} · {item.maskedValue || item.displayName || "Referência protegida"}</p>) : <p className="mt-2 text-xs text-[var(--theme-text-muted)]">Sem instrumentos financeiros registados.</p>}</div>
        </div>
        <div className="grid gap-4 lg:grid-cols-3">
          <div className="rounded-xl border border-[var(--theme-border)] p-4"><h4 className="text-xs font-semibold text-[var(--theme-text)]">Liquidações</h4>{detail.activity.settlements.length ? detail.activity.settlements.slice(0,5).map(item => <p key={item.id} className="mt-2 text-xs text-[var(--theme-text-muted)]">{item.status} · {item.amountMinor} {item.currency} · {new Date(item.createdAt).toLocaleDateString("pt-PT")}</p>) : <p className="mt-2 text-xs text-[var(--theme-text-muted)]">Sem liquidações.</p>}</div>
          <div className="rounded-xl border border-[var(--theme-border)] p-4"><h4 className="text-xs font-semibold text-[var(--theme-text)]">Comissões MARKA</h4>{detail.activity.commissions.length ? detail.activity.commissions.slice(0,5).map(item => <p key={item.id} className="mt-2 text-xs text-[var(--theme-text-muted)]">{item.status} · {item.amountMinor} {item.currency} · {(item.rateBps/100).toFixed(2)}%</p>) : <p className="mt-2 text-xs text-[var(--theme-text-muted)]">Sem comissões registadas.</p>}</div>
          <div className="rounded-xl border border-[var(--theme-border)] p-4"><h4 className="text-xs font-semibold text-[var(--theme-text)]">Transacções</h4>{detail.activity.transactions.length ? detail.activity.transactions.slice(0,5).map(item => <p key={item.id} className="mt-2 text-xs text-[var(--theme-text-muted)]">{item.type} · {item.status} · {item.amountMinor} {item.currency}</p>) : <p className="mt-2 text-xs text-[var(--theme-text-muted)]">Sem transacções.</p>}</div>
        </div>
        <div className="rounded-xl border border-[var(--theme-border)] p-4"><h4 className="text-xs font-semibold text-[var(--theme-text)]">Auditoria e segurança</h4>{detail.activity.auditHistory.map(item => <p key={item.id} className="mt-2 text-xs text-[var(--theme-text-muted)]">{item.action} · {new Date(item.createdAt).toLocaleString("pt-PT")} · {item.actor?.name || item.actorType}</p>)}{detail.activity.securityHistory.map(item => <p key={item.id} className="mt-2 text-xs text-rose-400">{item.severity} · {item.type} · {new Date(item.createdAt).toLocaleString("pt-PT")}</p>)}{!detail.activity.auditHistory.length && !detail.activity.securityHistory.length && <p className="mt-2 text-xs text-[var(--theme-text-muted)]">Sem ocorrências registadas.</p>}</div>
      </>}
    </div>}
    </article>)}</section>
  </main></AppShell></DynamicBackground>;
}
